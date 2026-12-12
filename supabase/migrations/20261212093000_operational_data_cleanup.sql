begin;

create or replace function public.validate_return_item_quantity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_purchased_quantity integer;
  v_previously_returned integer;
begin
  select order_record.id, order_item.quantity
  into v_order_id, v_purchased_quantity
  from public.returns as return_record
  join public.orders as order_record
    on order_record.id = return_record.order_id
  join public.order_items as order_item
    on order_item.id = new.order_item_id
   and order_item.order_id = order_record.id
  where return_record.id = new.return_id
  for update of order_record;

  if not found then
    raise exception 'Return item must reference an item from its order.';
  end if;

  select coalesce(sum(existing_item.quantity), 0)::integer
  into v_previously_returned
  from public.return_items as existing_item
  join public.returns as existing_return
    on existing_return.id = existing_item.return_id
  where existing_return.order_id = v_order_id
    and existing_return.status <> 'rejected'
    and existing_item.order_item_id = new.order_item_id
    and existing_item.id <> new.id;

  if v_previously_returned + new.quantity > v_purchased_quantity then
    raise exception 'A return exceeds the remaining purchased quantity.';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_return_item_quantity
  on public.return_items;
create trigger validate_return_item_quantity
before insert or update of return_id, order_item_id, quantity
on public.return_items
for each row execute function public.validate_return_item_quantity();

-- Normalize legacy references that were created before provider verification.
update public.orders
set payment_reference = 'PAY-' || order_number,
    updated_at = now()
where payment_reference is null
   or payment_reference like 'DEMO-%';

-- A confirmed order without a verified payment is an invalid lifecycle state.
-- Return it to pending without changing inventory reservations.
update public.orders
set status = 'pending',
    updated_at = now()
where status in ('confirmed', 'processing', 'shipped', 'delivered')
  and payment_method = 'gcash'
  and payment_status = 'pending'
  and inventory_state = 'reserved';

create or replace view public.admin_v_actual_sales
with (security_invoker = true)
as
select
  order_item_id,
  order_id,
  order_number,
  sold_at,
  payment_method,
  currency,
  product_id,
  product_name,
  product_category,
  selected_size,
  selected_color,
  quantity_sold,
  unit_price,
  line_gross_revenue,
  data_classification
from public.analytics_actual_order_sales;

grant select on public.admin_v_actual_sales to authenticated;

commit;

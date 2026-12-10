alter table public.orders
  add column if not exists payment_reference text,
  add column if not exists checkout_request_id uuid;

create unique index if not exists orders_payment_reference_unique_idx
  on public.orders(payment_reference)
  where payment_reference is not null;

create unique index if not exists orders_checkout_request_unique_idx
  on public.orders(user_id, checkout_request_id)
  where checkout_request_id is not null;

comment on column public.orders.payment_reference is
  'Internal demo reference. It is not a payment provider transaction ID.';

create or replace function public.create_pending_order(
  p_request_id uuid,
  p_items jsonb,
  p_shipping_address jsonb,
  p_payment_method text,
  p_delivery_method text
)
returns table (
  order_id uuid,
  order_number text,
  payment_reference text,
  shipping_cost numeric,
  total numeric
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_existing record;
  v_order_id uuid;
  v_order_number text;
  v_payment_reference text;
  v_subtotal numeric(10, 2) := 0;
  v_discount numeric(10, 2) := 0;
  v_shipping_cost numeric(10, 2) := 0;
  v_total numeric(10, 2) := 0;
  v_total_quantity integer := 0;
  v_tee_quantity integer := 0;
begin
  if v_user_id is null then
    raise exception 'Sign in is required to place an order.'
      using errcode = '42501';
  end if;

  if p_request_id is null then
    raise exception 'Checkout request ID is required.';
  end if;

  select o.id, o.order_number, o.payment_reference, o.shipping_cost, o.total
  into v_existing
  from public.orders as o
  where o.user_id = v_user_id
    and o.checkout_request_id = p_request_id;

  if found then
    return query
      select
        v_existing.id,
        v_existing.order_number,
        v_existing.payment_reference,
        v_existing.shipping_cost,
        v_existing.total;
    return;
  end if;

  if p_payment_method is null or p_payment_method not in ('gcash', 'cod') then
    raise exception 'Choose GCash or cash on delivery.';
  end if;

  if p_delivery_method is null
    or p_delivery_method not in ('standard', 'express') then
    raise exception 'Choose a valid delivery method.';
  end if;

  if p_shipping_address is null
    or jsonb_typeof(p_shipping_address) is distinct from 'object' then
    raise exception 'Shipping address is required.';
  end if;

  if p_shipping_address ->> 'country' is distinct from 'Philippines'
    or nullif(btrim(p_shipping_address ->> 'firstName'), '') is null
    or nullif(btrim(p_shipping_address ->> 'lastName'), '') is null
    or nullif(btrim(p_shipping_address ->> 'email'), '') is null
    or nullif(btrim(p_shipping_address ->> 'address'), '') is null
    or nullif(btrim(p_shipping_address ->> 'city'), '') is null
    or nullif(btrim(p_shipping_address ->> 'zip'), '') is null
    or nullif(btrim(p_shipping_address ->> 'province'), '') is null
    or nullif(btrim(p_shipping_address ->> 'barangay'), '') is null then
    raise exception 'Complete the Philippine shipping address.';
  end if;

  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Order items must be provided.';
  end if;

  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    raise exception 'Order must contain between 1 and 50 line items.';
  end if;

  select nullif(btrim(u.email), '')
  into v_email
  from auth.users as u
  where u.id = v_user_id;

  if v_email is null then
    raise exception 'A verified account email is required to place an order.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(
      product_id bigint,
      size text,
      color text,
      quantity integer
    )
    left join public.products as product
      on product.id = item.product_id
    left join public.product_variants as variant
      on variant.product_id = item.product_id
      and variant.size = item.size
    where item.product_id is null
      or nullif(btrim(item.size), '') is null
      or nullif(btrim(item.color), '') is null
      or item.quantity is null
      or item.quantity < 1
      or product.id is null
      or not product.is_active
      or variant.id is null
      or variant.stock < item.quantity
      or (
        product.colors is not null
        and cardinality(product.colors) > 0
        and not (item.color = any(product.colors))
      )
  ) then
    raise exception 'One or more products, options, or quantities are unavailable.';
  end if;

  if exists (
    select 1
    from (
      select
        item.product_id,
        item.size,
        sum(item.quantity) as quantity
      from jsonb_to_recordset(p_items) as item(
        product_id bigint,
        size text,
        color text,
        quantity integer
      )
      group by item.product_id, item.size
    ) as requested
    join public.product_variants as variant
      on variant.product_id = requested.product_id
      and variant.size = requested.size
    where requested.quantity > variant.stock
  ) then
    raise exception 'Requested quantity exceeds available stock.';
  end if;

  select
    coalesce(sum(product.price * item.quantity), 0)::numeric(10, 2),
    coalesce(sum(item.quantity), 0)::integer,
    coalesce(
      sum(case when product.category = 'T-Shirts' then item.quantity else 0 end),
      0
    )::integer
  into v_subtotal, v_total_quantity, v_tee_quantity
  from jsonb_to_recordset(p_items) as item(
    product_id bigint,
    size text,
    color text,
    quantity integer
  )
  join public.products as product
    on product.id = item.product_id;

  if v_tee_quantity >= 2 then
    v_discount := 10;
  elsif v_total_quantity >= 3 then
    v_discount := 15;
  end if;

  if p_delivery_method = 'express' then
    v_shipping_cost := 16;
  elsif v_subtotal <= 54 then
    v_shipping_cost := 8;
  end if;

  v_total := v_subtotal - v_discount + v_shipping_cost;
  v_order_number :=
    'LX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  v_payment_reference := 'DEMO-' || v_order_number;

  insert into public.orders (
    order_number,
    checkout_request_id,
    user_id,
    email,
    status,
    payment_status,
    payment_method,
    currency,
    subtotal,
    discount,
    shipping_cost,
    total,
    delivery_method,
    shipping_address,
    payment_reference
  )
  values (
    v_order_number,
    p_request_id,
    v_user_id,
    v_email,
    'pending',
    'pending',
    p_payment_method,
    'USD',
    v_subtotal,
    v_discount,
    v_shipping_cost,
    v_total,
    p_delivery_method,
    p_shipping_address,
    v_payment_reference
  )
  returning id into v_order_id;

  insert into public.order_items (
    order_id,
    product_id,
    product_name,
    unit_price,
    quantity,
    selected_size,
    selected_color
  )
  select
    v_order_id,
    product.id,
    product.name,
    product.price,
    item.quantity,
    item.size,
    item.color
  from jsonb_to_recordset(p_items) as item(
    product_id bigint,
    size text,
    color text,
    quantity integer
  )
  join public.products as product
    on product.id = item.product_id;

  return query
    select
      v_order_id,
      v_order_number,
      v_payment_reference,
      v_shipping_cost,
      v_total;
end;
$$;

revoke all on function public.create_pending_order(uuid, jsonb, jsonb, text, text)
  from public, anon;
grant execute on function public.create_pending_order(uuid, jsonb, jsonb, text, text)
  to authenticated;

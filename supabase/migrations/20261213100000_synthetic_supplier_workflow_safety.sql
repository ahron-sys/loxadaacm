begin;

alter table public.supplier_receipts
  add column if not exists idempotency_key uuid;

create unique index if not exists supplier_receipts_idempotency_key_uidx
  on public.supplier_receipts(idempotency_key);

drop function if exists public.create_supplier_purchase_order(
  uuid,
  uuid,
  integer,
  numeric,
  date
);

create function public.create_supplier_purchase_order(
  p_source_id uuid,
  p_product_variant_id uuid,
  p_quantity integer,
  p_unit_cost_php numeric,
  p_expected_on date,
  p_simulation_batch_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_row public.product_supplier_sources%rowtype;
  supplier_status text;
  variant_product_id bigint;
  purchase_order_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.'
      using errcode = '42501';
  end if;

  if p_quantity is null or p_quantity <= 0
    or p_unit_cost_php is null or p_unit_cost_php < 0 then
    raise exception 'Quantity must be positive and unit cost cannot be negative.';
  end if;

  select *
  into source_row
  from public.product_supplier_sources
  where id = p_source_id
    and source_status = 'approved';

  if not found then
    raise exception 'Choose an approved product source.';
  end if;

  if source_row.sourcing_method = 'print_on_demand' then
    raise exception 'Print-on-demand sourcing does not use stocked purchase orders.';
  end if;

  if source_row.minimum_order_quantity is not null
    and p_quantity < source_row.minimum_order_quantity then
    raise exception 'Quantity does not meet the source minimum order quantity.';
  end if;

  if source_row.is_synthetic then
    if p_simulation_batch_id is distinct from source_row.simulation_batch_id then
      raise exception 'The purchase order must use the source simulation batch.';
    end if;
    perform public.require_running_simulation_batch(p_simulation_batch_id);
  elsif p_simulation_batch_id is not null then
    raise exception 'A real supplier source cannot be assigned to a simulation batch.';
  end if;

  select verification_status
  into supplier_status
  from public.supplier_registry
  where id = source_row.supplier_id;

  if supplier_status is distinct from 'active' then
    raise exception 'Only active suppliers can receive purchase orders.';
  end if;

  select product_id
  into variant_product_id
  from public.product_variants
  where id = p_product_variant_id;

  if variant_product_id is distinct from source_row.product_id then
    raise exception 'Choose a variant belonging to the sourced product.';
  end if;

  if p_expected_on is not null and p_expected_on < current_date then
    raise exception 'Expected delivery cannot be in the past.';
  end if;

  insert into public.supplier_purchase_orders (
    supplier_id,
    status,
    expected_on,
    created_by,
    is_synthetic,
    simulation_batch_id
  )
  values (
    source_row.supplier_id,
    'draft',
    p_expected_on,
    auth.uid(),
    source_row.is_synthetic,
    source_row.simulation_batch_id
  )
  returning id into purchase_order_id;

  insert into public.supplier_purchase_order_lines (
    purchase_order_id,
    source_id,
    product_variant_id,
    quantity_ordered,
    unit_cost_php
  )
  values (
    purchase_order_id,
    source_row.id,
    p_product_variant_id,
    p_quantity,
    p_unit_cost_php
  );

  update public.supplier_purchase_orders
  set status = 'ordered',
      updated_at = now()
  where id = purchase_order_id;

  return purchase_order_id;
end;
$$;

create or replace function public.update_synthetic_receipt_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.supplier_receipts%rowtype;
  v_po_line public.supplier_purchase_order_lines%rowtype;
  v_order public.supplier_purchase_orders%rowtype;
begin
  select *
  into v_receipt
  from public.supplier_receipts
  where id = new.receipt_id
  for key share;

  if not found then
    raise exception 'Supplier receipt was not found.';
  end if;

  select *
  into v_po_line
  from public.supplier_purchase_order_lines
  where id = new.purchase_order_line_id
  for update;

  if not found then
    raise exception 'Purchase-order line was not found.';
  end if;

  select *
  into v_order
  from public.supplier_purchase_orders
  where id = v_receipt.purchase_order_id
  for update;

  if not found or v_po_line.purchase_order_id is distinct from v_order.id then
    raise exception 'Receipt line does not belong to its purchase order.';
  end if;

  if v_receipt.is_synthetic then
    if not v_po_line.is_synthetic
      or v_po_line.simulation_batch_id is distinct from v_receipt.simulation_batch_id
      or v_order.simulation_batch_id is distinct from v_receipt.simulation_batch_id then
      raise exception 'Synthetic receipt ownership does not match its purchase order.';
    end if;
    perform public.require_running_simulation_batch(v_receipt.simulation_batch_id);
  elsif v_order.is_synthetic then
    raise exception 'A real receipt cannot be attached to a synthetic purchase order.';
  end if;

  if v_po_line.quantity_received + new.quantity_received > v_po_line.quantity_ordered then
    raise exception 'Received quantity exceeds the outstanding order quantity.';
  end if;

  update public.product_variants
  set stock = stock + new.quantity_received,
      updated_at = now()
  where id = v_po_line.product_variant_id;

  if not found then
    raise exception 'Product variant was not found.';
  end if;

  update public.supplier_purchase_order_lines
  set quantity_received = quantity_received + new.quantity_received
  where id = v_po_line.id;

  update public.supplier_purchase_orders
  set status = case
        when not exists (
          select 1
          from public.supplier_purchase_order_lines as line
          where line.purchase_order_id = v_order.id
            and line.quantity_received < line.quantity_ordered
        ) then 'received'
        when exists (
          select 1
          from public.supplier_purchase_order_lines as line
          where line.purchase_order_id = v_order.id
            and line.quantity_received > 0
        ) then 'partially_received'
        else 'ordered'
      end,
      updated_at = now()
  where id = v_order.id;

  if not exists (
    select 1
    from public.inventory_movements
    where reference_type = 'supplier_receipt'
      and reference_id = new.receipt_id
  ) then
    insert into public.inventory_movements (
      product_variant_id,
      movement_type,
      quantity_change,
      reference_type,
      reference_id,
      reason,
      created_by,
      is_synthetic,
      simulation_batch_id
    )
    values (
      v_po_line.product_variant_id,
      'purchase_received',
      new.quantity_received,
      'supplier_receipt',
      new.receipt_id,
      'Supplier goods receipt.',
      auth.uid(),
      v_receipt.is_synthetic,
      v_receipt.simulation_batch_id
    );
  end if;

  return new;
end;
$$;

drop trigger if exists supplier_receipt_lines_inventory_movement
  on public.supplier_receipt_lines;
drop trigger if exists trg_update_synthetic_receipt_inventory
  on public.supplier_receipt_lines;
create trigger trg_update_synthetic_receipt_inventory
after insert on public.supplier_receipt_lines
for each row execute function public.update_synthetic_receipt_inventory();

drop function if exists public.receive_supplier_purchase_order_line(
  uuid,
  integer,
  text
);

create function public.receive_supplier_purchase_order_line(
  p_purchase_order_line_id uuid,
  p_quantity integer,
  p_delivery_reference text,
  p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  order_line public.supplier_purchase_order_lines%rowtype;
  order_row public.supplier_purchase_orders%rowtype;
  existing_receipt public.supplier_receipts%rowtype;
  existing_line public.supplier_receipt_lines%rowtype;
  receipt_id uuid;
  normalized_reference text;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.'
      using errcode = '42501';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Received quantity must be greater than zero.';
  end if;
  if p_idempotency_key is null then
    raise exception 'A receipt idempotency key is required.';
  end if;

  normalized_reference := nullif(trim(p_delivery_reference), '');

  select *
  into order_line
  from public.supplier_purchase_order_lines
  where id = p_purchase_order_line_id
  for update;

  if not found then
    raise exception 'Purchase-order line was not found.';
  end if;

  select *
  into order_row
  from public.supplier_purchase_orders
  where id = order_line.purchase_order_id
  for update;

  if not found then
    raise exception 'Purchase order was not found.';
  end if;

  select *
  into existing_receipt
  from public.supplier_receipts
  where idempotency_key = p_idempotency_key
  for update;

  if found then
    if existing_receipt.purchase_order_id is distinct from order_row.id
      or existing_receipt.delivery_reference is distinct from normalized_reference then
      raise exception 'Receipt idempotency key was reused with different input.';
    end if;

    select *
    into existing_line
    from public.supplier_receipt_lines
    where receipt_id = existing_receipt.id;

    if not found
      or existing_line.purchase_order_line_id is distinct from order_line.id
      or existing_line.quantity_received is distinct from p_quantity then
      raise exception 'Receipt idempotency key was reused with different input.';
    end if;

    return existing_receipt.id;
  end if;

  if order_row.status not in ('ordered', 'partially_received') then
    raise exception 'Only open purchase orders can receive stock.';
  end if;

  if order_line.quantity_received + p_quantity > order_line.quantity_ordered then
    raise exception 'Received quantity exceeds the outstanding order quantity.';
  end if;

  if order_row.is_synthetic then
    perform public.require_running_simulation_batch(order_row.simulation_batch_id);
  end if;

  insert into public.supplier_receipts (
    purchase_order_id,
    delivery_reference,
    received_by,
    is_synthetic,
    simulation_batch_id,
    idempotency_key
  )
  values (
    order_row.id,
    normalized_reference,
    auth.uid(),
    order_row.is_synthetic,
    order_row.simulation_batch_id,
    p_idempotency_key
  )
  on conflict (idempotency_key) do nothing
  returning id into receipt_id;

  if receipt_id is null then
    select *
    into existing_receipt
    from public.supplier_receipts
    where idempotency_key = p_idempotency_key
    for update;

    if not found
      or existing_receipt.purchase_order_id is distinct from order_row.id
      or existing_receipt.delivery_reference is distinct from normalized_reference then
      raise exception 'Receipt idempotency key was concurrently reused with different input.';
    end if;

    select *
    into existing_line
    from public.supplier_receipt_lines
    where receipt_id = existing_receipt.id;

    if not found
      or existing_line.purchase_order_line_id is distinct from order_line.id
      or existing_line.quantity_received is distinct from p_quantity then
      raise exception 'Receipt idempotency key was concurrently reused with different input.';
    end if;

    return existing_receipt.id;
  end if;

  insert into public.supplier_receipt_lines (
    receipt_id,
    purchase_order_line_id,
    quantity_received
  )
  values (
    receipt_id,
    order_line.id,
    p_quantity
  );

  return receipt_id;
end;
$$;

revoke all on function public.create_supplier_purchase_order(
  uuid,
  uuid,
  integer,
  numeric,
  date,
  uuid
) from public, anon;
grant execute on function public.create_supplier_purchase_order(
  uuid,
  uuid,
  integer,
  numeric,
  date,
  uuid
) to authenticated;

revoke all on function public.receive_supplier_purchase_order_line(
  uuid,
  integer,
  text,
  uuid
) from public, anon;
grant execute on function public.receive_supplier_purchase_order_line(
  uuid,
  integer,
  text,
  uuid
) to authenticated;

revoke all on function public.update_synthetic_receipt_inventory()
  from public, anon;

commit;

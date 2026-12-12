begin;

create table if not exists public.simulation_batches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  seed text not null,
  reporting_start_date date not null,
  reporting_end_date date not null,
  status text not null default 'planned'
    check (status in ('planned', 'running', 'completed', 'archived', 'rolled_back')),
  created_by uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  unique (name, seed),
  check (reporting_start_date >= date '2024-01-01'),
  check (reporting_end_date <= date '2026-12-12'),
  check (reporting_end_date >= reporting_start_date)
);

create index if not exists simulation_batches_status_idx
  on public.simulation_batches(status, reporting_end_date desc);

create table if not exists public.inventory_lots (
  id uuid primary key default gen_random_uuid(),
  product_variant_id uuid not null
    references public.product_variants(id) on delete restrict,
  origin_type text not null
    check (origin_type in (
      'real_opening',
      'real_receipt',
      'real_return',
      'real_adjustment',
      'synthetic_receipt',
      'synthetic_return',
      'synthetic_adjustment',
      'synthetic_rollback_reversal'
    )),
  origin_batch_id uuid
    references public.simulation_batches(id) on delete restrict,
  quantity_remaining integer not null check (quantity_remaining >= 0),
  reserved_remaining integer not null
    check (reserved_remaining >= 0 and reserved_remaining <= quantity_remaining),
  source_movement_id uuid,
  created_at timestamptz not null default now(),
  is_active boolean not null default true,
  check (
    (
      origin_type like 'synthetic_%'
      and origin_batch_id is not null
    )
    or
    (
      origin_type like 'real_%'
      and origin_batch_id is null
    )
  )
);

create table if not exists public.inventory_lot_allocations (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null
    references public.inventory_lots(id) on delete restrict,
  movement_id uuid
    references public.inventory_movements(id) on delete restrict,
  product_variant_id uuid not null
    references public.product_variants(id) on delete restrict,
  origin_batch_id uuid
    references public.simulation_batches(id) on delete restrict,
  consuming_order_id uuid
    references public.orders(id) on delete restrict,
  consuming_real_transaction boolean not null default false,
  transaction_type text not null
    check (transaction_type in (
      'reservation',
      'deduction',
      'release',
      'restock',
      'rollback_reversal'
    )),
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.simulation_inventory_baselines (
  batch_id uuid not null
    references public.simulation_batches(id) on delete restrict,
  product_variant_id uuid not null
    references public.product_variants(id) on delete restrict,
  opening_stock integer not null check (opening_stock >= 0),
  opening_reserved_stock integer not null
    check (
      opening_reserved_stock >= 0
      and opening_reserved_stock <= opening_stock
    ),
  captured_at timestamptz not null default now(),
  primary key (batch_id, product_variant_id)
);

create table if not exists public.simulation_rollback_runs (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null
    references public.simulation_batches(id) on delete restrict,
  initiated_by uuid references auth.users(id) on delete set null,
  initiated_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null
    check (status in ('running', 'completed', 'refused')),
  report jsonb not null default '{}'::jsonb,
  unique (batch_id)
);

create index if not exists inventory_lots_variant_active_idx
  on public.inventory_lots(product_variant_id, is_active, created_at);

create index if not exists inventory_lots_origin_batch_idx
  on public.inventory_lots(origin_batch_id)
  where origin_batch_id is not null;

create index if not exists inventory_lot_allocations_variant_idx
  on public.inventory_lot_allocations(product_variant_id, created_at);

create index if not exists inventory_lot_allocations_origin_batch_idx
  on public.inventory_lot_allocations(origin_batch_id)
  where origin_batch_id is not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'inventory_lots_source_movement_fkey'
      and conrelid = 'public.inventory_lots'::regclass
  ) then
    alter table public.inventory_lots
      add constraint inventory_lots_source_movement_fkey
      foreign key (source_movement_id)
      references public.inventory_movements(id)
      on delete set null;
  end if;
end;
$$;

alter table public.inventory_lots enable row level security;
alter table public.inventory_lot_allocations enable row level security;
alter table public.simulation_inventory_baselines enable row level security;
alter table public.simulation_batches enable row level security;
alter table public.simulation_rollback_runs enable row level security;

alter table public.profiles
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.orders
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.order_items
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.payments
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.payment_events
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.inventory_movements
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.order_status_history
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.shipments
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.returns
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.return_items
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.supplier_registry
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.product_supplier_sources
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.supplier_purchase_orders
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.supplier_purchase_order_lines
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.supplier_receipts
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.supplier_receipt_lines
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

alter table public.admin_audit_log
  add column if not exists is_synthetic boolean not null default false,
  add column if not exists simulation_batch_id uuid
    references public.simulation_batches(id);

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'profiles',
    'orders',
    'order_items',
    'payments',
    'payment_events',
    'inventory_movements',
    'order_status_history',
    'shipments',
    'returns',
    'return_items',
    'supplier_registry',
    'product_supplier_sources',
    'supplier_purchase_orders',
    'supplier_purchase_order_lines',
    'supplier_receipts',
    'supplier_receipt_lines',
    'admin_audit_log'
  ]
  loop
    execute format(
      'alter table public.%I drop constraint if exists %I',
      v_table,
      v_table || '_simulation_metadata_check'
    );
    execute format(
      'alter table public.%I add constraint %I check (
        (is_synthetic and simulation_batch_id is not null)
        or
        (not is_synthetic and simulation_batch_id is null)
      )',
      v_table,
      v_table || '_simulation_metadata_check'
    );
  end loop;
end;
$$;

create or replace function public.is_simulation_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role'
    or exists (
      select 1
      from public.profiles
      where id = auth.uid()
        and role = 'admin'
    );
$$;

revoke all on function public.is_simulation_admin() from public, anon;
grant execute on function public.is_simulation_admin() to authenticated;

create or replace function public.require_running_simulation_batch(
  p_batch_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_batch_id is null then
    raise exception 'A simulation batch is required.';
  end if;

  if not exists (
    select 1
    from public.simulation_batches
    where id = p_batch_id
      and status = 'running'
  ) then
    raise exception 'The simulation batch is not running.';
  end if;
end;
$$;

revoke all on function public.require_running_simulation_batch(uuid)
  from public, anon;
grant execute on function public.require_running_simulation_batch(uuid)
  to authenticated;

create or replace function public.guard_synthetic_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT'
    and new.is_synthetic
    and not public.is_simulation_admin() then
    raise exception 'Only simulation administrators may create synthetic records.';
  end if;

  if tg_op = 'UPDATE'
    and (
      new.is_synthetic is distinct from old.is_synthetic
      or new.simulation_batch_id is distinct from old.simulation_batch_id
    )
    and not public.is_simulation_admin() then
    raise exception 'Only simulation administrators may change synthetic metadata.';
  end if;

  if new.is_synthetic
    and new.simulation_batch_id is null then
    raise exception 'A synthetic record must reference a simulation batch.';
  end if;

  if not new.is_synthetic
    and new.simulation_batch_id is not null then
    raise exception 'A real record cannot reference a simulation batch.';
  end if;

  if new.is_synthetic then
    perform public.require_running_simulation_batch(
      new.simulation_batch_id
    );
  end if;

  return new;
end;
$$;

revoke all on function public.guard_synthetic_metadata()
  from public, anon;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'profiles',
    'orders',
    'order_items',
    'payments',
    'payment_events',
    'inventory_movements',
    'order_status_history',
    'shipments',
    'returns',
    'return_items',
    'supplier_registry',
    'product_supplier_sources',
    'supplier_purchase_orders',
    'supplier_purchase_order_lines',
    'supplier_receipts',
    'supplier_receipt_lines',
    'admin_audit_log'
  ]
  loop
    execute format(
      'drop trigger if exists %I on public.%I',
      'trg_guard_' || v_table || '_synthetic_metadata',
      v_table
    );
    execute format(
      'create trigger %I
       before insert or update of is_synthetic, simulation_batch_id
       on public.%I
       for each row execute function public.guard_synthetic_metadata()',
      'trg_guard_' || v_table || '_synthetic_metadata',
      v_table
    );
  end loop;
end;
$$;

create or replace function public.populate_order_item_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select *
  into v_order
  from public.orders
  where id = new.order_id;

  if not found then
    raise exception 'Order item parent order was not found.';
  end if;

  new.is_synthetic := v_order.is_synthetic;
  new.simulation_batch_id := v_order.simulation_batch_id;

  return new;
end;
$$;

revoke all on function public.populate_order_item_batch() from public, anon;

drop trigger if exists trg_populate_order_item_batch on public.order_items;
create trigger trg_populate_order_item_batch
before insert or update of order_id
on public.order_items
for each row execute function public.populate_order_item_batch();

create or replace function public.validate_synthetic_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
begin
  if new.is_synthetic then
    select *
    into v_profile
    from public.profiles
    where id = new.user_id;

    if not found
      or not v_profile.is_synthetic
      or v_profile.role is distinct from 'customer'
      or v_profile.simulation_batch_id is distinct from new.simulation_batch_id then
      raise exception
        'Synthetic order must belong to a synthetic customer in the same batch.';
    end if;
  elsif new.user_id is not null then
    select *
    into v_profile
    from public.profiles
    where id = new.user_id;

    if found and v_profile.is_synthetic then
      raise exception 'A real order cannot be owned by a synthetic profile.';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.validate_synthetic_order() from public, anon;

drop trigger if exists trg_validate_synthetic_order on public.orders;
create trigger trg_validate_synthetic_order
before insert or update of user_id, is_synthetic, simulation_batch_id
on public.orders
for each row execute function public.validate_synthetic_order();

create or replace function public.validate_synthetic_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_synthetic
    and new.role is distinct from 'customer' then
    raise exception 'Synthetic profiles must use the customer role.';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_synthetic_profile() from public, anon;

drop trigger if exists trg_validate_synthetic_profile on public.profiles;
create trigger trg_validate_synthetic_profile
before insert or update of role, is_synthetic, simulation_batch_id
on public.profiles
for each row execute function public.validate_synthetic_profile();

create or replace function public.populate_payment_event_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
begin
  select *
  into v_payment
  from public.payments
  where id = new.payment_id;

  if not found then
    raise exception 'Payment event parent payment was not found.';
  end if;

  new.is_synthetic := v_payment.is_synthetic;
  new.simulation_batch_id := v_payment.simulation_batch_id;

  if v_payment.is_synthetic
    and new.provider_event_id not like 'SIM-EVENT-%' then
    raise exception 'Synthetic payment events must use the SIM-EVENT- prefix.';
  end if;

  if not v_payment.is_synthetic
    and new.provider_event_id like 'SIM-EVENT-%' then
    raise exception 'A real payment cannot contain a synthetic event.';
  end if;

  return new;
end;
$$;

revoke all on function public.populate_payment_event_batch() from public, anon;

drop trigger if exists trg_populate_payment_event_batch on public.payment_events;
create trigger trg_populate_payment_event_batch
before insert or update of payment_id, provider_event_id
on public.payment_events
for each row execute function public.populate_payment_event_batch();

create or replace function public.validate_payment_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select *
  into v_order
  from public.orders
  where id = new.order_id;

  if not found then
    raise exception 'Payment parent order was not found.';
  end if;

  if new.is_synthetic then
    if not v_order.is_synthetic
      or v_order.simulation_batch_id is distinct from new.simulation_batch_id then
      raise exception
        'Synthetic payment must belong to the same synthetic order batch.';
    end if;
  elsif v_order.is_synthetic then
    raise exception 'A synthetic order cannot have a real payment.';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_payment_parent() from public, anon;

drop trigger if exists trg_validate_payment_parent on public.payments;
create trigger trg_validate_payment_parent
before insert or update of order_id, is_synthetic, simulation_batch_id
on public.payments
for each row execute function public.validate_payment_parent();

create or replace function public.populate_status_history_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select *
  into v_order
  from public.orders
  where id = new.order_id;

  if not found then
    raise exception 'Status-history parent order was not found.';
  end if;

  new.is_synthetic := v_order.is_synthetic;
  new.simulation_batch_id := v_order.simulation_batch_id;

  return new;
end;
$$;

revoke all on function public.populate_status_history_batch() from public, anon;

drop trigger if exists trg_populate_status_history_batch
  on public.order_status_history;
create trigger trg_populate_status_history_batch
before insert or update of order_id
on public.order_status_history
for each row execute function public.populate_status_history_batch();

create or replace function public.populate_shipment_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select *
  into v_order
  from public.orders
  where id = new.order_id;

  if not found then
    raise exception 'Shipment parent order was not found.';
  end if;

  new.is_synthetic := v_order.is_synthetic;
  new.simulation_batch_id := v_order.simulation_batch_id;

  return new;
end;
$$;

revoke all on function public.populate_shipment_batch() from public, anon;

drop trigger if exists trg_populate_shipment_batch on public.shipments;
create trigger trg_populate_shipment_batch
before insert or update of order_id
on public.shipments
for each row execute function public.populate_shipment_batch();

create or replace function public.validate_return_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select *
  into v_order
  from public.orders
  where id = new.order_id;

  if not found then
    raise exception 'Return parent order was not found.';
  end if;

  if new.is_synthetic then
    if not v_order.is_synthetic
      or v_order.simulation_batch_id is distinct from new.simulation_batch_id then
      raise exception 'Synthetic return must match the synthetic order batch.';
    end if;
  elsif v_order.is_synthetic then
    raise exception 'A synthetic order cannot have a real return.';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_return_parent() from public, anon;

drop trigger if exists trg_validate_return_parent on public.returns;
create trigger trg_validate_return_parent
before insert or update of order_id, is_synthetic, simulation_batch_id
on public.returns
for each row execute function public.validate_return_parent();

create or replace function public.populate_return_item_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_return public.returns%rowtype;
  v_item public.order_items%rowtype;
begin
  select *
  into v_return
  from public.returns
  where id = new.return_id;

  if not found then
    raise exception 'Return item parent return was not found.';
  end if;

  select *
  into v_item
  from public.order_items
  where id = new.order_item_id;

  if not found then
    raise exception 'Return item parent order item was not found.';
  end if;

  if v_return.is_synthetic
    and (
      v_item.is_synthetic is distinct from true
      or v_item.simulation_batch_id is distinct from v_return.simulation_batch_id
    ) then
    raise exception 'Synthetic return item must belong to the same batch.';
  end if;

  new.is_synthetic := v_return.is_synthetic;
  new.simulation_batch_id := v_return.simulation_batch_id;

  return new;
end;
$$;

revoke all on function public.populate_return_item_batch() from public, anon;

drop trigger if exists trg_populate_return_item_batch on public.return_items;
create trigger trg_populate_return_item_batch
before insert or update of return_id, order_item_id
on public.return_items
for each row execute function public.populate_return_item_batch();

create or replace function public.validate_supplier_source_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_supplier public.supplier_registry%rowtype;
begin
  select *
  into v_supplier
  from public.supplier_registry
  where id = new.supplier_id;

  if not found then
    raise exception 'Supplier source parent supplier was not found.';
  end if;

  if new.is_synthetic then
    if not v_supplier.is_synthetic
      or v_supplier.simulation_batch_id is distinct from new.simulation_batch_id then
      raise exception
        'Synthetic supplier source must match the synthetic supplier batch.';
    end if;
  elsif v_supplier.is_synthetic then
    raise exception 'A synthetic supplier cannot have a real source.';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_supplier_source_parent() from public, anon;

drop trigger if exists trg_validate_supplier_source_parent
  on public.product_supplier_sources;
create trigger trg_validate_supplier_source_parent
before insert or update of supplier_id, is_synthetic, simulation_batch_id
on public.product_supplier_sources
for each row execute function public.validate_supplier_source_parent();

create or replace function public.validate_purchase_order_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_supplier public.supplier_registry%rowtype;
begin
  select *
  into v_supplier
  from public.supplier_registry
  where id = new.supplier_id;

  if not found then
    raise exception 'Purchase-order parent supplier was not found.';
  end if;

  if new.is_synthetic then
    if not v_supplier.is_synthetic
      or v_supplier.simulation_batch_id is distinct from new.simulation_batch_id then
      raise exception
        'Synthetic purchase order must match the synthetic supplier batch.';
    end if;
  elsif v_supplier.is_synthetic then
    raise exception 'A synthetic supplier cannot have a real purchase order.';
  end if;

  return new;
end;
$$;

revoke all on function public.validate_purchase_order_parent() from public, anon;

drop trigger if exists trg_validate_purchase_order_parent
  on public.supplier_purchase_orders;
create trigger trg_validate_purchase_order_parent
before insert or update of supplier_id, is_synthetic, simulation_batch_id
on public.supplier_purchase_orders
for each row execute function public.validate_purchase_order_parent();

create or replace function public.populate_purchase_order_line_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_po public.supplier_purchase_orders%rowtype;
  v_source public.product_supplier_sources%rowtype;
begin
  select *
  into v_po
  from public.supplier_purchase_orders
  where id = new.purchase_order_id;

  if not found then
    raise exception 'Purchase-order-line parent PO was not found.';
  end if;

  select *
  into v_source
  from public.product_supplier_sources
  where id = new.source_id;

  if not found then
    raise exception 'Purchase-order-line source was not found.';
  end if;

  if v_po.is_synthetic
    and (
      not v_source.is_synthetic
      or v_source.simulation_batch_id is distinct from v_po.simulation_batch_id
    ) then
    raise exception
      'Synthetic PO line must use the same-batch synthetic source.';
  end if;

  new.is_synthetic := v_po.is_synthetic;
  new.simulation_batch_id := v_po.simulation_batch_id;

  return new;
end;
$$;

revoke all on function public.populate_purchase_order_line_batch()
  from public, anon;

drop trigger if exists trg_populate_purchase_order_line_batch
  on public.supplier_purchase_order_lines;
create trigger trg_populate_purchase_order_line_batch
before insert or update of purchase_order_id, source_id
on public.supplier_purchase_order_lines
for each row execute function public.populate_purchase_order_line_batch();

create or replace function public.validate_supplier_receipt_parent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_po public.supplier_purchase_orders%rowtype;
begin
  select *
  into v_po
  from public.supplier_purchase_orders
  where id = new.purchase_order_id;

  if not found then
    raise exception 'Supplier receipt parent PO was not found.';
  end if;

  if new.is_synthetic
    and (
      not v_po.is_synthetic
      or v_po.simulation_batch_id is distinct from new.simulation_batch_id
    ) then
    raise exception 'Synthetic receipt must match the synthetic PO batch.';
  end if;

  if not new.is_synthetic
    and v_po.is_synthetic then
    raise exception 'A synthetic PO cannot have a real receipt.';
  end if;

  if new.is_synthetic then
    perform public.require_running_simulation_batch(
      new.simulation_batch_id
    );
  end if;

  return new;
end;
$$;

revoke all on function public.validate_supplier_receipt_parent()
  from public, anon;

drop trigger if exists trg_validate_supplier_receipt_parent
  on public.supplier_receipts;
create trigger trg_validate_supplier_receipt_parent
before insert or update of purchase_order_id, is_synthetic, simulation_batch_id
on public.supplier_receipts
for each row execute function public.validate_supplier_receipt_parent();

create or replace function public.populate_supplier_receipt_line_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.supplier_receipts%rowtype;
  v_po_line public.supplier_purchase_order_lines%rowtype;
begin
  select *
  into v_receipt
  from public.supplier_receipts
  where id = new.receipt_id;

  if not found then
    raise exception 'Receipt-line parent receipt was not found.';
  end if;

  select *
  into v_po_line
  from public.supplier_purchase_order_lines
  where id = new.purchase_order_line_id;

  if not found then
    raise exception 'Receipt-line parent PO line was not found.';
  end if;

  if v_receipt.is_synthetic
    and (
      not v_po_line.is_synthetic
      or v_po_line.simulation_batch_id is distinct from v_receipt.simulation_batch_id
    ) then
    raise exception
      'Synthetic receipt line must match the synthetic PO batch.';
  end if;

  new.is_synthetic := v_receipt.is_synthetic;
  new.simulation_batch_id := v_receipt.simulation_batch_id;

  return new;
end;
$$;

revoke all on function public.populate_supplier_receipt_line_batch()
  from public, anon;

drop trigger if exists trg_populate_supplier_receipt_line_batch
  on public.supplier_receipt_lines;
create trigger trg_populate_supplier_receipt_line_batch
before insert or update of receipt_id, purchase_order_line_id
on public.supplier_receipt_lines
for each row execute function public.populate_supplier_receipt_line_batch();

create or replace function public.update_synthetic_receipt_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_receipt public.supplier_receipts%rowtype;
  v_po_line public.supplier_purchase_order_lines%rowtype;
begin
  select *
  into v_receipt
  from public.supplier_receipts
  where id = new.receipt_id;

  select *
  into v_po_line
  from public.supplier_purchase_order_lines
  where id = new.purchase_order_line_id;

  update public.product_variants
  set stock = stock + new.quantity_received,
      updated_at = now()
  where id = v_po_line.product_variant_id;

  update public.supplier_purchase_order_lines
  set quantity_received = quantity_received + new.quantity_received
  where id = new.purchase_order_line_id;

  update public.supplier_purchase_orders
  set status = case
        when not exists (
          select 1
          from public.supplier_purchase_order_lines as line
          where line.purchase_order_id = v_receipt.purchase_order_id
            and line.quantity_received < line.quantity_ordered
        ) then 'received'
        when exists (
          select 1
          from public.supplier_purchase_order_lines as line
          where line.purchase_order_id = v_receipt.purchase_order_id
            and line.quantity_received > 0
        ) then 'partially_received'
        else 'ordered'
      end,
      updated_at = now()
  where id = v_receipt.purchase_order_id;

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

revoke all on function public.update_synthetic_receipt_inventory()
  from public, anon;

drop trigger if exists trg_update_synthetic_receipt_inventory
  on public.supplier_receipt_lines;
create trigger trg_update_synthetic_receipt_inventory
after insert
on public.supplier_receipt_lines
for each row execute function public.update_synthetic_receipt_inventory();

create or replace function public.populate_inventory_movement_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_receipt public.supplier_receipts%rowtype;
  v_return public.returns%rowtype;
begin
  if new.reference_type = 'order' then
    select *
    into v_order
    from public.orders
    where id = new.reference_id;

    if found then
      new.is_synthetic := v_order.is_synthetic;
      new.simulation_batch_id := v_order.simulation_batch_id;
    end if;
  elsif new.reference_type = 'supplier_receipt' then
    select *
    into v_receipt
    from public.supplier_receipts
    where id = new.reference_id;

    if found then
      new.is_synthetic := v_receipt.is_synthetic;
      new.simulation_batch_id := v_receipt.simulation_batch_id;
    end if;
  elsif new.reference_type = 'return' then
    select *
    into v_return
    from public.returns
    where id = new.reference_id;

    if found then
      new.is_synthetic := v_return.is_synthetic;
      new.simulation_batch_id := v_return.simulation_batch_id;
    end if;
  elsif new.reference_type = 'stock_adjustment'
    and new.is_synthetic is not true
    and new.simulation_batch_id is null then
    new.is_synthetic := false;
  end if;

  if new.is_synthetic
    and new.simulation_batch_id is null then
    raise exception 'Synthetic inventory movement has no batch.';
  end if;

  return new;
end;
$$;

revoke all on function public.populate_inventory_movement_batch()
  from public, anon;

drop trigger if exists trg_populate_inventory_movement_batch
  on public.inventory_movements;
create trigger trg_populate_inventory_movement_batch
before insert or update of reference_type, reference_id
on public.inventory_movements
for each row execute function public.populate_inventory_movement_batch();

create or replace function public.sync_inventory_movement_lots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lot public.inventory_lots%rowtype;
  v_remaining integer;
  v_quantity integer;
  v_reservation_id uuid;
begin
  if new.movement_type = 'purchase_received'
    and new.quantity_change > 0 then
    insert into public.inventory_lots (
      product_variant_id,
      origin_type,
      origin_batch_id,
      quantity_remaining,
      reserved_remaining,
      source_movement_id,
      created_at,
      is_active
    )
    values (
      new.product_variant_id,
      case
        when new.is_synthetic then 'synthetic_receipt'
        else 'real_receipt'
      end,
      new.simulation_batch_id,
      new.quantity_change,
      0,
      new.id,
      new.created_at,
      true
    );
  elsif new.movement_type = 'customer_return'
    and new.quantity_change > 0 then
    insert into public.inventory_lots (
      product_variant_id,
      origin_type,
      origin_batch_id,
      quantity_remaining,
      reserved_remaining,
      source_movement_id,
      created_at,
      is_active
    )
    values (
      new.product_variant_id,
      case
        when new.is_synthetic then 'synthetic_return'
        else 'real_return'
      end,
      new.simulation_batch_id,
      new.quantity_change,
      0,
      new.id,
      new.created_at,
      true
    );
  elsif new.movement_type = 'stock_adjustment' then
    if new.quantity_change > 0 then
      insert into public.inventory_lots (
        product_variant_id,
        origin_type,
        origin_batch_id,
        quantity_remaining,
        reserved_remaining,
        source_movement_id,
        created_at,
        is_active
      )
      values (
        new.product_variant_id,
        case
          when new.is_synthetic then 'synthetic_adjustment'
          else 'real_adjustment'
        end,
        new.simulation_batch_id,
        new.quantity_change,
        0,
        new.id,
        new.created_at,
        true
      );
    elsif new.quantity_change < 0 then
      v_remaining := abs(new.quantity_change);

      for v_lot in
        select *
        from public.inventory_lots
        where product_variant_id = new.product_variant_id
          and is_active
          and quantity_remaining > 0
        order by created_at, id
        for update
      loop
        v_quantity := least(v_remaining, v_lot.quantity_remaining);

        update public.inventory_lots
        set quantity_remaining = quantity_remaining - v_quantity
        where id = v_lot.id;

        insert into public.inventory_lot_allocations (
          lot_id,
          movement_id,
          product_variant_id,
          origin_batch_id,
          consuming_order_id,
          consuming_real_transaction,
          transaction_type,
          quantity
        )
        values (
          v_lot.id,
          new.id,
          new.product_variant_id,
          v_lot.origin_batch_id,
          null,
          false,
          'deduction',
          v_quantity
        );

        v_remaining := v_remaining - v_quantity;
        exit when v_remaining = 0;
      end loop;
    end if;
  elsif new.movement_type = 'order_reserved'
    and new.quantity_change < 0 then
    v_remaining := abs(new.quantity_change);

    for v_lot in
      select *
      from public.inventory_lots
      where product_variant_id = new.product_variant_id
        and is_active
        and quantity_remaining - reserved_remaining > 0
        and (
          (new.is_synthetic and origin_type like 'synthetic_%')
          or
          (not new.is_synthetic and origin_type like 'real_%')
        )
      order by created_at, id
      for update
    loop
      v_quantity := least(
        v_remaining,
        v_lot.quantity_remaining - v_lot.reserved_remaining
      );

      update public.inventory_lots
      set reserved_remaining = reserved_remaining + v_quantity
      where id = v_lot.id;

      insert into public.inventory_lot_allocations (
        lot_id,
        movement_id,
        product_variant_id,
        origin_batch_id,
        consuming_order_id,
        consuming_real_transaction,
        transaction_type,
        quantity
      )
      values (
        v_lot.id,
        new.id,
        new.product_variant_id,
        new.simulation_batch_id,
        new.reference_id,
        not new.is_synthetic,
        'reservation',
        v_quantity
      );

      v_remaining := v_remaining - v_quantity;
      exit when v_remaining = 0;
    end loop;

    if v_remaining <> 0 then
      raise exception
        'Unable to establish inventory provenance for reserved units.';
    end if;
  elsif new.movement_type = 'order_released'
    and new.quantity_change > 0 then
    update public.inventory_lots as lot
    set reserved_remaining =
      greatest(lot.reserved_remaining - allocation.quantity, 0)
    from public.inventory_lot_allocations as allocation
    where allocation.lot_id = lot.id
      and allocation.consuming_order_id = new.reference_id
      and allocation.transaction_type = 'reservation';

    update public.inventory_lot_allocations
    set transaction_type = 'release'
    where consuming_order_id = new.reference_id
      and transaction_type = 'reservation';
  elsif new.movement_type = 'order_deducted'
    and new.quantity_change < 0 then
    v_remaining := abs(new.quantity_change);

    for v_lot in
      select lot.*
      from public.inventory_lots as lot
      join public.inventory_lot_allocations as allocation
        on allocation.lot_id = lot.id
      where allocation.consuming_order_id = new.reference_id
        and allocation.transaction_type = 'reservation'
        and lot.product_variant_id = new.product_variant_id
        and lot.reserved_remaining > 0
      order by lot.created_at, lot.id
      for update of lot
    loop
      v_quantity := least(
        v_remaining,
        v_lot.reserved_remaining
      );

      update public.inventory_lots
      set quantity_remaining = quantity_remaining - v_quantity,
          reserved_remaining = reserved_remaining - v_quantity
      where id = v_lot.id;

      insert into public.inventory_lot_allocations (
        lot_id,
        movement_id,
        product_variant_id,
        origin_batch_id,
        consuming_order_id,
        consuming_real_transaction,
        transaction_type,
        quantity
      )
      values (
        v_lot.id,
        new.id,
        new.product_variant_id,
        v_lot.origin_batch_id,
        new.reference_id,
        not new.is_synthetic,
        'deduction',
        v_quantity
      );

      update public.inventory_lot_allocations
      set transaction_type = 'deduction'
      where lot_id = v_lot.id
        and consuming_order_id = new.reference_id
        and transaction_type = 'reservation';

      v_remaining := v_remaining - v_quantity;
      exit when v_remaining = 0;
    end loop;

    if v_remaining <> 0 then
      raise exception
        'Unable to reconcile reserved inventory lots for order deduction.';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_inventory_movement_lots()
  from public, anon;

drop trigger if exists trg_sync_inventory_movement_lots
  on public.inventory_movements;
create trigger trg_sync_inventory_movement_lots
after insert
on public.inventory_movements
for each row execute function public.sync_inventory_movement_lots();

create or replace function public.record_order_item_reservation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select *
  into v_order
  from public.orders
  where id = new.order_id;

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
    new.product_variant_id,
    'order_reserved',
    -new.quantity,
    'order',
    new.order_id,
    'Order stock reserved.',
    auth.uid(),
    v_order.is_synthetic,
    v_order.simulation_batch_id
  );

  return new;
end;
$$;

revoke all on function public.record_order_item_reservation()
  from public, anon;

drop trigger if exists trg_record_order_item_reservation
  on public.order_items;
create trigger trg_record_order_item_reservation
after insert
on public.order_items
for each row execute function public.record_order_item_reservation();

create or replace function public.populate_audit_batch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_return public.returns%rowtype;
  v_po public.supplier_purchase_orders%rowtype;
  v_receipt public.supplier_receipts%rowtype;
  v_profile public.profiles%rowtype;
begin
  if new.is_synthetic
    and new.simulation_batch_id is not null then
    perform public.require_running_simulation_batch(
      new.simulation_batch_id
    );
    return new;
  end if;

  if new.entity_type = 'order' then
    select *
    into v_order
    from public.orders
    where id::text = new.entity_id;

    if found then
      new.is_synthetic := v_order.is_synthetic;
      new.simulation_batch_id := v_order.simulation_batch_id;
    end if;
  elsif new.entity_type = 'return' then
    select *
    into v_return
    from public.returns
    where id::text = new.entity_id;

    if found then
      new.is_synthetic := v_return.is_synthetic;
      new.simulation_batch_id := v_return.simulation_batch_id;
    end if;
  elsif new.entity_type = 'supplier_purchase_order' then
    select *
    into v_po
    from public.supplier_purchase_orders
    where id::text = new.entity_id;

    if found then
      new.is_synthetic := v_po.is_synthetic;
      new.simulation_batch_id := v_po.simulation_batch_id;
    end if;
  elsif new.entity_type = 'supplier_receipt' then
    select *
    into v_receipt
    from public.supplier_receipts
    where id::text = new.entity_id;

    if found then
      new.is_synthetic := v_receipt.is_synthetic;
      new.simulation_batch_id := v_receipt.simulation_batch_id;
    end if;
  elsif new.entity_type = 'profile' then
    select *
    into v_profile
    from public.profiles
    where id::text = new.entity_id;

    if found then
      new.is_synthetic := v_profile.is_synthetic;
      new.simulation_batch_id := v_profile.simulation_batch_id;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.populate_audit_batch() from public, anon;

drop trigger if exists trg_populate_audit_batch
  on public.admin_audit_log;
create trigger trg_populate_audit_batch
before insert or update of entity_type, entity_id
on public.admin_audit_log
for each row execute function public.populate_audit_batch();

create or replace function public.complete_simulation_payment(
  p_batch_id uuid,
  p_order_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_payment_id uuid;
  v_reference text;
  v_event_reference text;
begin
  if auth.uid() is null
    and coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role'
    then
    if not public.is_simulation_admin() then
      raise exception 'Simulation administrator access is required.'
        using errcode = '42501';
    end if;
  end if;

  perform public.require_running_simulation_batch(p_batch_id);

  select *
  into v_order
  from public.orders
  where id = p_order_id
    and is_synthetic = true
    and simulation_batch_id = p_batch_id
  for update;

  if not found then
    raise exception 'Synthetic order or batch was not found.';
  end if;

  v_reference :=
    'SIMULATION-' || p_batch_id::text || '-' || p_order_id::text;
  v_event_reference :=
    'SIM-EVENT-' || p_batch_id::text || '-' || p_order_id::text;

  if v_order.payment_status = 'paid'
    and v_order.inventory_state = 'deducted' then
    if v_order.provider_reference is distinct from v_reference then
      raise exception
        'Synthetic order is already paid with a conflicting reference.';
    end if;
  elsif v_order.payment_status = 'pending'
    and v_order.inventory_state = 'reserved'
    and v_order.status = 'pending' then
    perform public.confirm_order_payment(p_order_id, v_reference);
  else
    raise exception
      'Only pending synthetic orders with reserved stock can be paid.';
  end if;

  insert into public.payments (
    order_id,
    provider,
    provider_payment_id,
    provider_session_id,
    amount,
    currency,
    status,
    idempotency_key,
    metadata,
    is_synthetic,
    simulation_batch_id
  )
  values (
    p_order_id,
    'simulation',
    v_reference,
    null,
    v_order.total,
    v_order.currency,
    'succeeded',
    'simulation:' || p_batch_id::text || ':' || p_order_id::text,
    jsonb_build_object(
      'batch_id', p_batch_id,
      'synthetic', true,
      'external_payment', false,
      'provider_reference', v_reference
    ),
    true,
    p_batch_id
  )
  on conflict (order_id, provider, idempotency_key)
  do update set
    provider_payment_id = excluded.provider_payment_id,
    amount = excluded.amount,
    currency = excluded.currency,
    status = 'succeeded',
    metadata = excluded.metadata,
    is_synthetic = true,
    simulation_batch_id = p_batch_id,
    updated_at = now()
  returning id into v_payment_id;

  insert into public.payment_events (
    payment_id,
    provider_event_id,
    event_type,
    payload,
    is_synthetic,
    simulation_batch_id
  )
  values (
    v_payment_id,
    v_event_reference,
    'payment_succeeded',
    jsonb_build_object(
      'batch_id', p_batch_id,
      'synthetic', true,
      'external_payment', false,
      'order_id', p_order_id,
      'provider_reference', v_reference
    ),
    true,
    p_batch_id
  )
  on conflict (provider_event_id) do nothing;

  if not exists (
    select 1
    from public.admin_audit_log
    where is_synthetic = true
      and simulation_batch_id = p_batch_id
      and action = 'complete_simulation_payment'
      and entity_type = 'order'
      and entity_id = p_order_id::text
  ) then
    insert into public.admin_audit_log (
      actor_id,
      action,
      entity_type,
      entity_id,
      details,
      is_synthetic,
      simulation_batch_id
    )
    values (
      auth.uid(),
      'complete_simulation_payment',
      'order',
      p_order_id::text,
      jsonb_build_object(
        'batch_id', p_batch_id,
        'provider_reference', v_reference,
        'payment_id', v_payment_id,
        'external_payment', false
      ),
      true,
      p_batch_id
    );
  end if;

  return v_payment_id;
end;
$$;

revoke all on function public.complete_simulation_payment(uuid, uuid)
  from public, anon;
grant execute on function public.complete_simulation_payment(uuid, uuid)
  to authenticated;

create or replace function public.rollback_simulation_batch(
  p_batch_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run_id uuid;
  v_before jsonb;
  v_bad_real_consumption integer;
  v_bad_synthetic_consumption integer;
  v_variant record;
  v_remaining integer;
  v_reserved integer;
  v_report jsonb;
begin
  if auth.uid() is null
    and coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role' then
    if not public.is_simulation_admin() then
      raise exception 'Simulation administrator access is required.'
        using errcode = '42501';
    end if;
  end if;

  perform 1
  from public.simulation_batches
  where id = p_batch_id
  for update;

  if not found then
    raise exception 'Simulation batch was not found.';
  end if;

  if exists (
    select 1
    from public.simulation_batches
    where id = p_batch_id
      and status = 'rolled_back'
  ) then
    raise exception 'The simulation batch has already been rolled back.';
  end if;

  if exists (
    select 1
    from public.simulation_batches
    where id = p_batch_id
      and status not in ('running', 'completed', 'archived')
  ) then
    raise exception 'The batch is not eligible for rollback.';
  end if;

  insert into public.simulation_rollback_runs (
    batch_id,
    initiated_by,
    status
  )
  values (
    p_batch_id,
    auth.uid(),
    'running'
  )
  on conflict (batch_id) do update
  set initiated_at = now(),
      initiated_by = auth.uid(),
      completed_at = null,
      status = 'running',
      report = '{}'::jsonb
  returning id into v_run_id;

  select count(*)
  into v_bad_real_consumption
  from public.inventory_lot_allocations as allocation
  join public.inventory_lots as lot
    on lot.id = allocation.lot_id
  where lot.origin_batch_id = p_batch_id
    and allocation.consuming_real_transaction = true
    and allocation.transaction_type = 'deduction';

  select count(*)
  into v_bad_synthetic_consumption
  from public.inventory_lot_allocations as allocation
  join public.inventory_lots as lot
    on lot.id = allocation.lot_id
  where allocation.origin_batch_id = p_batch_id
    and lot.origin_batch_id is null
    and allocation.transaction_type = 'deduction';

  if v_bad_real_consumption > 0
    or v_bad_synthetic_consumption > 0 then
    v_report := jsonb_build_object(
      'status', 'refused',
      'reason',
        'Cross-origin inventory consumption prevents safe rollback.',
      'bad_real_consumption', v_bad_real_consumption,
      'bad_synthetic_consumption', v_bad_synthetic_consumption
    );

    update public.simulation_rollback_runs
    set status = 'refused',
        completed_at = now(),
        report = v_report
    where id = v_run_id;

    raise exception
      'Unsafe rollback: inventory provenance would affect real business activity.';
  end if;

  v_before := jsonb_build_object(
    'physical_stock',
      (select coalesce(sum(stock), 0) from public.product_variants),
    'reserved_stock',
      (select coalesce(sum(reserved_stock), 0)
       from public.product_variants),
    'synthetic_orders',
      (select count(*)
       from public.orders
       where is_synthetic
         and simulation_batch_id = p_batch_id),
    'synthetic_payments',
      (select count(*)
       from public.payments
       where is_synthetic
         and simulation_batch_id = p_batch_id)
  );

  for v_variant in
    select
      variant.id,
      variant.stock,
      variant.reserved_stock
    from public.product_variants as variant
    for update of variant
  loop
    select coalesce(
      sum(lot.quantity_remaining),
      0
    )::integer
    into v_remaining
    from public.inventory_lots as lot
    where lot.product_variant_id = v_variant.id
      and lot.origin_batch_id = p_batch_id
      and lot.is_active;

    select coalesce(
      sum(lot.reserved_remaining),
      0
    )::integer
    into v_reserved
    from public.inventory_lots as lot
    where lot.product_variant_id = v_variant.id
      and lot.origin_batch_id = p_batch_id
      and lot.is_active;

    if v_variant.stock - v_remaining < 0
      or v_variant.reserved_stock - v_reserved < 0
      or v_variant.stock - v_remaining
         < v_variant.reserved_stock - v_reserved then
      v_report := jsonb_build_object(
        'status', 'refused',
        'reason', 'Rollback would invalidate variant stock.',
        'product_variant_id', v_variant.id,
        'remaining_synthetic_units', v_remaining,
        'remaining_synthetic_reserved_units', v_reserved
      );

      update public.simulation_rollback_runs
      set status = 'refused',
          completed_at = now(),
          report = v_report
      where id = v_run_id;

      raise exception
        'Unsafe rollback for variant %.',
        v_variant.id;
    end if;

    if v_remaining > 0
      or v_reserved > 0 then
      update public.product_variants
      set stock = stock - v_remaining,
          reserved_stock = reserved_stock - v_reserved,
          updated_at = now()
      where id = v_variant.id;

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
        v_variant.id,
        'stock_adjustment',
        -v_remaining,
        'simulation_rollback',
        p_batch_id,
        'Rollback reversal for simulation batch.',
        auth.uid(),
        true,
        p_batch_id
      );

      update public.inventory_lots
      set is_active = false
      where product_variant_id = v_variant.id
        and origin_batch_id = p_batch_id
        and is_active;
    end if;
  end loop;

  update public.simulation_batches
  set status = 'rolled_back',
      completed_at = now(),
      metadata =
        coalesce(metadata, '{}'::jsonb)
        || jsonb_build_object(
          'rollback_before', v_before,
          'rollback_completed_at', now()
        )
  where id = p_batch_id;

  v_report := jsonb_build_object(
    'status', 'completed',
    'batch_id', p_batch_id,
    'rollback_run_id', v_run_id,
    'before', v_before,
    'real_inventory_preserved', true,
    'synthetic_lots_archived', true,
    'synthetic_records_archived', true
  );

  update public.simulation_rollback_runs
  set status = 'completed',
      completed_at = now(),
      report = v_report
  where id = v_run_id;

  return v_report;
end;
$$;

revoke all on function public.rollback_simulation_batch(uuid)
  from public, anon;
grant execute on function public.rollback_simulation_batch(uuid)
  to authenticated;

insert into public.inventory_lots (
  product_variant_id,
  origin_type,
  quantity_remaining,
  reserved_remaining,
  created_at,
  is_active
)
select
  variant.id,
  'real_opening',
  variant.stock,
  variant.reserved_stock,
  now(),
  true
from public.product_variants as variant
where not exists (
  select 1
  from public.inventory_lots as lot
  where lot.product_variant_id = variant.id
    and lot.origin_type = 'real_opening'
);

drop policy if exists "Simulation batches admin select"
  on public.simulation_batches;
create policy "Simulation batches admin select"
  on public.simulation_batches
  for select
  to authenticated
  using (public.is_simulation_admin());

drop policy if exists "Simulation batches admin insert"
  on public.simulation_batches;
create policy "Simulation batches admin insert"
  on public.simulation_batches
  for insert
  to authenticated
  with check (public.is_simulation_admin());

drop policy if exists "Simulation batches admin update"
  on public.simulation_batches;
create policy "Simulation batches admin update"
  on public.simulation_batches
  for update
  to authenticated
  using (public.is_simulation_admin())
  with check (public.is_simulation_admin());

drop policy if exists "Simulation lots admin"
  on public.inventory_lots;
create policy "Simulation lots admin"
  on public.inventory_lots
  for all
  to authenticated
  using (public.is_simulation_admin())
  with check (public.is_simulation_admin());

drop policy if exists "Simulation lot allocations admin"
  on public.inventory_lot_allocations;
create policy "Simulation lot allocations admin"
  on public.inventory_lot_allocations
  for all
  to authenticated
  using (public.is_simulation_admin())
  with check (public.is_simulation_admin());

drop policy if exists "Simulation baselines admin"
  on public.simulation_inventory_baselines;
create policy "Simulation baselines admin"
  on public.simulation_inventory_baselines
  for all
  to authenticated
  using (public.is_simulation_admin())
  with check (public.is_simulation_admin());

drop policy if exists "Simulation rollback runs admin"
  on public.simulation_rollback_runs;
create policy "Simulation rollback runs admin"
  on public.simulation_rollback_runs
  for all
  to authenticated
  using (public.is_simulation_admin())
  with check (public.is_simulation_admin());

grant select on public.simulation_batches,
  public.inventory_lots,
  public.inventory_lot_allocations,
  public.simulation_inventory_baselines,
  public.simulation_rollback_runs
  to authenticated;

grant insert, update, delete on public.simulation_batches,
  public.inventory_lots,
  public.inventory_lot_allocations,
  public.simulation_inventory_baselines,
  public.simulation_rollback_runs
  to authenticated;

create or replace view public.admin_v_sales_daily_real
with (security_invoker = true)
as
select
  ((created_at at time zone 'Asia/Manila'))::date as sale_date,
  count(*)::bigint as order_count,
  count(*) filter (where payment_status = 'paid')::bigint
    as paid_order_count,
  coalesce(
    sum(total) filter (where payment_status = 'paid'),
    0
  )::numeric(14, 2) as paid_revenue,
  count(*) filter (
    where payment_status = 'paid'
      and status in ('pending', 'confirmed', 'processing')
  )::bigint as paid_to_fulfill_count
from public.orders
where is_synthetic = false
group by ((created_at at time zone 'Asia/Manila'))::date;

create or replace view public.admin_v_sales_daily_synthetic
with (security_invoker = true)
as
select
  ((created_at at time zone 'Asia/Manila'))::date as sale_date,
  count(*)::bigint as order_count,
  count(*) filter (where payment_status = 'paid')::bigint
    as paid_order_count,
  coalesce(
    sum(total) filter (where payment_status = 'paid'),
    0
  )::numeric(14, 2) as paid_revenue,
  count(*) filter (
    where payment_status = 'paid'
      and status in ('pending', 'confirmed', 'processing')
  )::bigint as paid_to_fulfill_count
from public.orders
where is_synthetic = true
  and exists (
    select 1
    from public.simulation_batches as batch
    where batch.id = orders.simulation_batch_id
      and batch.status in ('running', 'completed', 'archived')
  )
group by ((created_at at time zone 'Asia/Manila'))::date;

create or replace view public.admin_v_sales_daily
with (security_invoker = true)
as
select
  ((created_at at time zone 'Asia/Manila'))::date as sale_date,
  count(*)::bigint as order_count,
  count(*) filter (where payment_status = 'paid')::bigint
    as paid_order_count,
  coalesce(
    sum(total) filter (where payment_status = 'paid'),
    0
  )::numeric(14, 2) as paid_revenue,
  count(*) filter (
    where payment_status = 'paid'
      and status in ('pending', 'confirmed', 'processing')
  )::bigint as paid_to_fulfill_count
from public.orders
where is_synthetic = false
  or exists (
    select 1
    from public.simulation_batches as batch
    where batch.id = orders.simulation_batch_id
      and batch.status in ('running', 'completed', 'archived')
  )
group by ((created_at at time zone 'Asia/Manila'))::date;

create or replace view public.admin_v_operational_summary_real
with (security_invoker = true)
as
select
  count(*)::bigint as total_orders,
  count(*) filter (where status = 'pending')::bigint as pending_orders,
  count(*) filter (where status = 'confirmed')::bigint as confirmed_orders,
  count(*) filter (where status = 'processing')::bigint as processing_orders,
  count(*) filter (where status = 'shipped')::bigint as shipped_orders,
  count(*) filter (where status = 'delivered')::bigint as delivered_orders,
  count(*) filter (where status = 'cancelled')::bigint as cancelled_orders,
  count(*) filter (where payment_status = 'paid')::bigint as paid_orders,
  coalesce(sum(total) filter (where payment_status = 'paid'), 0)::numeric(14, 2)
    as paid_revenue,
  coalesce(sum(total) filter (where payment_status = 'pending'), 0)::numeric(14, 2)
    as pending_revenue,
  coalesce(sum(total) filter (where status = 'cancelled'), 0)::numeric(14, 2)
    as cancelled_value,
  count(*) filter (
    where created_at >= date_trunc('month', now())
  )::bigint as current_month_orders,
  coalesce(
    sum(total) filter (
      where payment_status = 'paid'
        and created_at >= date_trunc('month', now())
    ),
    0
  )::numeric(14, 2) as current_month_paid_revenue,
  count(*) filter (
    where payment_status = 'paid'
      and status in ('pending', 'confirmed', 'processing')
      and created_at >= date_trunc('month', now())
  )::bigint as current_month_paid_to_fulfill
from public.orders
where is_synthetic = false;

create or replace view public.admin_v_operational_summary_synthetic
with (security_invoker = true)
as
select
  count(*)::bigint as total_orders,
  count(*) filter (where status = 'pending')::bigint as pending_orders,
  count(*) filter (where status = 'confirmed')::bigint as confirmed_orders,
  count(*) filter (where status = 'processing')::bigint as processing_orders,
  count(*) filter (where status = 'shipped')::bigint as shipped_orders,
  count(*) filter (where status = 'delivered')::bigint as delivered_orders,
  count(*) filter (where status = 'cancelled')::bigint as cancelled_orders,
  count(*) filter (where payment_status = 'paid')::bigint as paid_orders,
  coalesce(sum(total) filter (where payment_status = 'paid'), 0)::numeric(14, 2)
    as paid_revenue,
  coalesce(sum(total) filter (where payment_status = 'pending'), 0)::numeric(14, 2)
    as pending_revenue,
  coalesce(sum(total) filter (where status = 'cancelled'), 0)::numeric(14, 2)
    as cancelled_value,
  count(*) filter (
    where created_at >= date_trunc('month', now())
  )::bigint as current_month_orders,
  coalesce(
    sum(total) filter (
      where payment_status = 'paid'
        and created_at >= date_trunc('month', now())
    ),
    0
  )::numeric(14, 2) as current_month_paid_revenue,
  count(*) filter (
    where payment_status = 'paid'
      and status in ('pending', 'confirmed', 'processing')
      and created_at >= date_trunc('month', now())
  )::bigint as current_month_paid_to_fulfill
from public.orders
where is_synthetic = true
  and exists (
    select 1
    from public.simulation_batches as batch
    where batch.id = orders.simulation_batch_id
      and batch.status in ('running', 'completed', 'archived')
  );

create or replace view public.admin_v_actual_sales_real
with (security_invoker = true)
as
select sales.*
from public.admin_v_actual_sales as sales
join public.orders as order_record
  on order_record.id = sales.order_id
where order_record.is_synthetic = false;

create or replace view public.admin_v_actual_sales_synthetic
with (security_invoker = true)
as
select sales.*
from public.admin_v_actual_sales as sales
join public.orders as order_record
  on order_record.id = sales.order_id
where order_record.is_synthetic = true
  and exists (
    select 1
    from public.simulation_batches as batch
    where batch.id = order_record.simulation_batch_id
      and batch.status in ('running', 'completed', 'archived')
  );

create or replace view public.admin_v_supplier_summary_real
with (security_invoker = true)
as
select
  count(*) filter (where verification_status = 'active')::bigint
    as active_suppliers,
  count(*) filter (where verification_status = 'pending_verification')::bigint
    as pending_suppliers,
  count(*) filter (where verification_status = 'inactive')::bigint
    as inactive_suppliers
from public.supplier_registry
where is_synthetic = false;

create or replace view public.admin_v_supplier_summary_synthetic
with (security_invoker = true)
as
select
  count(*) filter (where verification_status = 'active')::bigint
    as active_suppliers,
  count(*) filter (where verification_status = 'pending_verification')::bigint
    as pending_suppliers,
  count(*) filter (where verification_status = 'inactive')::bigint
    as inactive_suppliers
from public.supplier_registry
where is_synthetic = true
  and exists (
    select 1
    from public.simulation_batches as batch
    where batch.id = supplier_registry.simulation_batch_id
      and batch.status in ('running', 'completed', 'archived')
  );

grant select on public.admin_v_sales_daily_real
  to authenticated;
grant select on public.admin_v_sales_daily_synthetic
  to authenticated;
grant select on public.admin_v_operational_summary_real
  to authenticated;
grant select on public.admin_v_operational_summary_synthetic
  to authenticated;
grant select on public.admin_v_actual_sales_real
  to authenticated;
grant select on public.admin_v_actual_sales_synthetic
  to authenticated;
grant select on public.admin_v_supplier_summary_real
  to authenticated;
grant select on public.admin_v_supplier_summary_synthetic
  to authenticated;

commit;

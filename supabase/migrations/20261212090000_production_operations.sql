begin;

-- Remove demonstration-only analytics and accounting objects.
drop view if exists public.analytics_v_procurement_accounting cascade;
drop view if exists public.analytics_v_general_ledger cascade;
drop view if exists public.analytics_v_journal_balance_check cascade;
drop view if exists public.analytics_v_trial_balance cascade;
drop view if exists public.analytics_v_sales_daily cascade;
drop view if exists public.analytics_v_sales_monthly cascade;
drop view if exists public.analytics_v_sales_category_pivot cascade;
drop view if exists public.analytics_v_profit_daily cascade;
drop view if exists public.analytics_v_restock_recommendations cascade;
drop view if exists public.analytics_v_inventory_health cascade;

drop table if exists public.analytics_journal_lines cascade;
drop table if exists public.analytics_journal_entries cascade;
drop table if exists public.analytics_supplier_payments cascade;
drop table if exists public.analytics_supplier_invoices cascade;
drop table if exists public.analytics_sales_settlements cascade;
drop table if exists public.analytics_procurement_decisions cascade;
drop table if exists public.analytics_chart_of_accounts cascade;
drop table if exists public.analytics_inventory_movements cascade;
drop table if exists public.analytics_inventory_balances cascade;
drop table if exists public.analytics_returns cascade;
drop table if exists public.analytics_sales_facts cascade;
drop table if exists public.analytics_purchase_order_lines cascade;
drop table if exists public.analytics_purchase_orders cascade;
drop table if exists public.analytics_operating_expenses cascade;
drop table if exists public.analytics_sales_targets cascade;
drop table if exists public.analytics_sales_forecasts cascade;
drop table if exists public.analytics_suppliers cascade;
drop table if exists public.analytics_warehouses cascade;
drop table if exists public.analytics_date_dim cascade;

-- Keep historical records, but do not expose products that cannot be sold.
update public.products
set is_active = false,
    updated_at = now()
where is_active
  and (
    price <= 0
    or coalesce(tag, '') in ('PLACEHOLDER', 'PREVIEW')
    or not exists (
      select 1
      from public.product_variants
      where product_variants.product_id = products.id
    )
  );

alter table public.products
  add column if not exists sku text,
  add column if not exists published_at timestamptz;

create unique index if not exists products_sku_unique_idx
  on public.products(sku)
  where sku is not null;

create index if not exists products_active_id_idx
  on public.products(is_active, id);

-- The hosted database already uses reservation-based inventory. Add the
-- columns here so a clean deployment has the same invariant.
alter table public.orders
  add column if not exists inventory_state text not null default 'reserved',
  add column if not exists provider_reference text,
  add column if not exists payment_confirmed_at timestamptz,
  add column if not exists inventory_released_at timestamptz,
  add column if not exists version integer not null default 1,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_reason text;

alter table public.orders
  drop constraint if exists orders_inventory_state_check;
alter table public.orders
  add constraint orders_inventory_state_check
  check (inventory_state in ('reserved', 'deducted', 'released', 'legacy'));

alter table public.product_variants
  add column if not exists reserved_stock integer not null default 0;

alter table public.product_variants
  drop constraint if exists product_variants_reserved_stock_check;
alter table public.product_variants
  add constraint product_variants_reserved_stock_check
  check (reserved_stock >= 0 and reserved_stock <= stock);

alter table public.order_items
  add column if not exists product_variant_id uuid
    references public.product_variants(id) on delete restrict;

-- Backfill existing order items without allowing the immutability trigger to
-- reject this one-time migration.
do $$
begin
  if exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.order_items'::regclass
      and tgname = 'trg_guard_order_item_mutation'
      and not tgisinternal
  ) then
    alter table public.order_items
      disable trigger trg_guard_order_item_mutation;
  end if;
end;
$$;

update public.order_items as item
set product_variant_id = variant.id
from public.product_variants as variant
where item.product_variant_id is null
  and variant.product_id = item.product_id
  and variant.size = item.selected_size;

do $$
begin
  if exists (
    select 1
    from pg_trigger
    where tgrelid = 'public.order_items'::regclass
      and tgname = 'trg_guard_order_item_mutation'
      and not tgisinternal
  ) then
    alter table public.order_items
      enable trigger trg_guard_order_item_mutation;
  end if;
end;
$$;

alter table public.orders
  drop constraint if exists orders_total_check;
alter table public.orders
  add constraint orders_total_check
  check (total = subtotal - discount + shipping_cost);

create index if not exists orders_created_at_idx
  on public.orders(created_at desc);
create index if not exists orders_status_created_at_idx
  on public.orders(status, created_at desc);
create index if not exists orders_payment_status_created_at_idx
  on public.orders(payment_status, created_at desc);
create index if not exists order_items_product_variant_idx
  on public.order_items(product_variant_id);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_variant_id uuid not null
    references public.product_variants(id) on delete restrict,
  movement_type text not null
    check (movement_type in (
      'order_reserved',
      'order_released',
      'order_deducted',
      'purchase_received',
      'customer_return',
      'stock_adjustment'
    )),
  quantity_change integer not null check (quantity_change <> 0),
  reference_type text not null,
  reference_id uuid,
  reason text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists inventory_movements_variant_created_idx
  on public.inventory_movements(product_variant_id, created_at desc);

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  from_payment_status text,
  to_payment_status text,
  reason text,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists order_status_history_order_created_idx
  on public.order_status_history(order_id, created_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  provider text not null,
  provider_payment_id text,
  provider_session_id text,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null
    check (status in (
      'pending',
      'processing',
      'succeeded',
      'failed',
      'cancelled',
      'refunded',
      'partially_refunded'
    )),
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_payment_id),
  unique (provider, provider_session_id),
  unique (order_id, provider, idempotency_key)
);

create index if not exists payments_order_created_idx
  on public.payments(order_id, created_at desc);

create table if not exists public.payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  provider_event_id text not null unique,
  event_type text not null,
  payload jsonb not null,
  processed_at timestamptz not null default now()
);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  carrier text,
  tracking_number text,
  status text not null default 'pending'
    check (status in (
      'pending',
      'label_created',
      'in_transit',
      'delivered',
      'returned'
    )),
  shipped_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  reason text not null,
  status text not null default 'requested'
    check (status in (
      'requested',
      'approved',
      'received',
      'rejected',
      'completed'
    )),
  refund_amount numeric(12, 2)
    check (refund_amount is null or refund_amount >= 0),
  restock boolean not null default false,
  requested_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.returns(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unique (return_id, order_item_id)
);

create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx
  on public.admin_audit_log(created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

drop trigger if exists product_variants_set_updated_at on public.product_variants;
create trigger product_variants_set_updated_at
before update on public.product_variants
for each row execute function public.set_updated_at();

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

drop trigger if exists payments_set_updated_at on public.payments;
create trigger payments_set_updated_at
before update on public.payments
for each row execute function public.set_updated_at();

drop trigger if exists shipments_set_updated_at on public.shipments;
create trigger shipments_set_updated_at
before update on public.shipments
for each row execute function public.set_updated_at();

drop trigger if exists returns_set_updated_at on public.returns;
create trigger returns_set_updated_at
before update on public.returns
for each row execute function public.set_updated_at();

-- Make the existing checkout reservation trigger idempotent.
create or replace function public.reserve_order_item_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inventory_state text;
  v_variant_id uuid;
begin
  select o.inventory_state
  into v_inventory_state
  from public.orders as o
  where o.id = new.order_id
  for update;

  if not found then
    raise exception 'Order does not exist.';
  end if;

  if v_inventory_state <> 'reserved' then
    raise exception 'New order items can only be added while inventory is reserved.';
  end if;

  if new.product_id is null or new.quantity is null or new.quantity < 1 then
    raise exception 'A valid product and positive quantity are required.';
  end if;

  update public.product_variants as variant
  set reserved_stock = variant.reserved_stock + new.quantity,
      updated_at = now()
  where variant.product_id = new.product_id
    and variant.size = new.selected_size
    and variant.stock - variant.reserved_stock >= new.quantity
  returning variant.id into v_variant_id;

  if v_variant_id is null then
    raise exception 'Insufficient available stock for product %, size %.',
      new.product_id,
      new.selected_size;
  end if;

  new.product_variant_id := v_variant_id;
  return new;
end;
$$;

drop trigger if exists trg_reserve_order_item_stock on public.order_items;
create trigger trg_reserve_order_item_stock
before insert on public.order_items
for each row execute function public.reserve_order_item_stock();

create or replace function public.guard_order_item_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inventory_state text;
begin
  select o.inventory_state
  into v_inventory_state
  from public.orders as o
  where o.id = old.order_id;

  if v_inventory_state is distinct from 'legacy' then
    raise exception
      'Order items are immutable after checkout. Cancel or release the order through the controlled workflow.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_order_item_mutation on public.order_items;
create trigger trg_guard_order_item_mutation
before update or delete on public.order_items
for each row execute function public.guard_order_item_mutation();

create or replace function public.guard_order_payment_inventory_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request_role text := coalesce(auth.jwt() ->> 'role', '');
begin
  if v_request_role <> 'service_role'
    and not public.is_admin()
    and (
      new.inventory_state is distinct from old.inventory_state
      or new.provider_reference is distinct from old.provider_reference
      or new.payment_confirmed_at is distinct from old.payment_confirmed_at
      or new.inventory_released_at is distinct from old.inventory_released_at
      or new.payment_status is distinct from old.payment_status
      or (old.inventory_state = 'reserved' and new.status = 'cancelled')
    ) then
    raise exception
      'Payment and inventory state changes must use the trusted server-side workflow.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_order_payment_inventory_fields on public.orders;
create trigger trg_guard_order_payment_inventory_fields
before update on public.orders
for each row execute function public.guard_order_payment_inventory_fields();

create or replace function public.confirm_order_payment(
  p_order_id uuid,
  p_provider_reference text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_variant_id uuid;
begin
  if p_order_id is null
    or nullif(btrim(p_provider_reference), '') is null then
    raise exception 'Order ID and verified provider reference are required.';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.payment_status = 'paid'
    and v_order.inventory_state = 'deducted' then
    if v_order.provider_reference = btrim(p_provider_reference) then
      return;
    end if;
    raise exception 'Order is already confirmed with a different provider reference.';
  end if;

  if v_order.payment_status <> 'pending'
    or v_order.inventory_state <> 'reserved'
    or v_order.status <> 'pending' then
    raise exception 'Only pending orders with reserved stock can be confirmed.';
  end if;

  for v_item in
    select
      item.product_id,
      item.selected_size,
      sum(item.quantity)::integer as quantity
    from public.order_items as item
    where item.order_id = p_order_id
    group by item.product_id, item.selected_size
    order by item.product_id, item.selected_size
  loop
    update public.product_variants as variant
    set stock = variant.stock - v_item.quantity,
        reserved_stock = variant.reserved_stock - v_item.quantity,
        updated_at = now()
    where variant.product_id = v_item.product_id
      and variant.size = v_item.selected_size
      and variant.stock >= v_item.quantity
      and variant.reserved_stock >= v_item.quantity
    returning variant.id into v_variant_id;

    if v_variant_id is null then
      raise exception
        'Reserved stock reconciliation failed for product %, size %.',
        v_item.product_id,
        v_item.selected_size;
    end if;

    insert into public.inventory_movements (
      product_variant_id,
      movement_type,
      quantity_change,
      reference_type,
      reference_id,
      reason
    )
    values (
      v_variant_id,
      'order_deducted',
      -v_item.quantity,
      'order',
      p_order_id,
      'Verified payment deducted reserved stock.'
    );

    v_variant_id := null;
  end loop;

  update public.orders
  set payment_status = 'paid',
      status = 'confirmed',
      inventory_state = 'deducted',
      provider_reference = btrim(p_provider_reference),
      payment_confirmed_at = now(),
      version = version + 1,
      updated_at = now()
  where id = p_order_id;

  insert into public.order_status_history (
    order_id,
    from_status,
    to_status,
    from_payment_status,
    to_payment_status,
    reason
  )
  values (
    p_order_id,
    v_order.status,
    'confirmed',
    v_order.payment_status,
    'paid',
    'Verified payment confirmed the order.'
  );
end;
$$;

revoke all on function public.confirm_order_payment(uuid, text)
  from public, anon;
grant execute on function public.confirm_order_payment(uuid, text)
  to authenticated;

create or replace function public.normalize_pending_order_reference()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.payment_reference is null
    or new.payment_reference like 'DEMO-%' then
    new.payment_reference := 'PAY-' || new.order_number;
  end if;

  return new;
end;
$$;

drop trigger if exists normalize_pending_order_reference
  on public.orders;
create trigger normalize_pending_order_reference
before insert or update on public.orders
for each row execute function public.normalize_pending_order_reference();

create or replace function public.record_payment_event(
  p_order_id uuid,
  p_provider text,
  p_provider_event_id text,
  p_provider_payment_id text,
  p_provider_session_id text,
  p_event_type text,
  p_amount numeric,
  p_currency text,
  p_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_payment_id uuid;
  v_event_id uuid;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Payment events can only be recorded by the payment webhook.'
      using errcode = '42501';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order was not found.';
  end if;

  if p_currency <> v_order.currency then
    raise exception 'Payment currency does not match the order.';
  end if;

  if p_event_type = 'payment_succeeded' and p_amount <> v_order.total then
    raise exception 'Payment amount does not match the order.';
  end if;

  if p_event_type = 'payment_refunded' and p_amount > v_order.total then
    raise exception 'Refund amount exceeds the order total.';
  end if;

  select id
  into v_payment_id
  from public.payments
  where order_id = p_order_id
    and provider = p_provider
    and (
      (p_provider_payment_id is not null
        and provider_payment_id = p_provider_payment_id)
      or
      (p_provider_session_id is not null
        and provider_session_id = p_provider_session_id)
    )
  order by created_at desc
  limit 1;

  if v_payment_id is null then
    insert into public.payments (
      order_id,
      provider,
      provider_payment_id,
      provider_session_id,
      amount,
      currency,
      status,
      idempotency_key,
      metadata
    )
    values (
      p_order_id,
      p_provider,
      p_provider_payment_id,
      p_provider_session_id,
      v_order.total,
      p_currency,
      case p_event_type
        when 'payment_succeeded' then 'succeeded'
        when 'payment_failed' then 'failed'
        when 'payment_cancelled' then 'cancelled'
        when 'payment_refunded' then 'refunded'
        else 'processing'
      end,
      p_provider_event_id,
      coalesce(p_payload, '{}'::jsonb)
    )
    returning id into v_payment_id;
  else
    update public.payments
    set provider_payment_id = coalesce(
          p_provider_payment_id,
          provider_payment_id
        ),
        provider_session_id = coalesce(
          p_provider_session_id,
          provider_session_id
        ),
        status = case p_event_type
          when 'payment_succeeded' then 'succeeded'
          when 'payment_failed' then 'failed'
          when 'payment_cancelled' then 'cancelled'
          when 'payment_refunded' then 'refunded'
          else status
        end,
        metadata = coalesce(p_payload, '{}'::jsonb),
        updated_at = now()
    where id = v_payment_id;
  end if;

  insert into public.payment_events (
    payment_id,
    provider_event_id,
    event_type,
    payload
  )
  values (
    v_payment_id,
    p_provider_event_id,
    p_event_type,
    coalesce(p_payload, '{}'::jsonb)
  )
  on conflict (provider_event_id) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    return v_payment_id;
  end if;

  if p_event_type = 'payment_succeeded' then
    perform public.confirm_order_payment(
      p_order_id,
      coalesce(p_provider_payment_id, p_provider_session_id)
    );
  elsif p_event_type = 'payment_failed' then
    update public.orders
    set payment_status = 'failed',
        version = version + 1,
        updated_at = now()
    where id = p_order_id;
  elsif p_event_type = 'payment_refunded' then
    update public.orders
    set payment_status = 'refunded',
        version = version + 1,
        updated_at = now()
    where id = p_order_id;
  end if;

  return v_payment_id;
end;
$$;

revoke all on function public.record_payment_event(
  uuid,
  text,
  text,
  text,
  text,
  text,
  numeric,
  text,
  jsonb
) from public, anon, authenticated;

create or replace function public.record_cod_payment(
  p_order_id uuid,
  p_reference text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.'
      using errcode = '42501';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order was not found.';
  end if;

  if v_order.payment_method <> 'cod'
    or v_order.payment_status = 'paid' then
    raise exception 'Only unpaid COD orders can be marked paid.';
  end if;

  perform public.confirm_order_payment(
    p_order_id,
    coalesce(nullif(trim(p_reference), ''), 'COD-' || p_order_id::text)
  );

  insert into public.payments (
    order_id,
    provider,
    amount,
    currency,
    status,
    idempotency_key,
    metadata
  )
  values (
    p_order_id,
    'cod',
    v_order.total,
    v_order.currency,
    'succeeded',
    'cod:' || p_order_id::text,
    jsonb_build_object(
      'reference',
      nullif(trim(p_reference), '')
    )
  )
  on conflict (order_id, provider, idempotency_key) do nothing;

  insert into public.admin_audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    'record_cod_payment',
    'order',
    p_order_id::text,
    jsonb_build_object(
      'reference',
      nullif(trim(p_reference), '')
    )
  );
end;
$$;

revoke all on function public.record_cod_payment(uuid, text)
  from public, anon;
grant execute on function public.record_cod_payment(uuid, text)
  to authenticated;

create or replace function public.update_order_status(
  p_order_id uuid,
  p_status text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.'
      using errcode = '42501';
  end if;

  if p_status not in (
    'pending',
    'confirmed',
    'processing',
    'shipped',
    'delivered',
    'cancelled'
  ) then
    raise exception 'Invalid order status.';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order was not found.';
  end if;

  if p_status = v_order.status then
    return;
  end if;

  if not (
    (v_order.status = 'pending'
      and p_status in ('confirmed', 'cancelled'))
    or (v_order.status = 'confirmed'
      and p_status in ('processing', 'cancelled'))
    or (v_order.status = 'processing'
      and p_status in ('shipped', 'cancelled'))
    or (v_order.status = 'shipped'
      and p_status = 'delivered')
  ) then
    raise exception 'Invalid order status transition.';
  end if;

  if p_status in ('shipped', 'delivered')
    and v_order.payment_status <> 'paid'
    and v_order.payment_method <> 'cod' then
    raise exception 'Payment must be confirmed before shipping or delivery.';
  end if;

  if p_status = 'cancelled' then
    if v_order.inventory_state = 'deducted' then
      raise exception 'Deducted inventory cannot be cancelled through this workflow.';
    end if;

    if v_order.inventory_state = 'reserved' then
      update public.product_variants as variant
      set reserved_stock = variant.reserved_stock - item.quantity,
          updated_at = now()
      from public.order_items as item
      where item.order_id = p_order_id
        and variant.id = item.product_variant_id
        and variant.reserved_stock >= item.quantity;

      if exists (
        select 1
        from public.order_items as item
        join public.product_variants as variant
          on variant.id = item.product_variant_id
        where item.order_id = p_order_id
          and variant.reserved_stock < 0
      ) then
        raise exception 'Reserved inventory reconciliation failed.';
      end if;

      insert into public.inventory_movements (
        product_variant_id,
        movement_type,
        quantity_change,
        reference_type,
        reference_id,
        reason,
        created_by
      )
      select
        item.product_variant_id,
        'order_released',
        item.quantity,
        'order',
        p_order_id,
        coalesce(nullif(trim(p_reason), ''), 'Order cancelled.'),
        auth.uid()
      from public.order_items as item
      where item.order_id = p_order_id;
    end if;
  end if;

  update public.orders
  set status = p_status,
      inventory_state = case
        when p_status = 'cancelled'
          and v_order.inventory_state = 'reserved'
          then 'released'
        else inventory_state
      end,
      inventory_released_at = case
        when p_status = 'cancelled'
          and v_order.inventory_state = 'reserved'
          then now()
        else inventory_released_at
      end,
      cancelled_at = case
        when p_status = 'cancelled' then now()
        else cancelled_at
      end,
      cancelled_reason = case
        when p_status = 'cancelled' then nullif(trim(p_reason), '')
        else cancelled_reason
      end,
      version = version + 1,
      updated_at = now()
  where id = p_order_id;

  insert into public.order_status_history (
    order_id,
    from_status,
    to_status,
    from_payment_status,
    to_payment_status,
    reason,
    changed_by
  )
  values (
    p_order_id,
    v_order.status,
    p_status,
    v_order.payment_status,
    v_order.payment_status,
    nullif(trim(p_reason), ''),
    auth.uid()
  );

  insert into public.admin_audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    'update_order_status',
    'order',
    p_order_id::text,
    jsonb_build_object(
      'from',
      v_order.status,
      'to',
      p_status,
      'reason',
      p_reason
    )
  );
end;
$$;

revoke all on function public.update_order_status(uuid, text, text)
  from public, anon;
grant execute on function public.update_order_status(uuid, text, text)
  to authenticated;

create or replace function public.create_shipment(
  p_order_id uuid,
  p_carrier text,
  p_tracking_number text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_shipment_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.'
      using errcode = '42501';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order was not found.';
  end if;

  if v_order.status not in ('confirmed', 'processing') then
    raise exception 'Only confirmed or processing orders can be shipped.';
  end if;

  if v_order.payment_status <> 'paid'
    and v_order.payment_method <> 'cod' then
    raise exception 'Payment must be confirmed before shipment.';
  end if;

  if nullif(trim(p_carrier), '') is null
    or nullif(trim(p_tracking_number), '') is null then
    raise exception 'Carrier and tracking number are required.';
  end if;

  insert into public.shipments (
    order_id,
    carrier,
    tracking_number,
    status,
    shipped_at
  )
  values (
    p_order_id,
    trim(p_carrier),
    trim(p_tracking_number),
    'in_transit',
    now()
  )
  on conflict (order_id) do update set
    carrier = excluded.carrier,
    tracking_number = excluded.tracking_number,
    status = excluded.status,
    shipped_at = coalesce(public.shipments.shipped_at, now()),
    updated_at = now()
  returning id into v_shipment_id;

  perform public.update_order_status(
    p_order_id,
    'shipped',
    'Shipment recorded.'
  );

  return v_shipment_id;
end;
$$;

revoke all on function public.create_shipment(uuid, text, text)
  from public, anon;
grant execute on function public.create_shipment(uuid, text, text)
  to authenticated;

create or replace function public.create_return(
  p_order_id uuid,
  p_reason text,
  p_items jsonb,
  p_restock boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_return_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.'
      using errcode = '42501';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order was not found.';
  end if;

  if v_order.status <> 'delivered' then
    raise exception 'Only delivered orders can be returned.';
  end if;

  if nullif(trim(p_reason), '') is null
    or p_items is null
    or jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) = 0 then
    raise exception 'A reason and at least one return item are required.';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(
      order_item_id uuid,
      quantity integer
    )
    left join public.order_items as order_item
      on order_item.id = item.order_item_id
      and order_item.order_id = p_order_id
    where item.order_item_id is null
      or item.quantity is null
      or item.quantity < 1
      or order_item.id is null
      or item.quantity > order_item.quantity
  ) then
    raise exception 'A return item is invalid or exceeds the purchased quantity.';
  end if;

  insert into public.returns (
    order_id,
    reason,
    status,
    restock,
    requested_by,
    reviewed_by
  )
  values (
    p_order_id,
    trim(p_reason),
    'approved',
    p_restock,
    auth.uid(),
    auth.uid()
  )
  returning id into v_return_id;

  insert into public.return_items (return_id, order_item_id, quantity)
  select
    v_return_id,
    item.order_item_id,
    item.quantity
  from jsonb_to_recordset(p_items) as item(
    order_item_id uuid,
    quantity integer
  );

  if p_restock then
    update public.product_variants as variant
    set stock = variant.stock + item.quantity,
        updated_at = now()
    from public.return_items as return_item
    join public.order_items as item
      on item.id = return_item.order_item_id
    where return_item.return_id = v_return_id
      and variant.id = item.product_variant_id;

    insert into public.inventory_movements (
      product_variant_id,
      movement_type,
      quantity_change,
      reference_type,
      reference_id,
      reason,
      created_by
    )
    select
      order_item.product_variant_id,
      'customer_return',
      return_item.quantity,
      'return',
      v_return_id,
      trim(p_reason),
      auth.uid()
    from public.return_items as return_item
    join public.order_items as order_item
      on order_item.id = return_item.order_item_id
    where return_item.return_id = v_return_id;
  end if;

  update public.returns
  set status = 'completed',
      updated_at = now()
  where id = v_return_id;

  insert into public.admin_audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    'create_return',
    'return',
    v_return_id::text,
    jsonb_build_object(
      'order_id',
      p_order_id,
      'reason',
      p_reason,
      'restock',
      p_restock
    )
  );

  return v_return_id;
end;
$$;

revoke all on function public.create_return(uuid, text, jsonb, boolean)
  from public, anon;
grant execute on function public.create_return(uuid, text, jsonb, boolean)
  to authenticated;

create or replace function public.adjust_inventory(
  p_product_variant_id uuid,
  p_new_stock integer,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_variant public.product_variants%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.'
      using errcode = '42501';
  end if;

  if p_new_stock is null or p_new_stock < 0 then
    raise exception 'Stock must be zero or greater.';
  end if;

  if nullif(trim(p_reason), '') is null then
    raise exception 'A stock adjustment reason is required.';
  end if;

  select *
  into v_variant
  from public.product_variants
  where id = p_product_variant_id
  for update;

  if not found then
    raise exception 'Product variant was not found.';
  end if;

  if p_new_stock < v_variant.reserved_stock then
    raise exception 'Stock cannot be below reserved stock.';
  end if;

  if v_variant.stock = p_new_stock then
    return;
  end if;

  update public.product_variants
  set stock = p_new_stock,
      updated_at = now()
  where id = p_product_variant_id;

  insert into public.inventory_movements (
    product_variant_id,
    movement_type,
    quantity_change,
    reference_type,
    reference_id,
    reason,
    created_by
  )
  values (
    p_product_variant_id,
    'stock_adjustment',
    p_new_stock - v_variant.stock,
    'stock_adjustment',
    p_product_variant_id,
    trim(p_reason),
    auth.uid()
  );

  insert into public.admin_audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    'adjust_inventory',
    'product_variant',
    p_product_variant_id::text,
    jsonb_build_object(
      'from',
      v_variant.stock,
      'to',
      p_new_stock,
      'reason',
      trim(p_reason)
    )
  );
end;
$$;

revoke all on function public.adjust_inventory(uuid, integer, text)
  from public, anon;
grant execute on function public.adjust_inventory(uuid, integer, text)
  to authenticated;

create or replace function public.record_supplier_receipt_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_variant_id uuid;
begin
  select line.product_variant_id
  into v_variant_id
  from public.supplier_purchase_order_lines as line
  where line.id = new.purchase_order_line_id;

  insert into public.inventory_movements (
    product_variant_id,
    movement_type,
    quantity_change,
    reference_type,
    reference_id,
    reason,
    created_by
  )
  values (
    v_variant_id,
    'purchase_received',
    new.quantity_received,
    'supplier_receipt',
    new.receipt_id,
    'Supplier goods receipt.',
    auth.uid()
  );

  return new;
end;
$$;

drop trigger if exists supplier_receipt_lines_inventory_movement
  on public.supplier_receipt_lines;
create trigger supplier_receipt_lines_inventory_movement
after insert on public.supplier_receipt_lines
for each row execute function public.record_supplier_receipt_movement();

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to anon, authenticated;

create or replace function public.update_user_role(
  p_user_id uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_role text;
begin
  if not public.is_platform_admin() then
    raise exception 'Platform administrator access is required.'
      using errcode = '42501';
  end if;

  if p_user_id = auth.uid() then
    raise exception 'You cannot change your own role.';
  end if;

  if p_role not in ('customer', 'manager', 'admin') then
    raise exception 'Invalid profile role.';
  end if;

  select role
  into v_previous_role
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'User profile was not found.';
  end if;

  update public.profiles
  set role = p_role,
      updated_at = now()
  where id = p_user_id;

  insert into public.admin_audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    'update_user_role',
    'profile',
    p_user_id::text,
    jsonb_build_object(
      'from',
      v_previous_role,
      'to',
      p_role
    )
  );
end;
$$;

revoke all on function public.update_user_role(uuid, text)
  from public, anon;
grant execute on function public.update_user_role(uuid, text)
  to authenticated;

create or replace view public.admin_v_operational_summary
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
  coalesce(
    sum(total) filter (where payment_status = 'paid'),
    0
  )::numeric(14, 2) as paid_revenue,
  coalesce(
    sum(total) filter (where payment_status = 'pending'),
    0
  )::numeric(14, 2) as pending_revenue,
  coalesce(
    sum(total) filter (where status = 'cancelled'),
    0
  )::numeric(14, 2) as cancelled_value,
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
from public.orders;

create or replace view public.admin_v_sales_daily
with (security_invoker = true)
as
select
  created_at::date as sale_date,
  count(*)::bigint as order_count,
  count(*) filter (where payment_status = 'paid')::bigint
    as paid_order_count,
  coalesce(
    sum(total) filter (where payment_status = 'paid'),
    0
  )::numeric(14, 2) as paid_revenue
from public.orders
group by created_at::date;

create or replace view public.admin_v_inventory_health
with (security_invoker = true)
as
select
  product.id as product_id,
  product.name as product_name,
  variant.id as product_variant_id,
  variant.size as product_variant,
  variant.stock - variant.reserved_stock as quantity_on_hand,
  case
    when variant.stock - variant.reserved_stock = 0 then 'stockout'
    when variant.stock - variant.reserved_stock <= 5 then 'reorder'
    when variant.stock - variant.reserved_stock >= 50 then 'excess'
    else 'healthy'
  end as inventory_health
from public.product_variants as variant
join public.products as product on product.id = variant.product_id
where product.is_active;

create or replace view public.admin_v_payment_summary
with (security_invoker = true)
as
select
  payment_status,
  count(*)::bigint as order_count,
  coalesce(sum(total), 0)::numeric(14, 2) as order_value
from public.orders
group by payment_status;

create or replace view public.admin_v_fulfillment_summary
with (security_invoker = true)
as
select
  status,
  count(*)::bigint as order_count,
  coalesce(sum(total), 0)::numeric(14, 2) as order_value
from public.orders
group by status;

create or replace view public.admin_v_supplier_summary
with (security_invoker = true)
as
select
  count(*) filter (
    where verification_status = 'active'
  )::bigint as active_suppliers,
  count(*) filter (
    where verification_status = 'pending_verification'
  )::bigint as pending_suppliers,
  count(*) filter (
    where verification_status = 'inactive'
  )::bigint as inactive_suppliers
from public.supplier_registry;

alter table public.inventory_movements enable row level security;
alter table public.order_status_history enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.shipments enable row level security;
alter table public.returns enable row level security;
alter table public.return_items enable row level security;
alter table public.admin_audit_log enable row level security;

grant select on
  public.admin_v_operational_summary,
  public.admin_v_sales_daily,
  public.admin_v_inventory_health,
  public.admin_v_payment_summary,
  public.admin_v_fulfillment_summary,
  public.admin_v_supplier_summary
to authenticated;

grant select on
  public.inventory_movements,
  public.order_status_history,
  public.payments,
  public.payment_events,
  public.shipments,
  public.returns,
  public.return_items,
  public.admin_audit_log
to authenticated;

drop policy if exists "Managers read operational inventory movements"
  on public.inventory_movements;
create policy "Managers read operational inventory movements"
  on public.inventory_movements for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "Managers read order status history"
  on public.order_status_history;
create policy "Managers read order status history"
  on public.order_status_history for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "Managers read payments"
  on public.payments;
create policy "Managers read payments"
  on public.payments for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "Managers read payment events"
  on public.payment_events;
create policy "Managers read payment events"
  on public.payment_events for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "Managers read shipments"
  on public.shipments;
create policy "Managers read shipments"
  on public.shipments for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "Managers read returns"
  on public.returns;
create policy "Managers read returns"
  on public.returns for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "Managers read return items"
  on public.return_items;
create policy "Managers read return items"
  on public.return_items for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "Managers read audit log"
  on public.admin_audit_log;
create policy "Managers read audit log"
  on public.admin_audit_log for select to authenticated
  using ((select public.is_admin()));

revoke insert, update, delete on
  public.products,
  public.product_variants,
  public.orders,
  public.order_items
from authenticated;

grant select on public.products, public.product_variants
to authenticated;
grant select on public.orders, public.order_items
to authenticated;

commit;

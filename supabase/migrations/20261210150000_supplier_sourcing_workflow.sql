begin;

create sequence public.supplier_purchase_order_number_seq;

create sequence public.supplier_receipt_number_seq;

create table public.supplier_registry (
  id uuid primary key default gen_random_uuid(),
  supplier_code text not null unique,
  legal_name text not null,
  country text not null,
  contact_name text,
  contact_email text,
  contact_phone text,
  website_url text,
  lead_time_days integer not null check (lead_time_days > 0),
  verification_status text not null default 'pending_verification'
    check (verification_status in (
      'pending_verification',
      'active',
      'inactive'
    )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_supplier_sources (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null
    references public.supplier_registry(id) on delete restrict,
  product_id bigint not null
    references public.products(id) on delete cascade,
  supplier_sku text,
  sourcing_method text not null check (sourcing_method in (
    'wholesale',
    'custom_manufacturing',
    'print_on_demand'
  )),
  quoted_unit_cost_php numeric(12, 2)
    check (quoted_unit_cost_php is null or quoted_unit_cost_php >= 0),
  minimum_order_quantity integer
    check (minimum_order_quantity is null or minimum_order_quantity > 0),
  lead_time_days integer
    check (lead_time_days is null or lead_time_days > 0),
  source_status text not null default 'pending_verification'
    check (source_status in ('pending_verification', 'approved', 'inactive')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (supplier_id, product_id, sourcing_method)
);

create table public.supplier_purchase_orders (
  id uuid primary key default gen_random_uuid(),
  purchase_order_number text not null unique default (
    'PO-' || to_char(current_date, 'YYYYMMDD') || '-' ||
    lpad(nextval('public.supplier_purchase_order_number_seq')::text, 6, '0')
  ),
  supplier_id uuid not null
    references public.supplier_registry(id) on delete restrict,
  status text not null default 'draft'
    check (status in (
      'draft',
      'ordered',
      'partially_received',
      'received',
      'cancelled'
    )),
  ordered_at timestamptz not null default now(),
  expected_on date,
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.supplier_purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null
    references public.supplier_purchase_orders(id) on delete cascade,
  source_id uuid not null
    references public.product_supplier_sources(id) on delete restrict,
  product_variant_id uuid not null
    references public.product_variants(id) on delete restrict,
  quantity_ordered integer not null check (quantity_ordered > 0),
  quantity_received integer not null default 0
    check (quantity_received >= 0 and quantity_received <= quantity_ordered),
  unit_cost_php numeric(12, 2) not null check (unit_cost_php >= 0),
  created_at timestamptz not null default now(),
  unique (purchase_order_id, product_variant_id)
);

create table public.supplier_receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique default (
    'GRN-' || to_char(current_date, 'YYYYMMDD') || '-' ||
    lpad(nextval('public.supplier_receipt_number_seq')::text, 6, '0')
  ),
  purchase_order_id uuid not null
    references public.supplier_purchase_orders(id) on delete restrict,
  delivery_reference text,
  received_at timestamptz not null default now(),
  received_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.supplier_receipt_lines (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null
    references public.supplier_receipts(id) on delete restrict,
  purchase_order_line_id uuid not null
    references public.supplier_purchase_order_lines(id) on delete restrict,
  quantity_received integer not null check (quantity_received > 0),
  created_at timestamptz not null default now()
);

create index supplier_sources_product_idx
  on public.product_supplier_sources(product_id, source_status);
create index supplier_purchase_orders_supplier_idx
  on public.supplier_purchase_orders(supplier_id, ordered_at desc);
create index supplier_purchase_order_lines_order_idx
  on public.supplier_purchase_order_lines(purchase_order_id);
create index supplier_receipts_order_idx
  on public.supplier_receipts(purchase_order_id, received_at desc);

create or replace function public.validate_product_supplier_source()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  supplier_status text;
begin
  if new.source_status = 'approved' then
    select supplier.verification_status
      into supplier_status
      from public.supplier_registry as supplier
      where supplier.id = new.supplier_id;

    if supplier_status is distinct from 'active' then
      raise exception 'Activate the verified supplier before approving this source.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger product_supplier_sources_validate
before insert or update on public.product_supplier_sources
for each row execute function public.validate_product_supplier_source();

create or replace function public.validate_supplier_purchase_order_line()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  order_supplier_id uuid;
  order_status text;
  source_supplier_id uuid;
  source_product_id bigint;
  source_method text;
  variant_product_id bigint;
begin
  select purchase_order.supplier_id, purchase_order.status
    into order_supplier_id, order_status
    from public.supplier_purchase_orders as purchase_order
    where purchase_order.id = new.purchase_order_id;

  select source.supplier_id, source.product_id, source.sourcing_method
    into source_supplier_id, source_product_id, source_method
    from public.product_supplier_sources as source
    where source.id = new.source_id
      and source.source_status = 'approved';

  select variant.product_id
    into variant_product_id
    from public.product_variants as variant
    where variant.id = new.product_variant_id;

  if order_supplier_id is null or order_status <> 'draft' then
    raise exception 'Purchase-order lines can only be added to a draft order.';
  end if;

  if source_supplier_id is distinct from order_supplier_id then
    raise exception 'The approved product source must belong to the purchase-order supplier.';
  end if;

  if source_method = 'print_on_demand' then
    raise exception 'Print-on-demand sourcing cannot be received into stocked inventory.';
  end if;

  if source_product_id is distinct from variant_product_id then
    raise exception 'The selected variant does not belong to the sourced product.';
  end if;

  if new.quantity_received <> 0 then
    raise exception 'Received quantities must be recorded through a goods receipt.';
  end if;

  return new;
end;
$$;

create trigger supplier_purchase_order_lines_validate
before insert on public.supplier_purchase_order_lines
for each row execute function public.validate_supplier_purchase_order_line();

create or replace function public.create_supplier_purchase_order(
  p_source_id uuid,
  p_product_variant_id uuid,
  p_quantity integer,
  p_unit_cost_php numeric,
  p_expected_on date default null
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

  select verification_status
    into supplier_status
    from public.supplier_registry
    where id = source_row.supplier_id;

  if supplier_status is distinct from 'active' then
    raise exception 'Only verified active suppliers can receive purchase orders.';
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
    created_by
  )
  values (
    source_row.supplier_id,
    'draft',
    p_expected_on,
    auth.uid()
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

create or replace function public.receive_supplier_purchase_order_line(
  p_purchase_order_line_id uuid,
  p_quantity integer,
  p_delivery_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  order_line public.supplier_purchase_order_lines%rowtype;
  order_row public.supplier_purchase_orders%rowtype;
  receipt_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Administrator access is required.'
      using errcode = '42501';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Received quantity must be greater than zero.';
  end if;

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

  if order_row.status not in ('ordered', 'partially_received') then
    raise exception 'Only open purchase orders can receive stock.';
  end if;

  if order_line.quantity_received + p_quantity > order_line.quantity_ordered then
    raise exception 'Received quantity exceeds the outstanding order quantity.';
  end if;

  insert into public.supplier_receipts (
    purchase_order_id,
    delivery_reference,
    received_by
  )
  values (
    order_row.id,
    nullif(trim(p_delivery_reference), ''),
    auth.uid()
  )
  returning id into receipt_id;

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

  update public.product_variants
    set stock = stock + p_quantity,
        updated_at = now()
    where id = order_line.product_variant_id;

  if not found then
    raise exception 'Product variant was not found; receipt was rolled back.';
  end if;

  update public.supplier_purchase_order_lines
    set quantity_received = quantity_received + p_quantity
    where id = order_line.id;

  update public.supplier_purchase_orders
    set status = case
        when not exists (
          select 1
            from public.supplier_purchase_order_lines as line
            where line.purchase_order_id = order_row.id
              and line.quantity_received < line.quantity_ordered
        ) then 'received'
        when exists (
          select 1
            from public.supplier_purchase_order_lines as line
            where line.purchase_order_id = order_row.id
              and line.quantity_received > 0
        ) then 'partially_received'
        else 'ordered'
      end,
      updated_at = now()
    where id = order_row.id;

  return receipt_id;
end;
$$;

alter table public.supplier_registry enable row level security;
alter table public.product_supplier_sources enable row level security;
alter table public.supplier_purchase_orders enable row level security;
alter table public.supplier_purchase_order_lines enable row level security;
alter table public.supplier_receipts enable row level security;
alter table public.supplier_receipt_lines enable row level security;

create policy "Admins manage operational suppliers"
  on public.supplier_registry for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins manage product supplier sources"
  on public.product_supplier_sources for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "Admins read supplier purchase orders"
  on public.supplier_purchase_orders for select to authenticated
  using ((select public.is_admin()));

create policy "Admins read supplier purchase order lines"
  on public.supplier_purchase_order_lines for select to authenticated
  using ((select public.is_admin()));

create policy "Admins read supplier receipts"
  on public.supplier_receipts for select to authenticated
  using ((select public.is_admin()));

create policy "Admins read supplier receipt lines"
  on public.supplier_receipt_lines for select to authenticated
  using ((select public.is_admin()));

grant select, insert, update, delete
  on public.supplier_registry, public.product_supplier_sources
  to authenticated;
grant select
  on public.supplier_purchase_orders,
     public.supplier_purchase_order_lines,
     public.supplier_receipts,
     public.supplier_receipt_lines
  to authenticated;

revoke all on function public.create_supplier_purchase_order(
  uuid, uuid, integer, numeric, date
) from public;
revoke all on function public.receive_supplier_purchase_order_line(
  uuid, integer, text
) from public;
grant execute on function public.create_supplier_purchase_order(
  uuid, uuid, integer, numeric, date
) to authenticated;
grant execute on function public.receive_supplier_purchase_order_line(
  uuid, integer, text
) to authenticated;

comment on table public.supplier_registry is
  'Operational supplier records entered and verified by staff; separate from simulated analytics suppliers.';
comment on table public.product_supplier_sources is
  'Supplier-specific sourcing options for catalog products; new records require verification before purchase.';
comment on table public.supplier_receipts is
  'Goods-received records created atomically with inventory increments.';

commit;

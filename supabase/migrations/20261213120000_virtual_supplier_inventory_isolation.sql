begin;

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
        and role in ('admin', 'manager')
    );
$$;

revoke all on function public.is_simulation_admin() from public, anon;
grant execute on function public.is_simulation_admin() to authenticated;

create table if not exists public.virtual_inventory_balances (
  product_variant_id uuid primary key
    references public.product_variants(id) on delete restrict,
  virtual_stock integer not null default 0
    check (virtual_stock >= 0),
  virtual_reserved_stock integer not null default 0
    check (
      virtual_reserved_stock >= 0
      and virtual_reserved_stock <= virtual_stock
    ),
  updated_at timestamptz not null default now()
);

alter table public.virtual_inventory_balances enable row level security;

drop policy if exists "Simulation admins read virtual inventory"
  on public.virtual_inventory_balances;
create policy "Simulation admins read virtual inventory"
  on public.virtual_inventory_balances
  for select
  to authenticated
  using (public.is_simulation_admin());

revoke all on public.virtual_inventory_balances from public, anon;
revoke insert, update, delete
  on public.virtual_inventory_balances
  from authenticated;
grant select on public.virtual_inventory_balances to authenticated;
grant select, insert, update, delete
  on public.virtual_inventory_balances
  to service_role;

lock table public.product_variants, public.inventory_lots
  in share row exclusive mode;

do $$
declare
  v_unpartitioned boolean;
  v_already_partitioned boolean;
begin
  if exists (
    select 1
    from public.inventory_lots
    where is_active
      and origin_type not like 'real\_%' escape '\'
      and origin_type not like 'synthetic\_%' escape '\'
  ) then
    raise exception
      'Virtual inventory split refused: active lots have unknown provenance.';
  end if;

  with lot_totals as (
    select
      product_variant_id,
      coalesce(
        sum(quantity_remaining) filter (
          where origin_type like 'real\_%' escape '\'
        ),
        0
      )::integer as real_stock,
      coalesce(
        sum(reserved_remaining) filter (
          where origin_type like 'real\_%' escape '\'
        ),
        0
      )::integer as real_reserved,
      coalesce(
        sum(quantity_remaining) filter (
          where origin_type like 'synthetic\_%' escape '\'
        ),
        0
      )::integer as virtual_stock,
      coalesce(
        sum(reserved_remaining) filter (
          where origin_type like 'synthetic\_%' escape '\'
        ),
        0
      )::integer as virtual_reserved
    from public.inventory_lots
    where is_active
    group by product_variant_id
  )
  select not exists (
    select 1
    from public.product_variants as variant
    left join lot_totals as lots
      on lots.product_variant_id = variant.id
    where variant.stock <>
        coalesce(lots.real_stock, 0) + coalesce(lots.virtual_stock, 0)
      or variant.reserved_stock <>
        coalesce(lots.real_reserved, 0) + coalesce(lots.virtual_reserved, 0)
  )
  into v_unpartitioned;

  with lot_totals as (
    select
      product_variant_id,
      coalesce(
        sum(quantity_remaining) filter (
          where origin_type like 'real\_%' escape '\'
        ),
        0
      )::integer as real_stock,
      coalesce(
        sum(reserved_remaining) filter (
          where origin_type like 'real\_%' escape '\'
        ),
        0
      )::integer as real_reserved,
      coalesce(
        sum(quantity_remaining) filter (
          where origin_type like 'synthetic\_%' escape '\'
        ),
        0
      )::integer as virtual_stock,
      coalesce(
        sum(reserved_remaining) filter (
          where origin_type like 'synthetic\_%' escape '\'
        ),
        0
      )::integer as virtual_reserved
    from public.inventory_lots
    where is_active
    group by product_variant_id
  )
  select not exists (
    select 1
    from public.product_variants as variant
    left join lot_totals as lots
      on lots.product_variant_id = variant.id
    left join public.virtual_inventory_balances as balance
      on balance.product_variant_id = variant.id
    where variant.stock <> coalesce(lots.real_stock, 0)
      or variant.reserved_stock <> coalesce(lots.real_reserved, 0)
      or coalesce(balance.virtual_stock, 0) <>
        coalesce(lots.virtual_stock, 0)
      or coalesce(balance.virtual_reserved_stock, 0) <>
        coalesce(lots.virtual_reserved, 0)
  )
  into v_already_partitioned;

  if v_unpartitioned then
    with lot_totals as (
      select
        product_variant_id,
        coalesce(
          sum(quantity_remaining) filter (
            where origin_type like 'real\_%' escape '\'
          ),
          0
        )::integer as real_stock,
        coalesce(
          sum(reserved_remaining) filter (
            where origin_type like 'real\_%' escape '\'
          ),
          0
        )::integer as real_reserved,
        coalesce(
          sum(quantity_remaining) filter (
            where origin_type like 'synthetic\_%' escape '\'
          ),
          0
        )::integer as virtual_stock,
        coalesce(
          sum(reserved_remaining) filter (
            where origin_type like 'synthetic\_%' escape '\'
          ),
          0
        )::integer as virtual_reserved
      from public.inventory_lots
      where is_active
      group by product_variant_id
    )
    insert into public.virtual_inventory_balances (
      product_variant_id,
      virtual_stock,
      virtual_reserved_stock
    )
    select
      variant.id,
      coalesce(lots.virtual_stock, 0),
      coalesce(lots.virtual_reserved, 0)
    from public.product_variants as variant
    left join lot_totals as lots
      on lots.product_variant_id = variant.id
    on conflict (product_variant_id) do update
    set virtual_stock = excluded.virtual_stock,
        virtual_reserved_stock = excluded.virtual_reserved_stock,
        updated_at = now();

    with lot_totals as (
      select
        product_variant_id,
        coalesce(
          sum(quantity_remaining) filter (
            where origin_type like 'real\_%' escape '\'
          ),
          0
        )::integer as real_stock,
        coalesce(
          sum(reserved_remaining) filter (
            where origin_type like 'real\_%' escape '\'
          ),
          0
        )::integer as real_reserved
      from public.inventory_lots
      where is_active
      group by product_variant_id
    )
    update public.product_variants as variant
    set stock = coalesce(lots.real_stock, 0),
        reserved_stock = coalesce(lots.real_reserved, 0)
    from lot_totals as lots
    where lots.product_variant_id = variant.id;

    update public.product_variants as variant
    set stock = 0,
        reserved_stock = 0
    where not exists (
      select 1
      from public.inventory_lots as lot
      where lot.product_variant_id = variant.id
        and lot.is_active
        and lot.origin_type like 'real\_%' escape '\'
    );
  elsif not v_already_partitioned then
    raise exception
      'Virtual inventory split refused: variant balances do not reconcile to active inventory lots.';
  end if;
end;
$$;

create or replace function public.apply_virtual_inventory_delta(
  p_product_variant_id uuid,
  p_stock_delta integer,
  p_reserved_delta integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.virtual_inventory_balances (product_variant_id)
  values (p_product_variant_id)
  on conflict (product_variant_id) do nothing;

  update public.virtual_inventory_balances
  set virtual_stock = virtual_stock + p_stock_delta,
      virtual_reserved_stock =
        virtual_reserved_stock + p_reserved_delta,
      updated_at = now()
  where product_variant_id = p_product_variant_id
    and virtual_stock + p_stock_delta >= 0
    and virtual_reserved_stock + p_reserved_delta >= 0
    and virtual_reserved_stock + p_reserved_delta
      <= virtual_stock + p_stock_delta;

  if not found then
    raise exception
      'Virtual inventory adjustment would violate stock or reservation balances.';
  end if;
end;
$$;

revoke all on function public.apply_virtual_inventory_delta(uuid, integer, integer)
  from public, anon, authenticated;

create or replace function public.reserve_order_item_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_variant_id uuid;
begin
  select *
  into v_order
  from public.orders
  where id = new.order_id
  for update;

  if not found then
    raise exception 'Order does not exist.';
  end if;

  if v_order.inventory_state <> 'reserved' then
    raise exception
      'New order items can only be added while inventory is reserved.';
  end if;

  if new.product_id is null or new.quantity is null or new.quantity < 1 then
    raise exception 'A valid product and positive quantity are required.';
  end if;

  select id
  into v_variant_id
  from public.product_variants
  where product_id = new.product_id
    and size = new.selected_size
  for update;

  if not found then
    raise exception 'The requested product variant was not found.';
  end if;

  if v_order.is_synthetic then
    insert into public.virtual_inventory_balances (product_variant_id)
    values (v_variant_id)
    on conflict (product_variant_id) do nothing;

    update public.virtual_inventory_balances
    set virtual_reserved_stock = virtual_reserved_stock + new.quantity,
        updated_at = now()
    where product_variant_id = v_variant_id
      and virtual_stock - virtual_reserved_stock >= new.quantity;
  else
    update public.product_variants
    set reserved_stock = reserved_stock + new.quantity,
        updated_at = now()
    where id = v_variant_id
      and stock - reserved_stock >= new.quantity;
  end if;

  if not found then
    raise exception 'Insufficient available stock for product %, size %.',
      new.product_id,
      new.selected_size;
  end if;

  new.product_variant_id := v_variant_id;
  return new;
end;
$$;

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
    raise exception
      'Order is already confirmed with a different provider reference.';
  end if;

  if v_order.payment_status <> 'pending'
    or v_order.inventory_state <> 'reserved'
    or v_order.status <> 'pending' then
    raise exception
      'Only pending orders with reserved stock can be confirmed.';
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
    select id
    into v_variant_id
    from public.product_variants
    where product_id = v_item.product_id
      and size = v_item.selected_size
    for update;

    if v_order.is_synthetic then
      update public.virtual_inventory_balances
      set virtual_stock = virtual_stock - v_item.quantity,
          virtual_reserved_stock =
            virtual_reserved_stock - v_item.quantity,
          updated_at = now()
      where product_variant_id = v_variant_id
        and virtual_stock >= v_item.quantity
        and virtual_reserved_stock >= v_item.quantity;
    else
      update public.product_variants
      set stock = stock - v_item.quantity,
          reserved_stock = reserved_stock - v_item.quantity,
          updated_at = now()
      where id = v_variant_id
        and stock >= v_item.quantity
        and reserved_stock >= v_item.quantity;
    end if;

    if not found then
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

grant execute on function public.update_order_status(uuid, text, text)
  to service_role;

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
      or v_po_line.simulation_batch_id
        is distinct from v_receipt.simulation_batch_id
      or v_order.simulation_batch_id
        is distinct from v_receipt.simulation_batch_id then
      raise exception
        'Virtual receipt ownership does not match its purchase order.';
    end if;
    perform public.require_running_simulation_batch(
      v_receipt.simulation_batch_id
    );
    perform public.apply_virtual_inventory_delta(
      v_po_line.product_variant_id,
      new.quantity_received,
      0
    );
  elsif v_order.is_synthetic then
    raise exception
      'A real receipt cannot be attached to a virtual purchase order.';
  else
    update public.product_variants
    set stock = stock + new.quantity_received,
        updated_at = now()
    where id = v_po_line.product_variant_id;

    if not found then
      raise exception 'Product variant was not found.';
    end if;
  end if;

  if v_po_line.quantity_received + new.quantity_received
    > v_po_line.quantity_ordered then
    raise exception
      'Received quantity exceeds the outstanding order quantity.';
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
  v_item record;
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
    raise exception
      'A reason and at least one return item are required.';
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
    raise exception
      'A return item is invalid or exceeds the purchased quantity.';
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
    for v_item in
      select
        order_item.product_variant_id,
        return_item.quantity
      from public.return_items as return_item
      join public.order_items as order_item
        on order_item.id = return_item.order_item_id
      where return_item.return_id = v_return_id
    loop
      if v_order.is_synthetic then
        perform public.apply_virtual_inventory_delta(
          v_item.product_variant_id,
          v_item.quantity,
          0
        );
      else
        update public.product_variants
        set stock = stock + v_item.quantity,
            updated_at = now()
        where id = v_item.product_variant_id;
        if not found then
          raise exception 'Product variant was not found.';
        end if;
      end if;
    end loop;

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
  if not public.is_admin()
    and coalesce(auth.jwt() ->> 'role', '') is distinct from 'service_role' then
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
    raise exception
      'Payment must be confirmed before shipping or delivery.';
  end if;

  if p_status = 'cancelled' then
    if v_order.inventory_state = 'deducted' then
      raise exception
        'Deducted inventory cannot be cancelled through this workflow.';
    end if;

    if v_order.inventory_state = 'reserved' then
      if v_order.is_synthetic then
        if exists (
          select 1
          from (
            select product_variant_id, sum(quantity)::integer as quantity
            from public.order_items
            where order_id = p_order_id
            group by product_variant_id
          ) as item
          left join public.virtual_inventory_balances as balance
            on balance.product_variant_id = item.product_variant_id
          where
            (
              balance.product_variant_id is null
              or balance.virtual_reserved_stock < item.quantity
            )
        ) then
          raise exception 'Reserved virtual inventory reconciliation failed.';
        end if;

        update public.virtual_inventory_balances as balance
        set virtual_reserved_stock =
              balance.virtual_reserved_stock - item.quantity,
            updated_at = now()
        from (
          select product_variant_id, sum(quantity)::integer as quantity
          from public.order_items
          where order_id = p_order_id
          group by product_variant_id
        ) as item
        where balance.product_variant_id = item.product_variant_id;
      else
        if exists (
          select 1
          from (
            select product_variant_id, sum(quantity)::integer as quantity
            from public.order_items
            where order_id = p_order_id
            group by product_variant_id
          ) as item
          join public.product_variants as variant
            on variant.id = item.product_variant_id
          where variant.reserved_stock < item.quantity
        ) then
          raise exception 'Reserved inventory reconciliation failed.';
        end if;

        update public.product_variants as variant
        set reserved_stock = variant.reserved_stock - item.quantity,
            updated_at = now()
        from (
          select product_variant_id, sum(quantity)::integer as quantity
          from public.order_items
          where order_id = p_order_id
          group by product_variant_id
        ) as item
        where variant.id = item.product_variant_id;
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
  to authenticated, service_role;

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
          and (
            (
              new.is_synthetic
              and origin_type like 'synthetic\_%' escape '\'
              and origin_batch_id = new.simulation_batch_id
            )
            or (
              not new.is_synthetic
              and origin_type like 'real\_%' escape '\'
            )
          )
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

      if v_remaining <> 0 then
        raise exception
          'Stock adjustment exceeds inventory with matching provenance.';
      end if;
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
          (
            new.is_synthetic
            and origin_type like 'synthetic\_%' escape '\'
            and origin_batch_id = new.simulation_batch_id
          )
          or (
            not new.is_synthetic
            and origin_type like 'real\_%' escape '\'
          )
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
        v_lot.origin_batch_id,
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
        and (
          (
            new.is_synthetic
            and lot.origin_batch_id = new.simulation_batch_id
          )
          or (
            not new.is_synthetic
            and lot.origin_type like 'real\_%' escape '\'
          )
        )
      order by lot.created_at, lot.id
      for update of lot
    loop
      v_quantity := least(v_remaining, v_lot.reserved_remaining);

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

  if exists (
    select 1
    from public.product_variants as variant
    left join public.virtual_inventory_balances as balance
      on balance.product_variant_id = variant.id
    left join lateral (
      select
        coalesce(sum(lot.quantity_remaining), 0)::integer as virtual_stock,
        coalesce(sum(lot.reserved_remaining), 0)::integer
          as virtual_reserved_stock
      from public.inventory_lots as lot
      where lot.product_variant_id = variant.id
        and lot.is_active
        and lot.origin_type like 'synthetic\_%' escape '\'
    ) as lots on true
    where coalesce(balance.virtual_stock, 0) <> lots.virtual_stock
      or coalesce(balance.virtual_reserved_stock, 0)
        <> lots.virtual_reserved_stock
  ) then
    raise exception
      'Unsafe rollback: virtual balances do not reconcile to active virtual lots.';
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
    'physical_reserved_stock',
      (select coalesce(sum(reserved_stock), 0)
       from public.product_variants),
    'virtual_stock',
      (select coalesce(sum(virtual_stock), 0)
       from public.virtual_inventory_balances),
    'virtual_reserved_stock',
      (select coalesce(sum(virtual_reserved_stock), 0)
       from public.virtual_inventory_balances),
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
      coalesce(balance.virtual_stock, 0) as virtual_stock,
      coalesce(balance.virtual_reserved_stock, 0)
        as virtual_reserved_stock
    from public.product_variants as variant
    left join public.virtual_inventory_balances as balance
      on balance.product_variant_id = variant.id
    for update of variant
  loop
    select coalesce(sum(lot.quantity_remaining), 0)::integer
    into v_remaining
    from public.inventory_lots as lot
    where lot.product_variant_id = v_variant.id
      and lot.origin_batch_id = p_batch_id
      and lot.is_active;

    select coalesce(sum(lot.reserved_remaining), 0)::integer
    into v_reserved
    from public.inventory_lots as lot
    where lot.product_variant_id = v_variant.id
      and lot.origin_batch_id = p_batch_id
      and lot.is_active;

    if v_variant.virtual_stock - v_remaining < 0
      or v_variant.virtual_reserved_stock - v_reserved < 0
      or v_variant.virtual_stock - v_remaining
        < v_variant.virtual_reserved_stock - v_reserved then
      v_report := jsonb_build_object(
        'status', 'refused',
        'reason', 'Rollback would invalidate virtual variant stock.',
        'product_variant_id', v_variant.id,
        'remaining_virtual_units', v_remaining,
        'remaining_virtual_reserved_units', v_reserved
      );

      update public.simulation_rollback_runs
      set status = 'refused',
          completed_at = now(),
          report = v_report
      where id = v_run_id;

      raise exception 'Unsafe rollback for virtual variant %.',
        v_variant.id;
    end if;

    if v_remaining > 0 or v_reserved > 0 then
      perform public.apply_virtual_inventory_delta(
        v_variant.id,
        -v_remaining,
        -v_reserved
      );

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
        'Rollback reversal for virtual supplier batch.',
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
    'virtual_inventory_archived', true,
    'virtual_records_archived', true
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
  end as inventory_health,
  coalesce(
    balance.virtual_stock - balance.virtual_reserved_stock,
    0
  ) as virtual_quantity_on_hand
from public.product_variants as variant
join public.products as product on product.id = variant.product_id
left join public.virtual_inventory_balances as balance
  on balance.product_variant_id = variant.id
where product.is_active;

commit;

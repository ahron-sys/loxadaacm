begin;

create or replace function public.guard_unpaid_order_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('confirmed', 'processing', 'shipped', 'delivered')
    and not (
      coalesce(new.payment_status, '') = 'paid'
      or (
        coalesce(new.payment_method, '') = 'cod'
        and coalesce(new.payment_status, '') = 'pending'
      )
    ) then
    raise exception
      'Payment must be confirmed before this order can be confirmed or fulfilled.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_unpaid_order_status on public.orders;
create trigger trg_guard_unpaid_order_status
before insert or update of status, payment_status, payment_method
on public.orders
for each row
execute function public.guard_unpaid_order_status();

do $$
declare
  v_order public.orders%rowtype;
  v_corrected_count integer := 0;
  v_expected_ids uuid[] := array[
    '4efb9ca3-1e49-497f-9b4e-204b7de8aaa8'::uuid,
    '54a4014b-36c6-477c-98a4-71a2056e52ae'::uuid
  ];
  v_reason text :=
    'Corrected unpaid GCash order status; payment and inventory reservation retained.';
begin
  for v_order in
    select *
    from public.orders
    where id = any(v_expected_ids)
    order by id
    for update
  loop
    if v_order.status <> 'confirmed'
      or v_order.payment_status <> 'pending'
      or v_order.payment_method <> 'gcash'
      or v_order.inventory_state <> 'reserved' then
      raise exception
        'Order % changed since audit; refusing unexpected production data repair.',
        v_order.order_number;
    end if;

    update public.orders
    set status = 'pending',
        version = version + 1,
        updated_at = now()
    where id = v_order.id;

    insert into public.order_status_history (
      order_id,
      from_status,
      to_status,
      from_payment_status,
      to_payment_status,
      reason
    )
    values (
      v_order.id,
      v_order.status,
      'pending',
      v_order.payment_status,
      v_order.payment_status,
      v_reason
    );

    insert into public.admin_audit_log (
      action,
      entity_type,
      entity_id,
      details
    )
    values (
      'repair_unpaid_order_status',
      'order',
      v_order.id::text,
      jsonb_build_object(
        'order_number', v_order.order_number,
        'from_status', v_order.status,
        'to_status', 'pending',
        'payment_method', v_order.payment_method,
        'payment_status', v_order.payment_status,
        'inventory_state_preserved', v_order.inventory_state,
        'migration', '20261212180000_guard_unpaid_order_transitions'
      )
    );

    v_corrected_count := v_corrected_count + 1;
  end loop;

  if v_corrected_count <> cardinality(v_expected_ids) then
    raise exception
      'Expected to repair % audited orders, but found %; refusing partial repair.',
      cardinality(v_expected_ids),
      v_corrected_count;
  end if;
end;
$$;

commit;

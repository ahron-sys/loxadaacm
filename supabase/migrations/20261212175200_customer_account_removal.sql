begin;

alter table public.profiles
  add column if not exists account_removal_pending_at timestamptz;

create or replace function public.mark_customer_account_removal_pending(
  p_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Manager access is required to remove customer accounts.'
      using errcode = '42501';
  end if;

  if p_user_id is null or p_user_id = auth.uid() then
    raise exception 'The current account cannot be removed here.';
  end if;

  select role
  into v_role
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'Customer profile was not found.';
  end if;

  if v_role <> 'customer' then
    raise exception 'Only customer accounts can be removed here.'
      using errcode = '42501';
  end if;

  update public.profiles
  set account_removal_pending_at =
        coalesce(account_removal_pending_at, now()),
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
    'request_customer_account_removal',
    'profile',
    p_user_id::text,
    '{}'::jsonb
  );
end;
$$;

create or replace function public.redact_customer_account_records(
  p_user_id uuid
)
returns table (
  redacted_orders integer,
  redacted_returns integer,
  redacted_payments integer,
  redacted_payment_events integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_order_ids uuid[];
  v_order_count integer := 0;
  v_return_count integer := 0;
  v_payment_count integer := 0;
  v_payment_event_count integer := 0;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Manager access is required to remove customer accounts.'
      using errcode = '42501';
  end if;

  if p_user_id is null or p_user_id = auth.uid() then
    raise exception 'The current account cannot be removed here.';
  end if;

  select role
  into v_role
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'Customer profile was not found.';
  end if;

  if v_role <> 'customer' then
    raise exception 'Only customer accounts can be removed here.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = p_user_id
      and account_removal_pending_at is not null
  ) then
    raise exception 'Customer account removal has not been requested.';
  end if;

  select coalesce(array_agg(id), array[]::uuid[])
  into v_order_ids
  from public.orders
  where user_id = p_user_id;

  update public.profiles
  set account_removal_pending_at =
        coalesce(account_removal_pending_at, now()),
      updated_at = now()
  where id = p_user_id;

  update public.orders
  set email = 'redacted@privacy.invalid',
      shipping_address = jsonb_build_object(
        'country',
        'Philippines',
        'personal_data_redacted',
        true
      ),
      cancelled_reason = null,
      updated_at = now()
  where user_id = p_user_id;
  get diagnostics v_order_count = row_count;

  update public.returns
  set reason = 'Redacted after account removal.',
      updated_at = now()
  where order_id = any(v_order_ids);
  get diagnostics v_return_count = row_count;

  update public.order_status_history
  set reason = null
  where order_id = any(v_order_ids);

  update public.payments
  set metadata = '{}'::jsonb,
      updated_at = now()
  where order_id = any(v_order_ids);
  get diagnostics v_payment_count = row_count;

  update public.payment_events as events
  set payload = '{"personal_data_redacted": true}'::jsonb
  from public.payments as payments
  where events.payment_id = payments.id
    and payments.order_id = any(v_order_ids);
  get diagnostics v_payment_event_count = row_count;

  update public.admin_audit_log
  set details = jsonb_set(
    details,
    '{reason}',
    '"Redacted after account removal."'::jsonb,
    true
  )
  where entity_type = 'order'
    and entity_id in (
      select order_id::text
      from unnest(v_order_ids) as related_orders(order_id)
    )
    and details ? 'reason';

  update public.admin_audit_log
  set details = jsonb_set(
    details,
    '{reason}',
    '"Redacted after account removal."'::jsonb,
    true
  )
  where entity_type = 'return'
    and entity_id in (
      select related_returns.id::text
      from public.returns as related_returns
      where related_returns.order_id = any(v_order_ids)
    )
    and details ? 'reason';

  insert into public.admin_audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    'remove_customer_account',
    'profile',
    p_user_id::text,
    jsonb_build_object(
      'orders_redacted',
      v_order_count,
      'returns_redacted',
      v_return_count,
      'payments_redacted',
      v_payment_count,
      'payment_events_redacted',
      v_payment_event_count
    )
  );

  return query
  select
    v_order_count,
    v_return_count,
    v_payment_count,
    v_payment_event_count;
end;
$$;

revoke all on function public.mark_customer_account_removal_pending(uuid)
  from public, anon;
grant execute on function public.mark_customer_account_removal_pending(uuid)
  to authenticated;

revoke all on function public.redact_customer_account_records(uuid)
  from public, anon;
grant execute on function public.redact_customer_account_records(uuid)
  to authenticated;

commit;

with seed_users as (
  select
    users.id,
    users.email,
    users.created_at as auth_created_at,
    users.app_metadata ->> 'seed_key' as seed_key,
    profiles.full_name,
    profiles.role,
    profiles.created_at as profile_created_at
  from auth.users as users
  left join public.profiles as profiles on profiles.id = users.id
  where users.app_metadata ->> 'seed_key' = 'loxada-buyer-history-2024-2026'
),
seed_orders as (
  select orders.*
  from public.orders as orders
  join seed_users as users on users.id = orders.user_id
),
seed_items as (
  select items.*
  from public.order_items as items
  join seed_orders as orders on orders.id = items.order_id
)
select
  'seed_users' as check_name,
  count(*)::text as result,
  case
    when count(*) = 120 then 'pass'
    else 'fail'
  end as status
from seed_users
union all
select
  'customer_profiles',
  count(*)::text,
  case
    when count(*) = 120 then 'pass'
    else 'fail'
  end
from seed_users
where full_name is not null
  and role = 'customer'
  and profile_created_at is not null
union all
select
  'orders_linked_to_seed_users',
  count(*)::text,
  case
    when count(*) between 450 and 500 then 'pass'
    else 'fail'
  end
from seed_orders
union all
select
  'orders_without_items',
  count(*)::text,
  case
    when count(*) = 0 then 'pass'
    else 'fail'
  end
from seed_orders as orders
where not exists (
  select 1
  from public.order_items as items
  where items.order_id = orders.id
)
union all
select
  'order_items_linked_to_orders',
  count(*)::text,
  case
    when count(*) > 0
      and not exists (
        select 1
        from public.order_items as items
        left join public.orders as orders on orders.id = items.order_id
        where items.id in (select id from seed_items)
          and orders.id is null
      )
    then 'pass'
    else 'fail'
  end
from seed_items
union all
select
  'orders_after_registration',
  count(*)::text,
  case
    when count(*) = 0 then 'pass'
    else 'fail'
  end
from seed_orders as orders
join seed_users as users on users.id = orders.user_id
where orders.created_at < users.profile_created_at
union all
select
  'orders_with_invalid_totals',
  count(*)::text,
  case
    when count(*) = 0 then 'pass'
    else 'fail'
  end
from seed_orders as orders
where orders.total <> orders.subtotal - orders.discount + orders.shipping_cost
union all
select
  'order_items_with_invalid_products_or_variants',
  count(*)::text,
  case
    when count(*) = 0 then 'pass'
    else 'fail'
  end
from seed_items as items
left join public.products as products on products.id = items.product_id
left join public.product_variants as variants
  on variants.product_id = items.product_id
  and variants.size = items.selected_size
where products.id is null
  or variants.id is null
  or items.quantity < 1
union all
select
  'invalid_shipping_addresses',
  count(*)::text,
  case
    when count(*) = 0 then 'pass'
    else 'fail'
  end
from seed_orders as orders
where orders.shipping_address ->> 'country' <> 'Philippines'
  or nullif(btrim(orders.shipping_address ->> 'firstName'), '') is null
  or nullif(btrim(orders.shipping_address ->> 'lastName'), '') is null
  or nullif(btrim(orders.shipping_address ->> 'email'), '') is null
  or nullif(btrim(orders.shipping_address ->> 'address'), '') is null
  or nullif(btrim(orders.shipping_address ->> 'city'), '') is null
  or nullif(btrim(orders.shipping_address ->> 'zip'), '') is null
  or nullif(btrim(orders.shipping_address ->> 'province'), '') is null
  or nullif(btrim(orders.shipping_address ->> 'barangay'), '') is null
union all
select
  'invalid_payment_lifecycle',
  count(*)::text,
  case
    when count(*) = 0 then 'pass'
    else 'fail'
  end
from seed_orders as orders
where (orders.status = 'pending' and orders.payment_status <> 'pending')
  or (orders.status = 'delivered' and orders.payment_status <> 'paid')
  or (orders.status = 'shipped' and orders.payment_status <> 'paid')
  or (orders.status = 'processing' and orders.payment_status <> 'paid')
  or (orders.status = 'cancelled' and orders.payment_status not in ('failed', 'refunded'))
union all
select
  'duplicate_seed_emails',
  count(*)::text,
  case
    when count(*) = 0 then 'pass'
    else 'fail'
  end
from (
  select email
  from seed_users
  group by email
  having count(*) > 1
) as duplicates;

-- Registration and order trends for the three-year period.
select
  extract(year from profile_created_at)::integer as registration_year,
  extract(month from profile_created_at)::integer as registration_month,
  count(*)::integer as buyer_registrations
from seed_users
group by 1, 2
order by 1, 2;

select
  extract(year from orders.created_at)::integer as order_year,
  extract(month from orders.created_at)::integer as order_month,
  count(*)::integer as orders,
  count(distinct orders.user_id)::integer as active_buyers,
  round(sum(orders.total), 2)::numeric(14, 2) as order_total_usd
from seed_orders as orders
group by 1, 2
order by 1, 2;

select
  count(*)::integer as buyers,
  count(seed_orders.id)::integer as orders,
  round(count(seed_orders.id)::numeric / count(*)::numeric, 2) as orders_per_buyer,
  round(sum(seed_orders.total), 2)::numeric(14, 2) as order_total_usd
from seed_users as users
left join seed_orders as orders on orders.user_id = users.id;

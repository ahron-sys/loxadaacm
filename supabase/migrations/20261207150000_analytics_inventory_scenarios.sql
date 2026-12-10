begin;

with variant_rows as (
  select
    variant.id as product_variant_id,
    variant.product_id,
    row_number() over (order by product.id, variant.size)::integer as variant_number
  from public.product_variants as variant
  join public.products as product on product.id = variant.product_id
  where product.is_active
),
movement_totals as (
  select
    movement.product_variant_id,
    movement.warehouse_id,
    sum(movement.quantity_change)::integer as quantity_on_hand,
    max(movement.unit_cost_php) as unit_cost_php
  from public.analytics_inventory_movements as movement
  where movement.occurred_on <= date '2026-11-30'
  group by movement.product_variant_id, movement.warehouse_id
),
scenario_targets as (
  select
    variant.product_id,
    variant.product_variant_id,
    variant.variant_number,
    warehouse.warehouse_id,
    warehouse.warehouse_code,
    coalesce(movements.quantity_on_hand, 0) as quantity_on_hand,
    coalesce(movements.unit_cost_php, 0) as unit_cost_php,
    case mod(variant.variant_number + warehouse.warehouse_id, 10)
      when 0 then 0
      when 1 then 3
      when 2 then 20
      when 9 then 60
      else 20
    end as target_quantity
  from variant_rows as variant
  cross join public.analytics_warehouses as warehouse
  left join movement_totals as movements
    on movements.product_variant_id = variant.product_variant_id
    and movements.warehouse_id = warehouse.warehouse_id
)
insert into public.analytics_inventory_movements (
  movement_key,
  occurred_on,
  product_id,
  product_variant_id,
  warehouse_id,
  movement_type,
  quantity_change,
  unit_cost_php,
  adjustment_reason,
  data_classification
)
select
  'SIM-STOCK-SCENARIO-' || target.product_variant_id || '-' ||
    target.warehouse_code,
  date '2026-11-30',
  target.product_id,
  target.product_variant_id,
  target.warehouse_id,
  'stock_adjustment',
  target.target_quantity - target.quantity_on_hand,
  target.unit_cost_php,
  case mod(target.variant_number + target.warehouse_id, 10)
    when 0 then 'Synthetic stockout scenario for diagnostic analysis.'
    when 1 then 'Synthetic low-stock scenario for restock recommendations.'
    when 2 then 'Synthetic balanced-stock scenario.'
    when 9 then 'Synthetic overbuy scenario for excess-inventory analysis.'
    else 'Synthetic balanced-stock scenario.'
  end,
  'simulated'
from scenario_targets as target
where target.target_quantity <> target.quantity_on_hand
on conflict (movement_key) do nothing;

with movement_totals as (
  select
    product_variant_id,
    warehouse_id,
    sum(quantity_change)::integer as quantity_on_hand
  from public.analytics_inventory_movements
  where occurred_on <= date '2026-11-30'
  group by product_variant_id, warehouse_id
)
update public.analytics_inventory_balances as balance
set
  quantity_on_hand = movement_totals.quantity_on_hand,
  inventory_value_php = round(
    movement_totals.quantity_on_hand * balance.average_unit_cost_php,
    2
  )
from movement_totals
where balance.as_of_date = date '2026-11-30'
  and balance.product_variant_id = movement_totals.product_variant_id
  and balance.warehouse_id = movement_totals.warehouse_id;

commit;

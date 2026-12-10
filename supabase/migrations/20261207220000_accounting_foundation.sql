begin;

create table public.analytics_chart_of_accounts (
  account_code text primary key,
  account_name text not null,
  account_type text not null
    check (account_type in (
      'asset',
      'liability',
      'equity',
      'revenue',
      'contra_revenue',
      'expense'
    )),
  data_classification text not null default 'simulated'
    check (data_classification = 'simulated')
);

insert into public.analytics_chart_of_accounts (
  account_code,
  account_name,
  account_type
)
values
  ('1000', 'Simulated operating cash', 'asset'),
  ('1200', 'Merchandise inventory', 'asset'),
  ('1300', 'Web sales receivable', 'asset'),
  ('1310', 'Marketplace settlement receivable', 'asset'),
  ('1320', 'Social sales receivable', 'asset'),
  ('2100', 'Accounts payable', 'liability'),
  ('2110', 'Goods received not invoiced', 'liability'),
  ('3000', 'Simulated opening balance equity', 'equity'),
  ('4000', 'Product sales revenue', 'revenue'),
  ('4010', 'Sales discounts', 'contra_revenue'),
  ('4020', 'Sales returns and allowances', 'contra_revenue'),
  ('4900', 'Inventory adjustment gains', 'revenue'),
  ('5000', 'Cost of goods sold', 'expense'),
  ('6100', 'Warehouse rent expense', 'expense'),
  ('6110', 'Utilities expense', 'expense'),
  ('6120', 'Packaging materials expense', 'expense'),
  ('6130', 'Marketing expense', 'expense'),
  ('6140', 'Delivery operations expense', 'expense'),
  ('6150', 'Inventory adjustment expense', 'expense');

create table public.analytics_procurement_decisions (
  purchase_order_line_id bigint primary key
    references public.analytics_purchase_order_lines on delete cascade,
  policy_code text not null
    check (policy_code in ('reorder_point', 'scheduled_assortment')),
  stock_on_hand_units integer not null,
  open_purchase_units integer not null,
  trailing_90_day_sales_units integer not null,
  lead_time_days integer not null check (lead_time_days > 0),
  safety_stock_units integer not null check (safety_stock_units >= 0),
  reorder_point_units integer not null check (reorder_point_units >= 0),
  reorder_point_triggered boolean not null,
  baseline_order_units integer not null check (baseline_order_units >= 0),
  synthetic_increment_units integer not null check (synthetic_increment_units >= 0),
  ordered_units integer not null check (ordered_units > 0),
  rationale text not null,
  data_classification text not null default 'simulated'
    check (data_classification = 'simulated')
);

with line_inputs as (
  select
    line.purchase_order_line_id,
    line.quantity_ordered,
    purchase_order.purchase_order_id,
    purchase_order.ordered_on,
    purchase_order.warehouse_id,
    supplier.lead_time_days,
    coalesce(stock.stock_on_hand_units, 0)::integer as stock_on_hand_units,
    coalesce(incoming.open_purchase_units, 0)::integer as open_purchase_units,
    coalesce(sales.trailing_90_day_sales_units, 0)::integer
      as trailing_90_day_sales_units
  from public.analytics_purchase_order_lines as line
  join public.analytics_purchase_orders as purchase_order
    on purchase_order.purchase_order_id = line.purchase_order_id
  join public.analytics_suppliers as supplier
    on supplier.supplier_id = purchase_order.supplier_id
  left join lateral (
    select sum(movement.quantity_change)::integer as stock_on_hand_units
    from public.analytics_inventory_movements as movement
    where movement.product_variant_id = line.product_variant_id
      and movement.warehouse_id = purchase_order.warehouse_id
      and movement.occurred_on < purchase_order.ordered_on
  ) as stock on true
  left join lateral (
    select sum(open_line.quantity_ordered)::integer as open_purchase_units
    from public.analytics_purchase_order_lines as open_line
    join public.analytics_purchase_orders as open_order
      on open_order.purchase_order_id = open_line.purchase_order_id
    where open_line.product_variant_id = line.product_variant_id
      and open_order.warehouse_id = purchase_order.warehouse_id
      and open_order.ordered_on < purchase_order.ordered_on
      and (
        open_order.received_on is null
        or open_order.received_on >= purchase_order.ordered_on
      )
      and open_order.status in ('ordered', 'received')
  ) as incoming on true
  left join lateral (
    select sum(fact.quantity_sold)::integer as trailing_90_day_sales_units
    from public.analytics_sales_facts as fact
    where fact.product_variant_id = line.product_variant_id
      and fact.warehouse_id = purchase_order.warehouse_id
      and fact.sold_on >= purchase_order.ordered_on - 90
      and fact.sold_on < purchase_order.ordered_on
  ) as sales on true
  where purchase_order.data_classification = 'simulated'
),
thresholds as (
  select
    input.*,
    greatest(
      0,
      ceil(input.trailing_90_day_sales_units::numeric / 90 * input.lead_time_days)
        ::integer
    ) + 4 as reorder_point_units
  from line_inputs as input
)
insert into public.analytics_procurement_decisions (
  purchase_order_line_id,
  policy_code,
  stock_on_hand_units,
  open_purchase_units,
  trailing_90_day_sales_units,
  lead_time_days,
  safety_stock_units,
  reorder_point_units,
  reorder_point_triggered,
  baseline_order_units,
  synthetic_increment_units,
  ordered_units,
  rationale
)
select
  threshold.purchase_order_line_id,
  case
    when threshold.stock_on_hand_units + threshold.open_purchase_units
      < threshold.reorder_point_units then 'reorder_point'
    else 'scheduled_assortment'
  end,
  threshold.stock_on_hand_units,
  threshold.open_purchase_units,
  threshold.trailing_90_day_sales_units,
  threshold.lead_time_days,
  4,
  threshold.reorder_point_units,
  threshold.stock_on_hand_units + threshold.open_purchase_units
    < threshold.reorder_point_units,
  least(5, threshold.quantity_ordered),
  greatest(0, threshold.quantity_ordered - 5),
  threshold.quantity_ordered,
  case
    when threshold.stock_on_hand_units + threshold.open_purchase_units
      < threshold.reorder_point_units then
        'Synthetic reorder-point example: stock plus open purchases was below '
        || 'lead-time demand plus four safety-stock units.'
    else
      'Synthetic scheduled assortment coverage: five-unit baseline where '
      || 'available, plus deterministic simulated quantity variation.'
  end
from thresholds as threshold;

commit;

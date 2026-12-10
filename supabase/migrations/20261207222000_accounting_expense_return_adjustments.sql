begin;

with return_lines as (
  select
    returns.return_key as source_reference,
    '4020'::text as account_code,
    returns.refund_php as debit_php,
    0::numeric as credit_php
  from public.analytics_returns as returns
  where returns.data_classification = 'simulated'
  union all
  select
    returns.return_key,
    '1000',
    0::numeric,
    returns.refund_php
  from public.analytics_returns as returns
  where returns.data_classification = 'simulated'
  union all
  select
    returns.return_key,
    '1200',
    returns.quantity_returned * sales.unit_acquisition_cost_php,
    0::numeric
  from public.analytics_returns as returns
  join public.analytics_sales_facts as sales
    on sales.sales_fact_id = returns.original_sales_fact_id
  where returns.data_classification = 'simulated'
    and returns.restockable
  union all
  select
    returns.return_key,
    '5000',
    0::numeric,
    returns.quantity_returned * sales.unit_acquisition_cost_php
  from public.analytics_returns as returns
  join public.analytics_sales_facts as sales
    on sales.sales_fact_id = returns.original_sales_fact_id
  where returns.data_classification = 'simulated'
    and returns.restockable
)
insert into public.analytics_journal_lines (
  journal_entry_id,
  line_number,
  account_code,
  debit_php,
  credit_php
)
select
  entry.journal_entry_id,
  row_number() over (
    partition by entry.journal_entry_id
    order by line.account_code
  )::smallint,
  line.account_code,
  line.debit_php,
  line.credit_php
from return_lines as line
join public.analytics_journal_entries as entry
  on entry.source_type = 'sales_return'
  and entry.source_reference = line.source_reference
where line.debit_php > 0 or line.credit_php > 0;

with expense_lines as (
  select
    expense.expense_key as source_reference,
    case expense.expense_category
      when 'warehouse_rent' then '6100'
      when 'utilities' then '6110'
      when 'packaging' then '6120'
      when 'marketing' then '6130'
      when 'delivery_operations' then '6140'
    end as account_code,
    expense.amount_php
  from public.analytics_operating_expenses as expense
  where expense.data_classification = 'simulated'
    and expense.amount_php > 0
),
expense_lines_balanced as (
  select
    source_reference,
    account_code,
    amount_php as debit_php,
    0::numeric as credit_php
  from expense_lines
  union all
  select
    source_reference,
    '1000',
    0::numeric,
    amount_php
  from expense_lines
)
insert into public.analytics_journal_lines (
  journal_entry_id,
  line_number,
  account_code,
  debit_php,
  credit_php
)
select
  entry.journal_entry_id,
  row_number() over (
    partition by entry.journal_entry_id
    order by line.account_code
  )::smallint,
  line.account_code,
  line.debit_php,
  line.credit_php
from expense_lines_balanced as line
join public.analytics_journal_entries as entry
  on entry.source_type = 'operating_expense'
  and entry.source_reference = line.source_reference;

with adjustment_lines as (
  select
    movement.movement_key as source_reference,
    case when movement.quantity_change > 0 then '1200' else '6150' end
      as account_code,
    abs(movement.quantity_change * movement.unit_cost_php)::numeric(14, 2)
      as debit_php,
    0::numeric as credit_php
  from public.analytics_inventory_movements as movement
  where movement.movement_type = 'stock_adjustment'
      and movement.data_classification = 'simulated'
      and movement.unit_cost_php > 0
  union all
  select
    movement.movement_key,
    case when movement.quantity_change > 0 then '4900' else '1200' end,
    0::numeric,
    abs(movement.quantity_change * movement.unit_cost_php)::numeric(14, 2)
  from public.analytics_inventory_movements as movement
  where movement.movement_type = 'stock_adjustment'
    and movement.data_classification = 'simulated'
    and movement.unit_cost_php > 0
)
insert into public.analytics_journal_lines (
  journal_entry_id,
  line_number,
  account_code,
  debit_php,
  credit_php
)
select
  entry.journal_entry_id,
  row_number() over (
    partition by entry.journal_entry_id
    order by line.account_code
  )::smallint,
  line.account_code,
  line.debit_php,
  line.credit_php
from adjustment_lines as line
join public.analytics_journal_entries as entry
  on entry.source_type = 'inventory_adjustment'
  and entry.source_reference = line.source_reference;

commit;

begin;

with receipt_totals as (
  select
    purchase_order.purchase_order_number,
    sum(line.quantity_received * line.unit_acquisition_cost_php)::numeric(14, 2)
      as amount_php
  from public.analytics_purchase_orders as purchase_order
  join public.analytics_purchase_order_lines as line
    on line.purchase_order_id = purchase_order.purchase_order_id
  where purchase_order.status = 'received'
  group by purchase_order.purchase_order_number
),
receipt_lines as (
  select
    receipt.purchase_order_number,
    '1200'::text as account_code,
    receipt.amount_php as debit_php,
    0::numeric as credit_php
  from receipt_totals as receipt
  union all
  select
    receipt.purchase_order_number,
    '2110',
    0::numeric,
    receipt.amount_php
  from receipt_totals as receipt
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
  row_number() over (partition by entry.journal_entry_id order by line.account_code)::smallint,
  line.account_code,
  line.debit_php,
  line.credit_php
from receipt_lines as line
join public.analytics_journal_entries as entry
  on entry.source_type = 'goods_receipt'
  and entry.source_reference = line.purchase_order_number;

with invoice_lines as (
  select
    invoice.invoice_number,
    '2110'::text as account_code,
    invoice.amount_php as debit_php,
    0::numeric as credit_php
  from public.analytics_supplier_invoices as invoice
  union all
  select
    invoice.invoice_number,
    '2100',
    0::numeric,
    invoice.amount_php
  from public.analytics_supplier_invoices as invoice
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
  row_number() over (partition by entry.journal_entry_id order by line.account_code)::smallint,
  line.account_code,
  line.debit_php,
  line.credit_php
from invoice_lines as line
join public.analytics_journal_entries as entry
  on entry.source_type = 'supplier_invoice'
  and entry.source_reference = line.invoice_number;

with payment_lines as (
  select
    payment.payment_reference,
    payment.amount_php,
    '2100'::text as account_code,
    payment.amount_php as debit_php,
    0::numeric as credit_php
  from public.analytics_supplier_payments as payment
  union all
  select
    payment.payment_reference,
    payment.amount_php,
    '1000',
    0::numeric,
    payment.amount_php
  from public.analytics_supplier_payments as payment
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
  row_number() over (partition by entry.journal_entry_id order by line.account_code)::smallint,
  line.account_code,
  line.debit_php,
  line.credit_php
from payment_lines as line
join public.analytics_journal_entries as entry
  on entry.source_type = 'supplier_payment'
  and entry.source_reference = line.payment_reference;

with sales_totals as (
  select
    sales.sold_on,
    sales.sales_channel,
    sum(sales.gross_revenue_php)::numeric(14, 2) as gross_revenue_php,
    sum(sales.discount_php)::numeric(14, 2) as discount_php,
    sum(sales.gross_revenue_php - sales.discount_php)::numeric(14, 2)
      as net_revenue_php,
    sum(sales.cost_of_goods_sold_php)::numeric(14, 2) as cost_of_goods_sold_php
  from public.analytics_sales_facts as sales
  where sales.data_classification = 'simulated'
  group by sales.sold_on, sales.sales_channel
),
sales_lines as (
  select
    to_char(sold_on, 'YYYYMMDD') || ':' || sales_channel as source_reference,
    case sales_channel
      when 'web' then '1300'
      when 'marketplace' then '1310'
      when 'social' then '1320'
    end as account_code,
    net_revenue_php as debit_php,
    0::numeric as credit_php
  from sales_totals
  union all
  select
    to_char(sold_on, 'YYYYMMDD') || ':' || sales_channel,
    '4010',
    discount_php,
    0::numeric
  from sales_totals
  union all
  select
    to_char(sold_on, 'YYYYMMDD') || ':' || sales_channel,
    '4000',
    0::numeric,
    gross_revenue_php
  from sales_totals
  union all
  select
    to_char(sold_on, 'YYYYMMDD') || ':' || sales_channel,
    '5000',
    cost_of_goods_sold_php,
    0::numeric
  from sales_totals
  union all
  select
    to_char(sold_on, 'YYYYMMDD') || ':' || sales_channel,
    '1200',
    0::numeric,
    cost_of_goods_sold_php
  from sales_totals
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
from sales_lines as line
join public.analytics_journal_entries as entry
  on entry.source_type = 'sales_batch'
  and entry.source_reference = line.source_reference
where line.debit_php > 0 or line.credit_php > 0;

with settlement_lines as (
  select
    settlement.settlement_reference as source_reference,
    '1000'::text as account_code,
    settlement.amount_php as debit_php,
    0::numeric as credit_php
  from public.analytics_sales_settlements as settlement
  union all
  select
    settlement.settlement_reference,
    case settlement.sales_channel
      when 'web' then '1300'
      when 'marketplace' then '1310'
      when 'social' then '1320'
    end,
    0::numeric,
    settlement.amount_php
  from public.analytics_sales_settlements as settlement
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
from settlement_lines as line
join public.analytics_journal_entries as entry
  on entry.source_type = 'sales_settlement'
  and entry.source_reference = line.source_reference;

commit;

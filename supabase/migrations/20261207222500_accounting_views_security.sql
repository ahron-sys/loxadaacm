begin;

create view public.analytics_v_procurement_accounting
with (security_invoker = true)
as
select
  purchase_order.purchase_order_number,
  purchase_order.ordered_on,
  purchase_order.received_on,
  purchase_order.status as purchase_order_status,
  supplier.supplier_name,
  supplier.category_specialty,
  warehouse.warehouse_name,
  count(line.purchase_order_line_id)::integer as line_count,
  sum(line.quantity_ordered)::integer as ordered_units,
  sum(line.quantity_received)::integer as received_units,
  sum(line.quantity_received * line.unit_acquisition_cost_php)::numeric(14, 2)
    as receipt_value_php,
  invoice.invoice_number,
  invoice.amount_php as invoice_amount_php,
  payment.payment_reference,
  payment.paid_on,
  payment.amount_php as payment_amount_php,
  count(decision.purchase_order_line_id) filter (
    where decision.reorder_point_triggered
  )::integer as reorder_triggered_lines,
  count(decision.purchase_order_line_id) filter (
    where not decision.reorder_point_triggered
  )::integer as scheduled_assortment_lines,
  'simulated'::text as data_classification
from public.analytics_purchase_orders as purchase_order
join public.analytics_suppliers as supplier
  on supplier.supplier_id = purchase_order.supplier_id
join public.analytics_warehouses as warehouse
  on warehouse.warehouse_id = purchase_order.warehouse_id
join public.analytics_purchase_order_lines as line
  on line.purchase_order_id = purchase_order.purchase_order_id
left join public.analytics_procurement_decisions as decision
  on decision.purchase_order_line_id = line.purchase_order_line_id
left join public.analytics_supplier_invoices as invoice
  on invoice.purchase_order_id = purchase_order.purchase_order_id
left join public.analytics_supplier_payments as payment
  on payment.supplier_invoice_id = invoice.supplier_invoice_id
where purchase_order.data_classification = 'simulated'
group by
  purchase_order.purchase_order_number,
  purchase_order.ordered_on,
  purchase_order.received_on,
  purchase_order.status,
  supplier.supplier_name,
  supplier.category_specialty,
  warehouse.warehouse_name,
  invoice.invoice_number,
  invoice.amount_php,
  payment.payment_reference,
  payment.paid_on,
  payment.amount_php;

create view public.analytics_v_general_ledger
with (security_invoker = true)
as
select
  entry.entry_number,
  entry.entry_on,
  entry.source_type,
  entry.source_reference,
  entry.memo,
  account.account_code,
  account.account_name,
  account.account_type,
  line.line_number,
  line.debit_php,
  line.credit_php,
  line.data_classification
from public.analytics_journal_entries as entry
join public.analytics_journal_lines as line
  on line.journal_entry_id = entry.journal_entry_id
join public.analytics_chart_of_accounts as account
  on account.account_code = line.account_code;

create view public.analytics_v_journal_balance_check
with (security_invoker = true)
as
select
  entry.journal_entry_id,
  entry.entry_number,
  entry.entry_on,
  count(line.journal_line_id)::integer as journal_line_count,
  coalesce(sum(line.debit_php), 0)::numeric(14, 2) as total_debits_php,
  coalesce(sum(line.credit_php), 0)::numeric(14, 2) as total_credits_php,
  count(line.journal_line_id) >= 2
    and coalesce(sum(line.debit_php), 0) = coalesce(sum(line.credit_php), 0)
    as is_balanced
from public.analytics_journal_entries as entry
left join public.analytics_journal_lines as line
  on line.journal_entry_id = entry.journal_entry_id
group by entry.journal_entry_id, entry.entry_number, entry.entry_on;

create view public.analytics_v_trial_balance
with (security_invoker = true)
as
select
  account.account_code,
  account.account_name,
  account.account_type,
  coalesce(sum(line.debit_php), 0)::numeric(14, 2) as total_debits_php,
  coalesce(sum(line.credit_php), 0)::numeric(14, 2) as total_credits_php,
  case
    when account.account_type in ('asset', 'expense', 'contra_revenue') then
      coalesce(sum(line.debit_php), 0) - coalesce(sum(line.credit_php), 0)
    else
      coalesce(sum(line.credit_php), 0) - coalesce(sum(line.debit_php), 0)
  end::numeric(14, 2) as ending_balance_php
from public.analytics_chart_of_accounts as account
left join public.analytics_journal_lines as line
  on line.account_code = account.account_code
group by account.account_code, account.account_name, account.account_type;

alter table public.analytics_chart_of_accounts enable row level security;

alter table public.analytics_procurement_decisions enable row level security;

alter table public.analytics_supplier_invoices enable row level security;

alter table public.analytics_supplier_payments enable row level security;

alter table public.analytics_sales_settlements enable row level security;

alter table public.analytics_journal_entries enable row level security;

alter table public.analytics_journal_lines enable row level security;

grant select on
  public.analytics_chart_of_accounts,
  public.analytics_procurement_decisions,
  public.analytics_supplier_invoices,
  public.analytics_supplier_payments,
  public.analytics_sales_settlements,
  public.analytics_journal_entries,
  public.analytics_journal_lines,
  public.analytics_v_procurement_accounting,
  public.analytics_v_general_ledger,
  public.analytics_v_journal_balance_check,
  public.analytics_v_trial_balance
to authenticated;

create policy "Managers read analytics chart of accounts"
  on public.analytics_chart_of_accounts for select to authenticated
  using ((select public.is_admin()));

create policy "Managers read analytics procurement decisions"
  on public.analytics_procurement_decisions for select to authenticated
  using ((select public.is_admin()));

create policy "Managers read analytics supplier invoices"
  on public.analytics_supplier_invoices for select to authenticated
  using ((select public.is_admin()));

create policy "Managers read analytics supplier payments"
  on public.analytics_supplier_payments for select to authenticated
  using ((select public.is_admin()));

create policy "Managers read analytics sales settlements"
  on public.analytics_sales_settlements for select to authenticated
  using ((select public.is_admin()));

create policy "Managers read analytics journal entries"
  on public.analytics_journal_entries for select to authenticated
  using ((select public.is_admin()));

create policy "Managers read analytics journal lines"
  on public.analytics_journal_lines for select to authenticated
  using ((select public.is_admin()));

commit;

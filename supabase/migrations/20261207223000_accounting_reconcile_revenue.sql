begin;

do $$
begin

if exists (
    select 1
    from public.analytics_v_journal_balance_check
    where not is_balanced
  ) then
    raise exception 'Simulated accounting journal entries are unbalanced or missing lines.';
  end if;

if exists (
    select 1
    from public.analytics_v_procurement_accounting
    where purchase_order_status = 'received'
      and (
        invoice_amount_php is null
        or payment_amount_php is null
        or receipt_value_php <> invoice_amount_php
        or invoice_amount_php <> payment_amount_php
      )
  ) then
    raise exception 'Simulated purchase receipt, invoice, and payment do not reconcile.';
  end if;

if (
    select coalesce(sum(line.credit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_batch'
      and line.account_code = '4000'
  ) <> (
    select coalesce(sum(sales.gross_revenue_php), 0)
    from public.analytics_sales_facts as sales
    where sales.data_classification = 'simulated'
  ) then
    raise exception 'Simulated sales revenue does not reconcile to the sales facts.';
  end if;

if (
    select coalesce(sum(line.debit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_batch'
      and line.account_code in ('1300', '1310', '1320')
  ) <> (
    select coalesce(sum(sales.gross_revenue_php - sales.discount_php), 0)
    from public.analytics_sales_facts as sales
    where sales.data_classification = 'simulated'
  ) then
    raise exception 'Simulated sales receivables do not reconcile to net sales.';
  end if;

if (
    select coalesce(sum(sales.net_revenue_php), 0)
    from public.analytics_sales_facts as sales
    where sales.data_classification = 'simulated'
  ) <> (
    select coalesce(sum(sales.gross_revenue_php - sales.discount_php), 0)
    from public.analytics_sales_facts as sales
    where sales.data_classification = 'simulated'
  ) then
    raise exception 'Simulated net sales do not equal gross sales less discounts.';
  end if;

if (
    select coalesce(sum(settlement.amount_php), 0)
    from public.analytics_sales_settlements as settlement
  ) <> (
    select coalesce(sum(sales.gross_revenue_php - sales.discount_php), 0)
    from public.analytics_sales_facts as sales
    where sales.data_classification = 'simulated'
  ) then
    raise exception 'Simulated channel settlements do not reconcile to net sales.';
  end if;

if (
    select coalesce(sum(line.debit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_settlement'
      and line.account_code = '1000'
  ) <> (
    select coalesce(sum(settlement.amount_php), 0)
    from public.analytics_sales_settlements as settlement
  ) then
    raise exception 'Simulated cash settlements do not reconcile to settlement records.';
  end if;

if (
    select coalesce(sum(line.credit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_settlement'
      and line.account_code in ('1300', '1310', '1320')
  ) <> (
    select coalesce(sum(settlement.amount_php), 0)
    from public.analytics_sales_settlements as settlement
  ) then
    raise exception 'Simulated settlement clearings do not reconcile to settlement records.';
  end if;

end;
$$;

commit;

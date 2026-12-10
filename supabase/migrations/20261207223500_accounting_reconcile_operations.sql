begin;

do $$
begin

if (
    select coalesce(sum(line.debit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_batch'
      and line.account_code = '4010'
  ) <> (
    select coalesce(sum(sales.discount_php), 0)
    from public.analytics_sales_facts as sales
    where sales.data_classification = 'simulated'
  ) then
    raise exception 'Simulated sales discounts do not reconcile to the sales facts.';
  end if;

if (
    select coalesce(sum(line.debit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_batch'
      and line.account_code = '5000'
  ) <> (
    select coalesce(sum(sales.cost_of_goods_sold_php), 0)
    from public.analytics_sales_facts as sales
    where sales.data_classification = 'simulated'
  ) then
    raise exception 'Simulated cost of goods sold does not reconcile to the sales facts.';
  end if;

if (
    select coalesce(sum(line.credit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_batch'
      and line.account_code = '1200'
  ) <> (
    select coalesce(sum(sales.cost_of_goods_sold_php), 0)
    from public.analytics_sales_facts as sales
    where sales.data_classification = 'simulated'
  ) then
    raise exception 'Sales inventory relief does not reconcile to cost of goods sold.';
  end if;

if (
    select coalesce(sum(line.debit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'operating_expense'
  ) <> (
    select coalesce(sum(expense.amount_php), 0)
    from public.analytics_operating_expenses as expense
    where expense.data_classification = 'simulated'
  ) then
    raise exception 'Simulated operating expenses do not reconcile to the expense facts.';
  end if;

if (
    select coalesce(sum(line.credit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'operating_expense'
      and line.account_code = '1000'
  ) <> (
    select coalesce(sum(expense.amount_php), 0)
    from public.analytics_operating_expenses as expense
    where expense.data_classification = 'simulated'
  ) then
    raise exception 'Simulated expense payments do not reconcile to the expense facts.';
  end if;

if (
    select coalesce(sum(line.debit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_return'
      and line.account_code = '4020'
  ) <> (
    select coalesce(sum(returns.refund_php), 0)
    from public.analytics_returns as returns
    where returns.data_classification = 'simulated'
  ) then
    raise exception 'Simulated refunds do not reconcile to the return facts.';
  end if;

if (
    select coalesce(sum(line.credit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_return'
      and line.account_code = '1000'
  ) <> (
    select coalesce(sum(returns.refund_php), 0)
    from public.analytics_returns as returns
    where returns.data_classification = 'simulated'
  ) then
    raise exception 'Simulated refund payments do not reconcile to the return facts.';
  end if;

end;
$$;

commit;

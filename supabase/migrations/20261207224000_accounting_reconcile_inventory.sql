begin;

do $$
begin

if (
    select coalesce(sum(line.debit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'sales_return'
      and line.account_code = '1200'
  ) <> (
    select coalesce(sum(returns.quantity_returned * sales.unit_acquisition_cost_php), 0)
    from public.analytics_returns as returns
    join public.analytics_sales_facts as sales
      on sales.sales_fact_id = returns.original_sales_fact_id
    where returns.data_classification = 'simulated'
      and returns.restockable
  ) then
    raise exception 'Restockable returns do not reconcile to inventory restoration.';
  end if;

if (
    select coalesce(sum(line.debit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'inventory_adjustment'
      and line.account_code = '1200'
  ) <> (
    select coalesce(sum(movement.quantity_change * movement.unit_cost_php), 0)
    from public.analytics_inventory_movements as movement
    where movement.movement_type = 'stock_adjustment'
      and movement.data_classification = 'simulated'
      and movement.quantity_change > 0
      and movement.unit_cost_php > 0
  ) then
    raise exception 'Positive inventory adjustments do not reconcile to inventory value.';
  end if;

if (
    select coalesce(sum(line.debit_php), 0)
    from public.analytics_journal_lines as line
    join public.analytics_journal_entries as entry
      on entry.journal_entry_id = line.journal_entry_id
    where entry.source_type = 'inventory_adjustment'
      and line.account_code = '6150'
  ) <> (
    select coalesce(sum(abs(movement.quantity_change * movement.unit_cost_php)), 0)
    from public.analytics_inventory_movements as movement
    where movement.movement_type = 'stock_adjustment'
      and movement.data_classification = 'simulated'
      and movement.quantity_change < 0
      and movement.unit_cost_php > 0
  ) then
    raise exception 'Negative inventory adjustments do not reconcile to adjustment expense.';
  end if;

if exists (
    select 1
    from public.analytics_v_trial_balance
    having sum(total_debits_php) <> sum(total_credits_php)
  ) then
    raise exception 'The simulated trial balance does not balance.';
  end if;

end;
$$;

commit;

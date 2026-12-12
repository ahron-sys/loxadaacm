begin;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'simulation_batches'
      and policyname = 'Simulation batches manager read'
  ) then
    execute $policy$
      create policy "Simulation batches manager read"
      on public.simulation_batches
      for select
      to authenticated
      using (
        public.is_admin()
        and status in ('running', 'completed', 'archived')
      )
    $policy$;
  end if;
end
$$;

commit;

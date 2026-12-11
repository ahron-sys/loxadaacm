alter table public.profiles
  add column if not exists phone text not null default '',
  add column if not exists preferred_theme text,
  add column if not exists preferred_currency text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_preferred_theme_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_preferred_theme_check
      check (preferred_theme is null or preferred_theme in ('light', 'dark'));
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_preferred_currency_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_preferred_currency_check
      check (
        preferred_currency is null
        or preferred_currency in ('PHP', 'USD', 'JPY', 'EUR', 'GBP')
      );
  end if;
end;
$$;

revoke update on public.profiles from authenticated;
revoke update (full_name) on public.profiles from authenticated;
grant update (full_name, phone, preferred_theme, preferred_currency)
  on public.profiles to authenticated;

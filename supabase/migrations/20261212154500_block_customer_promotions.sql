begin;

create or replace function public.prevent_customer_role_promotion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.role = 'customer' and new.role in ('manager', 'admin') then
    raise exception 'Customer accounts cannot be promoted to manager or admin.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_customer_role_promotion() from public;

drop trigger if exists profiles_prevent_customer_role_promotion
  on public.profiles;
create trigger profiles_prevent_customer_role_promotion
before update of role on public.profiles
for each row
execute function public.prevent_customer_role_promotion();

commit;

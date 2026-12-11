begin;

alter table public.product_supplier_sources
  add column authorization_reference text;

create or replace function public.validate_product_supplier_source()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  supplier_status text;
begin
  if new.source_status = 'approved' then
    select supplier.verification_status
      into supplier_status
      from public.supplier_registry as supplier
      where supplier.id = new.supplier_id;

    if supplier_status is distinct from 'active' then
      raise exception 'Activate the verified supplier before approving this source.';
    end if;

    if nullif(trim(new.authorization_reference), '') is null then
      raise exception 'Record the verified product authorization reference before approval.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

comment on column public.product_supplier_sources.authorization_reference is
  'Reference to securely stored, reviewed rights or manufacturing authorization evidence; do not store the document itself here.';

commit;

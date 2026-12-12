begin;

create sequence if not exists public.products_id_seq;

select setval(
  'public.products_id_seq',
  coalesce(max(id), 0) + 1,
  false
)
from public.products;

alter sequence public.products_id_seq owned by public.products.id;
alter table public.products
  alter column id set default nextval('public.products_id_seq');

create or replace view public.admin_v_sales_daily
with (security_invoker = true)
as
select
  created_at::date as sale_date,
  count(*)::bigint as order_count,
  count(*) filter (where payment_status = 'paid')::bigint
    as paid_order_count,
  coalesce(
    sum(total) filter (where payment_status = 'paid'),
    0
  )::numeric(14, 2) as paid_revenue,
  count(*) filter (
    where payment_status = 'paid'
      and status in ('pending', 'confirmed', 'processing')
  )::bigint as paid_to_fulfill_count
from public.orders
group by created_at::date;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read product images" on storage.objects;
create policy "Public can read product images"
  on storage.objects for select to public
  using (bucket_id = 'product-images');

drop policy if exists "Managers upload product images" on storage.objects;
create policy "Managers upload product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (select public.is_admin())
  );

drop policy if exists "Managers update product images" on storage.objects;
create policy "Managers update product images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'product-images'
    and (select public.is_admin())
  )
  with check (
    bucket_id = 'product-images'
    and (select public.is_admin())
  );

drop policy if exists "Managers delete product images" on storage.objects;
create policy "Managers delete product images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (select public.is_admin())
  );

create or replace function public.save_catalog_product(
  p_product_id bigint,
  p_product jsonb,
  p_variants jsonb,
  p_supplier_source jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product_id bigint;
  v_variant jsonb;
  v_sizes text[];
begin
  if not public.is_admin() then
    raise exception 'Manager access is required to manage catalog products.'
      using errcode = '42501';
  end if;

  if jsonb_typeof(p_product) is distinct from 'object' then
    raise exception 'Product details are invalid.';
  end if;

  if nullif(trim(p_product->>'name'), '') is null
    or nullif(trim(p_product->>'slug'), '') is null
    or nullif(trim(p_product->>'series'), '') is null
    or nullif(trim(p_product->>'series_slug'), '') is null
    or nullif(trim(p_product->>'category'), '') is null
    or nullif(trim(p_product->>'description'), '') is null
    or nullif(trim(p_product->>'materials'), '') is null
    or nullif(trim(p_product->>'fit'), '') is null
    or nullif(trim(p_product->>'model_info'), '') is null
    or nullif(trim(p_product->>'weight'), '') is null
    or nullif(trim(p_product->>'origin'), '') is null
    or nullif(trim(p_product->>'artwork'), '') is null
  then
    raise exception 'Complete all required product details.';
  end if;

  if (p_product->>'price')::numeric <= 0 then
    raise exception 'Product price must be greater than zero.';
  end if;

  if jsonb_typeof(p_product->'images') is distinct from 'array'
    or jsonb_array_length(p_product->'images') = 0
  then
    raise exception 'Upload at least one product image.';
  end if;

  if p_product_id is null then
    if jsonb_typeof(p_product->'sizes') is distinct from 'array'
      or jsonb_array_length(p_product->'sizes') = 0
      or jsonb_typeof(p_variants) is distinct from 'array'
      or jsonb_array_length(p_variants) = 0
    then
      raise exception 'Add at least one product variant.';
    end if;

    v_sizes := array(
      select jsonb_array_elements_text(p_product->'sizes')
    );

    if cardinality(v_sizes) <> jsonb_array_length(p_variants) then
      raise exception 'Each selected size must have exactly one inventory variant.';
    end if;

    insert into public.products (
      slug,
      name,
      series,
      series_slug,
      price,
      category,
      images,
      tag,
      sizes,
      description,
      details,
      materials,
      audience,
      fit,
      model_info,
      weight,
      origin,
      artwork,
      care,
      colors,
      fit_scale,
      department,
      option_label,
      color_label
    )
    values (
      lower(trim(p_product->>'slug')),
      trim(p_product->>'name'),
      trim(p_product->>'series'),
      trim(p_product->>'series_slug'),
      (p_product->>'price')::numeric,
      trim(p_product->>'category'),
      array(select jsonb_array_elements_text(p_product->'images')),
      nullif(trim(p_product->>'tag'), ''),
      v_sizes,
      trim(p_product->>'description'),
      array(select jsonb_array_elements_text(coalesce(p_product->'details', '[]'::jsonb))),
      trim(p_product->>'materials'),
      array(select jsonb_array_elements_text(coalesce(p_product->'audience', '[]'::jsonb))),
      trim(p_product->>'fit'),
      trim(p_product->>'model_info'),
      trim(p_product->>'weight'),
      trim(p_product->>'origin'),
      trim(p_product->>'artwork'),
      array(select jsonb_array_elements_text(coalesce(p_product->'care', '[]'::jsonb))),
      case
        when p_product->'colors' is null or p_product->'colors' = 'null'::jsonb
          then null
        else array(select jsonb_array_elements_text(p_product->'colors'))
      end,
      nullif(p_product->>'fit_scale', '')::smallint,
      nullif(p_product->>'department', ''),
      nullif(p_product->>'option_label', ''),
      nullif(p_product->>'color_label', '')
    )
    returning id into v_product_id;

    for v_variant in
      select value from jsonb_array_elements(p_variants)
    loop
      if not (v_variant->>'size' = any(v_sizes)) then
        raise exception 'An inventory variant has a size not selected for this product.';
      end if;

      insert into public.product_variants (product_id, size, stock)
      values (
        v_product_id,
        v_variant->>'size',
        (v_variant->>'stock')::integer
      );
    end loop;
  else
    update public.products
    set slug = lower(trim(p_product->>'slug')),
        name = trim(p_product->>'name'),
        series = trim(p_product->>'series'),
        series_slug = trim(p_product->>'series_slug'),
        price = (p_product->>'price')::numeric,
        category = trim(p_product->>'category'),
        images = array(select jsonb_array_elements_text(p_product->'images')),
        tag = nullif(trim(p_product->>'tag'), ''),
        description = trim(p_product->>'description'),
        details = array(select jsonb_array_elements_text(coalesce(p_product->'details', '[]'::jsonb))),
        materials = trim(p_product->>'materials'),
        audience = array(select jsonb_array_elements_text(coalesce(p_product->'audience', '[]'::jsonb))),
        fit = trim(p_product->>'fit'),
        model_info = trim(p_product->>'model_info'),
        weight = trim(p_product->>'weight'),
        origin = trim(p_product->>'origin'),
        artwork = trim(p_product->>'artwork'),
        care = array(select jsonb_array_elements_text(coalesce(p_product->'care', '[]'::jsonb))),
        colors = case
          when p_product->'colors' is null or p_product->'colors' = 'null'::jsonb
            then null
          else array(select jsonb_array_elements_text(p_product->'colors'))
        end,
        fit_scale = nullif(p_product->>'fit_scale', '')::smallint,
        department = nullif(p_product->>'department', ''),
        option_label = nullif(p_product->>'option_label', ''),
        color_label = nullif(p_product->>'color_label', ''),
        updated_at = now()
    where id = p_product_id
      and is_active
    returning id into v_product_id;

    if not found then
      raise exception 'The active product was not found.';
    end if;
  end if;

  if p_supplier_source is not null then
    if jsonb_typeof(p_supplier_source) is distinct from 'object' then
      raise exception 'Supplier source details are invalid.';
    end if;

    insert into public.product_supplier_sources (
      supplier_id,
      product_id,
      supplier_sku,
      authorization_reference,
      sourcing_method,
      quoted_unit_cost_php,
      minimum_order_quantity,
      lead_time_days,
      source_status
    )
    values (
      (p_supplier_source->>'supplier_id')::uuid,
      v_product_id,
      nullif(trim(p_supplier_source->>'supplier_sku'), ''),
      nullif(trim(p_supplier_source->>'authorization_reference'), ''),
      p_supplier_source->>'sourcing_method',
      nullif(p_supplier_source->>'quoted_unit_cost_php', '')::numeric,
      nullif(p_supplier_source->>'minimum_order_quantity', '')::integer,
      nullif(p_supplier_source->>'lead_time_days', '')::integer,
      'pending_verification'
    )
    on conflict (supplier_id, product_id, sourcing_method) do nothing;
  end if;

  insert into public.admin_audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    case when p_product_id is null then 'create_catalog_product' else 'update_catalog_product' end,
    'product',
    v_product_id::text,
    jsonb_build_object(
      'slug',
      lower(trim(p_product->>'slug')),
      'supplier_linked',
      p_supplier_source is not null
    )
  );

  return v_product_id;
end;
$$;

revoke all on function public.save_catalog_product(bigint, jsonb, jsonb, jsonb)
  from public, anon;
grant execute on function public.save_catalog_product(bigint, jsonb, jsonb, jsonb)
  to authenticated;

create or replace function public.update_customer_contact(
  p_profile_id uuid,
  p_full_name text,
  p_phone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_previous_name text;
  v_previous_phone text;
  v_full_name text := trim(coalesce(p_full_name, ''));
  v_phone text := trim(coalesce(p_phone, ''));
begin
  if not public.is_admin() then
    raise exception 'Manager access is required to update customer contacts.'
      using errcode = '42501';
  end if;

  if length(v_full_name) > 120 or length(v_phone) > 40 then
    raise exception 'Customer name or phone exceeds the allowed length.';
  end if;

  select role, full_name, phone
  into v_role, v_previous_name, v_previous_phone
  from public.profiles
  where id = p_profile_id
  for update;

  if not found then
    raise exception 'Customer profile was not found.';
  end if;

  if v_role <> 'customer' then
    raise exception 'Managers can edit contact details for customer accounts only.';
  end if;

  if v_previous_name = v_full_name and v_previous_phone = v_phone then
    return;
  end if;

  update public.profiles
  set full_name = v_full_name,
      phone = v_phone,
      updated_at = now()
  where id = p_profile_id;

  insert into public.admin_audit_log (
    actor_id,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    'update_customer_contact',
    'profile',
    p_profile_id::text,
    jsonb_build_object('changed_fields', array['full_name', 'phone'])
  );
end;
$$;

revoke all on function public.update_customer_contact(uuid, text, text)
  from public, anon;
grant execute on function public.update_customer_contact(uuid, text, text)
  to authenticated;

commit;

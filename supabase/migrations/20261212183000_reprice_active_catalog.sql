begin;

do $$
declare
  v_product record;
  v_expected_old_price numeric(12, 2);
  v_new_price numeric(12, 2);
  v_updated_count integer := 0;
begin
  if (select count(*) from public.products where is_active) <> 50 then
    raise exception
      'Expected 50 active products; refusing to reprice an unexpected catalog.';
  end if;

  if exists (
    with expected(department, category, expected_count) as (
      values
        ('Apparel', 'Hoodies', 10),
        ('Apparel', 'T-Shirts', 10),
        ('Merchandise', 'Figurines', 10),
        ('Merchandise', 'Collectibles', 10),
        ('Merchandise', 'Home & Print', 10)
    ),
    actual as (
      select department, category, count(*) as product_count
      from public.products
      where is_active
      group by department, category
    )
    select 1
    from expected
    left join actual using (department, category)
    where coalesce(actual.product_count, 0) <> expected.expected_count
  ) or exists (
    select 1
    from public.products
    where is_active
      and not (
        (department = 'Apparel' and category in ('Hoodies', 'T-Shirts'))
        or (
          department = 'Merchandise'
          and category in ('Figurines', 'Collectibles', 'Home & Print')
        )
      )
  ) then
    raise exception
      'Active product categories changed since review; refusing to apply an incomplete price map.';
  end if;

  for v_product in
    select id, name, department, category, price
    from public.products
    where is_active
    order by id
    for update
  loop
    v_expected_old_price := case
      when v_product.department = 'Apparel'
        and v_product.category = 'Hoodies' then 88
      when v_product.department = 'Apparel'
        and v_product.category = 'T-Shirts' then 42
      when v_product.department = 'Merchandise'
        and v_product.category = 'Figurines' then 96
      when v_product.department = 'Merchandise'
        and v_product.category = 'Collectibles' then 28
      when v_product.department = 'Merchandise'
        and v_product.category = 'Home & Print' then 36
    end;

    if v_product.price is distinct from v_expected_old_price then
      raise exception
        'Price for product % changed since review; refusing to overwrite it.',
        v_product.name;
    end if;

    v_new_price := case
      when v_product.department = 'Apparel'
        and v_product.category = 'Hoodies' then 2999
      when v_product.department = 'Apparel'
        and v_product.category = 'T-Shirts' then 599
      when v_product.department = 'Merchandise'
        and v_product.category = 'Figurines' then 5999
      when v_product.department = 'Merchandise'
        and v_product.category in ('Collectibles', 'Home & Print') then 2000
    end;

    update public.products
    set price = v_new_price,
        updated_at = now()
    where id = v_product.id;

    insert into public.admin_audit_log (
      action,
      entity_type,
      entity_id,
      details
    )
    values (
      'catalog_product_price_updated',
      'product',
      v_product.id::text,
      jsonb_build_object(
        'name', v_product.name,
        'department', v_product.department,
        'category', v_product.category,
        'currency', 'PHP',
        'from_price', v_product.price,
        'to_price', v_new_price,
        'reason', 'Owner-approved active catalog price adjustment.',
        'migration', '20261212183000_reprice_active_catalog'
      )
    );

    v_updated_count := v_updated_count + 1;
  end loop;

  if v_updated_count <> 50 then
    raise exception
      'Expected to reprice 50 active products; updated %.',
      v_updated_count;
  end if;
end;
$$;

commit;

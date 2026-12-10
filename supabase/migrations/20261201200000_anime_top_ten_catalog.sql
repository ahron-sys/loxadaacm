begin;

delete from public.products
where id > 50;

with
  series (
    series_index,
    series_name,
    series_slug,
    motif,
    scene_image
  ) as (
    values
      (0, 'POKÉMON', 'pokemon', 'Kanto Field', 'photo-1724001637941-3b4e91555c35'),
      (1, 'DRAGON BALL / Z', 'dragon-ball', 'Saiyan Era', 'photo-1663512405561-6ca1e7289b6b'),
      (2, 'ONE PIECE', 'one-piece', 'Grand Line', 'photo-1724001637941-3b4e91555c35'),
      (3, 'NARUTO / SHIPPUDEN', 'naruto', 'Hidden Leaf', 'photo-1753164717773-2a876ce888ba'),
      (4, 'ATTACK ON TITAN', 'attack-on-titan', 'Survey Corps', 'photo-1771893351803-f1d244961c76'),
      (5, 'DEATH NOTE', 'death-note', 'Kira Investigation', 'photo-1665712638676-ff7045551805'),
      (6, 'DEMON SLAYER: KIMETSU NO YAIBA', 'demon-slayer', 'Demon Corps', 'photo-1610338732118-09d3b6fd030c'),
      (7, 'FULLMETAL ALCHEMIST: BROTHERHOOD', 'fullmetal-alchemist-brotherhood', 'Amestrian Alchemy', 'photo-1732704895089-ec0e78d7ce91'),
      (8, 'MY HERO ACADEMIA', 'my-hero-academia', 'U.A. Hero', 'photo-1732475530155-90158f3b5f79'),
      (9, 'ONE-PUNCH MAN', 'one-punch-man', 'Hero Association', 'photo-1779384570690-c9665e4e07ed')
  ),
  product_types (
    product_index,
    type_name,
    category,
    price,
    image_one,
    image_two
  ) as (
    values
      (0, 'Heavyweight Crest Hoodie', 'Hoodies', 88, 'photo-1614214191247-5b2d3a734f1b', 'photo-1652823780977-b22c0ed84c97'),
      (1, 'Archive Graphic Tee', 'T-Shirts', 42, 'photo-1571455786673-9d9d6c194f90', 'photo-1660486044177-45cd45bb5e99'),
      (2, 'Collector Display Figure', 'Figurines', 96, 'photo-1621478374422-35206faeddfb', 'photo-1714537076751-f3955b5578a7'),
      (3, 'Enamel Insignia Pin Set', 'Collectibles', 28, 'photo-1574097638739-725b61f511a5', 'photo-1574097639425-d1dce599e9f3'),
      (4, 'Numbered Archive Print Set', 'Home & Print', 36, 'photo-1595419909375-acd5e8a25f52', 'photo-1786946332635-16f75eb058dd')
  ),
  catalog as (
    select
      (series.series_index * 5 + product_types.product_index + 1)::bigint as id,
      series.series_slug || '-' || case product_types.product_index
        when 0 then 'heavyweight-crest-hoodie'
        when 1 then 'archive-graphic-tee'
        when 2 then 'collector-display-figure'
        when 3 then 'enamel-insignia-pin-set'
        else 'numbered-archive-print-set'
      end as slug,
      series.motif || ' ' || product_types.type_name as name,
      series.series_name as series,
      series.series_slug as series_slug,
      product_types.price::numeric as price,
      product_types.category as category,
      case mod(series.series_index + product_types.product_index, 2)
        when 0 then array[
          'https://images.unsplash.com/' || product_types.image_one || '?auto=format&fit=crop&w=1000&h=1250&q=85',
          'https://images.unsplash.com/' || product_types.image_two || '?auto=format&fit=crop&w=1000&h=1250&q=85',
          'https://images.unsplash.com/' || series.scene_image || '?auto=format&fit=crop&w=1000&h=1250&q=85'
        ]::text[]
        else array[
          'https://images.unsplash.com/' || product_types.image_two || '?auto=format&fit=crop&w=1000&h=1250&q=85',
          'https://images.unsplash.com/' || product_types.image_one || '?auto=format&fit=crop&w=1000&h=1250&q=85',
          'https://images.unsplash.com/' || series.scene_image || '?auto=format&fit=crop&w=1000&h=1250&q=85'
        ]::text[]
      end as images,
      (array['FEATURED', 'NEW', 'COLLECTOR', 'LIMITED', 'ART DROP'])[product_types.product_index + 1] as tag,
      case
        when product_types.product_index < 2 then array['XS', 'S', 'M', 'L', 'XL']::text[]
        when product_types.product_index in (2, 3) then array['Standard', 'Deluxe']::text[]
        else array['One Size']::text[]
      end as sizes,
      ('Original LOXADA A.C.M. fan-concept preview inspired by ' || series.series_name || '. This is not official or licensed merchandise; final product and rights details are pending confirmation.') as description,
      case product_types.product_index
        when 0 then array[
          'Heavyweight fleece with a relaxed, everyday silhouette.',
          'Original ' || series.motif || ' chest emblem and tonal back graphic.',
          'Ribbed cuffs and hem with a lined hood.',
          'Sizes XS–XL; check the fit guide before ordering.',
          'Concept listing; not official or licensed franchise merchandise.'
        ]::text[]
        when 1 then array[
          'Mid-weight cotton jersey with a relaxed unisex cut.',
          'Original ' || series.motif || ' archive artwork, front and back.',
          'Printed graphic concept; production method to be confirmed.',
          'Sizes XS–XL; check the fit guide before ordering.',
          'Concept listing; not official or licensed franchise merchandise.'
        ]::text[]
        when 2 then array[
          'Display figure concept from the ' || series.series_name || ' archive.',
          'Two finish options: Standard and Deluxe.',
          'Collector box and display base included in the concept.',
          'Final character sculpt, materials, and dimensions require licensing approval.',
          'Concept listing; not official or licensed franchise merchandise.'
        ]::text[]
        when 3 then array[
          'Four-piece ' || series.motif || ' emblem pin concept.',
          'Hard-enamel finish with locking metal backs.',
          'Deluxe edition adds a small display card.',
          'Keep away from small children; contains small parts.',
          'Concept listing; not official or licensed franchise merchandise.'
        ]::text[]
        else array[
          'Three-print ' || series.motif || ' art direction set.',
          'A3-format concept prints on archival-style stock.',
          'Ships unframed in a protective mailer.',
          'Artwork is original concept work; official series art is not included.',
          'Concept listing; not official or licensed franchise merchandise.'
        ]::text[]
      end as details,
      case when product_types.product_index < 2
        then 'Proposed cotton-rich fabric; final composition to be confirmed.'
        else 'Concept materials; final composition to be confirmed.'
      end as materials,
      case when product_types.product_index < 2 then array['Men', 'Women']::text[] else array[]::text[] end as audience,
      case
        when product_types.product_index = 0 then 'Relaxed unisex fit; concept size run XS–XL.'
        when product_types.product_index = 1 then 'Relaxed unisex fit; concept size run XS–XL.'
        when product_types.product_index = 2 then 'Standard or Deluxe display edition.'
        else 'One size; display or collection format.'
      end as fit,
      case
        when product_types.product_index < 2 then 'Model sizing and measurements to be confirmed for production.'
        when product_types.product_index = 2 then 'Scale and final dimensions to be confirmed.'
        else 'Product dimensions to be confirmed.'
      end as model_info,
      'Final packed weight to be confirmed.' as weight,
      'LOXADA A.C.M. concept design; manufacturing location unconfirmed.' as origin,
      'Original ' || series.motif || ' concept artwork; not official franchise art.' as artwork,
      case when product_types.product_index < 2
        then array[
          'Wash inside out with similar colors.',
          'Use cold water and a gentle cycle.',
          'Do not iron directly over artwork.',
          'Final care label to be confirmed.'
        ]::text[]
        else array[
          'Keep away from direct sunlight and moisture.',
          'Dust with a soft, dry cloth.',
          'Handle small parts with care.',
          'Final care instructions to be confirmed.'
        ]::text[]
      end as care,
      case
        when product_types.product_index < 2 then array['Ink Black', 'Washed Bone']::text[]
        when product_types.product_index = 2 then array['Standard Finish', 'Deluxe Finish']::text[]
        else array['Archive Black', 'Signal Color']::text[]
      end as colors,
      case product_types.product_index when 0 then 4 when 1 then 3 else null end::smallint as fit_scale,
      case when product_types.product_index < 2 then 'Apparel' else 'Merchandise' end as department,
      case
        when product_types.product_index < 2 then 'Size'
        when product_types.product_index in (2, 3) then 'Edition'
        else 'Format'
      end as option_label,
      case when product_types.product_index < 2 then 'Color' else 'Finish' end as color_label
    from series
    cross join product_types
  )
insert into public.products (
  id, slug, name, series, series_slug, price, category, images, tag, sizes,
  description, details, materials, audience, fit, model_info, weight, origin,
  artwork, care, colors, fit_scale, department, option_label, color_label,
  is_active
)
select
  id, slug, name, series, series_slug, price, category, images, tag, sizes,
  description, details, materials, audience, fit, model_info, weight, origin,
  artwork, care, colors, fit_scale, department, option_label, color_label, true
from catalog
on conflict (id) do update set
  slug = excluded.slug,
  name = excluded.name,
  series = excluded.series,
  series_slug = excluded.series_slug,
  price = excluded.price,
  category = excluded.category,
  images = excluded.images,
  tag = excluded.tag,
  sizes = excluded.sizes,
  description = excluded.description,
  details = excluded.details,
  materials = excluded.materials,
  audience = excluded.audience,
  fit = excluded.fit,
  model_info = excluded.model_info,
  weight = excluded.weight,
  origin = excluded.origin,
  artwork = excluded.artwork,
  care = excluded.care,
  colors = excluded.colors,
  fit_scale = excluded.fit_scale,
  department = excluded.department,
  option_label = excluded.option_label,
  color_label = excluded.color_label,
  is_active = true,
  updated_at = now();

delete from public.product_variants
where product_id <= 50;

insert into public.product_variants (product_id, size, stock)
select
  products.id,
  options.size,
  case
    when cardinality(products.sizes) = 5 then
      (array[5, 9, 14, 11, 6])[options.position::integer]
    when cardinality(products.sizes) = 1 then 12
    when options.position = 1 then 12
    else 5
  end
from public.products
cross join lateral unnest(public.products.sizes) with ordinality as options(size, position)
where public.products.id between 1 and 50;

do $$
begin
  if (select count(*) from public.products) <> 50 then
    raise exception 'The anime catalog migration must leave exactly 50 products.';
  end if;

  if exists (
    select series_slug
    from public.products
    group by series_slug
    having count(*) <> 5
  ) then
    raise exception 'Every anime series must have exactly five products.';
  end if;

  if (select count(*) from public.product_variants) <> 150 then
    raise exception 'The anime catalog migration must create 150 inventory variants.';
  end if;
end;
$$;

commit;

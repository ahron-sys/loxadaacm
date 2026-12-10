begin;

with series_copy (series_slug, series_name, motif) as (
  values
    ('pokemon', 'POKÉMON', 'Kanto Field'),
    ('dragon-ball', 'DRAGON BALL / Z', 'Saiyan Era'),
    ('one-piece', 'ONE PIECE', 'Grand Line'),
    ('naruto', 'NARUTO / SHIPPUDEN', 'Hidden Leaf'),
    ('attack-on-titan', 'ATTACK ON TITAN', 'Survey Corps'),
    ('death-note', 'DEATH NOTE', 'Kira Investigation'),
    ('demon-slayer', 'DEMON SLAYER: KIMETSU NO YAIBA', 'Demon Corps'),
    (
      'fullmetal-alchemist-brotherhood',
      'FULLMETAL ALCHEMIST: BROTHERHOOD',
      'Amestrian Alchemy'
    ),
    ('my-hero-academia', 'MY HERO ACADEMIA', 'U.A. Hero'),
    ('one-punch-man', 'ONE-PUNCH MAN', 'Hero Association')
)
update public.products as product
set description = case product.category
  when 'Hoodies' then
    'A heavyweight hoodie with a relaxed profile, a ' || series_copy.motif ||
    ' chest emblem, and a tonal back graphic, designed for easy everyday layering.'
  when 'T-Shirts' then
    'A relaxed graphic tee featuring original ' || series_copy.motif ||
    ' archive artwork across the front and back, finished with a clean, versatile silhouette.'
  when 'Figurines' then
    'A display-ready figure for the ' || series_copy.series_name ||
    ' collection, offered in Standard and Deluxe finishes with a collector box and display base.'
  when 'Collectibles' then
    'A four-piece ' || series_copy.motif ||
    ' enamel insignia set with locking backs; the Deluxe edition adds a display card for your collection.'
  when 'Home & Print' then
    'A numbered three-print set presenting ' || series_copy.motif ||
    ' through original A3 archive-style artwork. The prints arrive unframed, ready to display or frame.'
end
from series_copy
where product.series_slug = series_copy.series_slug
  and product.id between 1 and 50;

do $$
begin
  if (
    select count(*)
    from public.products
    where id between 1 and 50
      and length(trim(description)) > 80
      and description !~* '\m(concept|licensed|official|pending confirmation)\M'
  ) <> 50 then
    raise exception 'Expected 50 product-focused descriptions without embedded disclosure text.';
  end if;
end;
$$;

commit;

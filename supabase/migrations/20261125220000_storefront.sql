create table if not exists public.products (
  id bigint primary key,
  slug text not null unique,
  name text not null,
  series text not null,
  series_slug text not null,
  price numeric(10, 2) not null check (price >= 0),
  category text not null,
  images text[] not null default '{}',
  tag text,
  sizes text[] not null default '{}',
  description text not null,
  details text[] not null default '{}',
  materials text not null,
  audience text[] not null default '{}',
  fit text not null,
  model_info text not null,
  weight text not null,
  origin text not null,
  artwork text not null,
  care text[] not null default '{}',
  colors text[],
  fit_scale smallint check (fit_scale between 1 and 5),
  department text,
  option_label text,
  color_label text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id bigint not null references public.products(id) on delete cascade,
  size text not null,
  stock integer not null default 0 check (stock >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, size)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  payment_method text not null
    check (payment_method in ('card', 'gcash', 'cod')),
  currency text not null default 'USD',
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  discount numeric(10, 2) not null default 0 check (discount >= 0),
  shipping_cost numeric(10, 2) not null default 0 check (shipping_cost >= 0),
  total numeric(10, 2) not null check (total >= 0),
  delivery_method text not null default 'standard'
    check (delivery_method in ('standard', 'express')),
  shipping_address jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id bigint references public.products(id) on delete set null,
  product_name text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  selected_size text not null,
  selected_color text not null,
  created_at timestamptz not null default now()
);

create index if not exists product_variants_product_id_idx
  on public.product_variants(product_id);
create index if not exists orders_user_id_created_at_idx
  on public.orders(user_id, created_at desc);
create index if not exists order_items_order_id_idx
  on public.order_items(order_id);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.profiles enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

grant select on public.products, public.product_variants to anon, authenticated;
grant insert, update, delete on public.products, public.product_variants to authenticated;
grant select on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.orders, public.order_items to authenticated;

drop policy if exists "Anyone can read active products" on public.products;
create policy "Anyone can read active products"
  on public.products for select to anon, authenticated
  using (is_active or (select public.is_admin()));

drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products"
  on public.products for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Anyone can read active product variants" on public.product_variants;
create policy "Anyone can read active product variants"
  on public.product_variants for select to anon, authenticated
  using (
    exists (
      select 1 from public.products
      where products.id = product_variants.product_id
        and products.is_active
    )
    or (select public.is_admin())
  );

drop policy if exists "Admins manage product variants" on public.product_variants;
create policy "Admins manage product variants"
  on public.product_variants for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Users read their own profile" on public.profiles;
create policy "Users read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Users update their own profile" on public.profiles;
create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Admins read all profiles" on public.profiles;
create policy "Admins read all profiles"
  on public.profiles for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "Users read their own orders" on public.orders;
create policy "Users read their own orders"
  on public.orders for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Admins manage orders" on public.orders;
create policy "Admins manage orders"
  on public.orders for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "Users read their own order items" on public.order_items;
create policy "Users read their own order items"
  on public.order_items for select to authenticated
  using (
    exists (
      select 1 from public.orders
      where orders.id = order_items.order_id
        and orders.user_id = (select auth.uid())
    )
  );

drop policy if exists "Admins manage order items" on public.order_items;
create policy "Admins manage order items"
  on public.order_items for all to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Product rows are generated from src/data/products.ts to keep the catalog seed in sync.
with catalog as (
  select *
  from jsonb_to_recordset(
    $catalog$
    [
      {
        "id": 1,
        "slug": "akira-neo-hoodie",
        "name": "Akira Neo Hoodie",
        "series": "AKIRA 1988",
        "series_slug": "akira-1988",
        "price": 89,
        "category": "Hoodies",
        "images": [
          "https://images.unsplash.com/photo-1614214191247-5b2d3a734f1b?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1652823780977-b22c0ed84c97?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1663512405561-6ca1e7289b6b?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "NEW",
        "sizes": [
          "S",
          "M",
          "L",
          "XL"
        ],
        "stock": {
          "S": 8,
          "M": 3,
          "L": 12,
          "XL": 6
        },
        "description": "Heavyweight fleece with neo-Tokyo graphic. 400gsm brushed cotton interior with a clean exterior face.",
        "details": [
          "400gsm brushed cotton fleece",
          "Embroidered Akira kaneda graphic",
          "Kangaroo pocket with hidden zip",
          "Ribbed cuffs and hem",
          "Unisex oversized fit"
        ],
        "materials": "80% Cotton, 20% Polyester",
        "audience": [
          "Men",
          "Women"
        ],
        "fit": "Oversized / dropped shoulder",
        "model_info": "Kenji is 183cm, wearing M",
        "weight": "400gsm heavyweight",
        "origin": "Cut and sewn in Osaka, Japan",
        "artwork": "High-density embroidery + water-based back print",
        "care": [
          "Machine wash cold, inside out",
          "Do not bleach",
          "Lay flat to dry",
          "Do not iron artwork"
        ]
      },
      {
        "id": 2,
        "slug": "ghost-in-the-shell-tee",
        "name": "Ghost in the Shell Tee",
        "series": "STAND ALONE COMPLEX",
        "series_slug": "stand-alone-complex",
        "price": 42,
        "category": "T-Shirts",
        "images": [
          "https://images.unsplash.com/photo-1571455786673-9d9d6c194f90?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1683737082838-cdc2286dff91?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1732704895089-ec0e78d7ce91?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "COLLAB",
        "sizes": [
          "XS",
          "S",
          "M",
          "L",
          "XL"
        ],
        "stock": {
          "XS": 14,
          "S": 9,
          "M": 2,
          "L": 18,
          "XL": 11
        },
        "description": "100% ringspun cotton boxy tee with thermochromic Motoko print. Section 9 back embroidery included.",
        "details": [
          "190gsm ringspun cotton",
          "Thermochromic front graphic",
          "Section 9 embroidery at back collar",
          "Pre-washed for vintage feel",
          "Boxy relaxed fit"
        ],
        "materials": "100% Ringspun Cotton",
        "audience": [
          "Women",
          "Men"
        ],
        "fit": "Boxy / cropped-at-hip",
        "model_info": "Mika is 172cm, wearing S",
        "weight": "190gsm midweight",
        "origin": "Knitted in Wakayama, Japan",
        "artwork": "Thermochromic chest print + collar embroidery",
        "care": [
          "Cold wash only",
          "Wash with similar colors",
          "Hang dry in shade",
          "Do not dry clean"
        ]
      },
      {
        "id": 3,
        "slug": "evangelion-field-jacket",
        "name": "Evangelion Field Jacket",
        "series": "NERV DIVISION",
        "series_slug": "nerv-division",
        "price": 148,
        "category": "Jackets",
        "images": [
          "https://images.unsplash.com/photo-1603189343302-e603f7add05a?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1586231912972-d0970f9ce787?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1665712638676-ff7045551805?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "LIMITED",
        "sizes": [
          "S",
          "M",
          "L"
        ],
        "stock": {
          "S": 2,
          "M": 1,
          "L": 4
        },
        "description": "Military-grade nylon shell with NERV patch embroidery. 6-pocket utilitarian design built for Tokyo-3.",
        "details": [
          "Ripstop nylon outer shell",
          "NERV woven patch at chest",
          "6 utility pockets",
          "Drawstring hem",
          "YKK zippers throughout"
        ],
        "materials": "100% Ripstop Nylon",
        "audience": [
          "Men"
        ],
        "fit": "Structured / relaxed utility",
        "model_info": "Ren is 186cm, wearing L",
        "weight": "280gsm lined shell",
        "origin": "Assembled in Tokyo, Japan",
        "artwork": "Woven NERV patches + tonal embroidery",
        "care": [
          "Spot clean when possible",
          "Machine wash gentle",
          "Close all zips before wash",
          "Air dry only"
        ]
      },
      {
        "id": 4,
        "slug": "totoro-forest-hoodie",
        "name": "Totoro Forest Hoodie",
        "series": "STUDIO GHIBLI",
        "series_slug": "studio-ghibli",
        "price": 94,
        "category": "Hoodies",
        "images": [
          "https://images.unsplash.com/photo-1633292750937-120a94f5c2bb?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1732475530155-90158f3b5f79?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1610338732118-09d3b6fd030c?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "sizes": [
          "XS",
          "S",
          "M",
          "L",
          "XL"
        ],
        "stock": {
          "XS": 7,
          "S": 12,
          "M": 15,
          "L": 9,
          "XL": 5
        },
        "description": "Oversized silhouette with embroidered catbus detail. Pre-washed for vintage feel.",
        "details": [
          "350gsm fleece",
          "Embroidered catbus at left chest",
          "Double-lined hood",
          "Kangaroo pocket",
          "Garment washed"
        ],
        "materials": "75% Cotton, 25% Polyester",
        "audience": [
          "Women",
          "Men"
        ],
        "fit": "Relaxed / cocoon silhouette",
        "model_info": "Hana is 168cm, wearing S",
        "weight": "350gsm heavyweight",
        "origin": "Cut and sewn in Nagoya, Japan",
        "artwork": "Micro-embroidered Catbus chest motif",
        "care": [
          "Machine wash cold",
          "Use mild detergent",
          "Tumble dry low",
          "Steam to reshape"
        ]
      },
      {
        "id": 5,
        "slug": "bebop-crew-tee",
        "name": "Bebop Crew Tee",
        "series": "COWBOY BEBOP",
        "series_slug": "cowboy-bebop",
        "price": 38,
        "category": "T-Shirts",
        "images": [
          "https://images.unsplash.com/photo-1594035795435-be3b09601d40?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1535487958887-032fb5767ade?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1779384570690-c9665e4e07ed?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "NEW",
        "sizes": [
          "XS",
          "S",
          "M",
          "L"
        ],
        "stock": {
          "XS": 10,
          "S": 6,
          "M": 4,
          "L": 8
        },
        "description": "3-2-1 Let's jam. Space cowboy boxy fit. Garment dyed charcoal with screen-printed Bebop logo.",
        "details": [
          "200gsm jersey cotton",
          "Screen-printed Bebop logo",
          "Garment dyed",
          "Dropped shoulder",
          "Boxy fit"
        ],
        "materials": "100% Cotton",
        "audience": [
          "Men",
          "Women"
        ],
        "fit": "Boxy / wide sleeve",
        "model_info": "Spike is 181cm, wearing M",
        "weight": "200gsm jersey",
        "origin": "Garment dyed in Kyoto, Japan",
        "artwork": "Cracked-ink Bebop screen print",
        "care": [
          "Wash cold with dark colors",
          "Turn inside out",
          "Hang dry",
          "Expect natural dye variation"
        ]
      },
      {
        "id": 7,
        "slug": "survey-corps-coach-jacket",
        "name": "Survey Corps Coach Jacket",
        "series": "ATTACK ON TITAN",
        "series_slug": "attack-on-titan",
        "price": 128,
        "category": "Jackets",
        "images": [
          "https://images.unsplash.com/photo-1532332248682-206cc786359f?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1532074198010-97d0c3700b7a?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1771893351803-f1d244961c76?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "COLLAB",
        "sizes": [
          "S",
          "M",
          "L",
          "XL"
        ],
        "stock": {
          "S": 5,
          "M": 3,
          "L": 8,
          "XL": 2
        },
        "description": "Wings of Freedom back print on satin shell coach jacket. Survey Corps regiment patch at chest.",
        "details": [
          "Satin polyester shell",
          "Mesh lining",
          "Wings of Freedom back embroidery",
          "Woven regiment patch",
          "Snap button closure"
        ],
        "materials": "100% Polyester Satin",
        "audience": [
          "Men"
        ],
        "fit": "Athletic / size up for layering",
        "model_info": "Eren is 184cm, wearing L",
        "weight": "240gsm satin shell",
        "origin": "Constructed in Kobe, Japan",
        "artwork": "Overscale Wings of Freedom embroidery",
        "care": [
          "Professional dry clean preferred",
          "Do not bleach",
          "Cool iron from reverse",
          "Store on broad hanger"
        ]
      },
      {
        "id": 9,
        "slug": "spirited-away-windbreaker",
        "name": "Spirited Away Windbreaker",
        "series": "STUDIO GHIBLI",
        "series_slug": "studio-ghibli",
        "price": 118,
        "category": "Jackets",
        "images": [
          "https://images.unsplash.com/photo-1576775068668-c147f14c36f7?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1603189343302-e603f7add05a?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1610338732118-09d3b6fd030c?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "sizes": [
          "XS",
          "S",
          "M",
          "L",
          "XL"
        ],
        "stock": {
          "XS": 9,
          "S": 7,
          "M": 5,
          "L": 3,
          "XL": 1
        },
        "description": "Lightweight packable windbreaker with Chihiro embroidery. Packs into chest pocket.",
        "details": [
          "Packable into chest pocket",
          "Chihiro embroidery at back",
          "Taped seams",
          "Elastic cuffs and hem",
          "Water resistant"
        ],
        "materials": "100% Recycled Nylon",
        "audience": [
          "Women",
          "Men"
        ],
        "fit": "Relaxed / packable",
        "model_info": "Chihiro is 170cm, wearing S",
        "weight": "110gsm ultralight shell",
        "origin": "Made from recycled nylon in Japan",
        "artwork": "Tonal Chihiro silhouette embroidery",
        "care": [
          "Machine wash gentle at 30°C",
          "Do not use softener",
          "Air dry",
          "Cool iron if needed"
        ]
      },
      {
        "id": 10,
        "slug": "naruto-village-hoodie",
        "name": "Naruto Village Hoodie",
        "series": "NARUTO SHIPPUDEN",
        "series_slug": "naruto-shippuden",
        "price": 82,
        "category": "Hoodies",
        "images": [
          "https://images.unsplash.com/photo-1559697242-a465f2578a95?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1579883180654-695b7f038d4c?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1753164717773-2a876ce888ba?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "NEW",
        "sizes": [
          "S",
          "M",
          "L",
          "XL"
        ],
        "stock": {
          "S": 8,
          "M": 11,
          "L": 9,
          "XL": 4
        },
        "description": "Hidden Leaf Village symbol embroidered at chest. Heavyweight pullover hoodie with double-lined hood.",
        "details": [
          "380gsm cotton fleece",
          "Hidden Leaf embroidery",
          "Double-lined hood",
          "Ribbed cuffs and hem",
          "Regular fit"
        ],
        "materials": "80% Cotton, 20% Polyester",
        "audience": [
          "Men"
        ],
        "fit": "Regular / easy layering",
        "model_info": "Daichi is 180cm, wearing M",
        "weight": "380gsm heavyweight",
        "origin": "Cut and sewn in Osaka, Japan",
        "artwork": "Satin-stitch Hidden Leaf embroidery",
        "care": [
          "Machine wash cold",
          "Wash inside out",
          "Tumble dry low",
          "Do not iron embroidery"
        ]
      },
      {
        "id": 11,
        "slug": "one-piece-straw-hat-tee",
        "name": "One Piece Straw Hat Tee",
        "series": "ONE PIECE",
        "series_slug": "one-piece",
        "price": 40,
        "category": "T-Shirts",
        "images": [
          "https://images.unsplash.com/photo-1714249090984-cbc595b0f3b8?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1660486044177-45cd45bb5e99?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1724001637941-3b4e91555c35?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "sizes": [
          "XS",
          "S",
          "M",
          "L",
          "XL"
        ],
        "stock": {
          "XS": 13,
          "S": 10,
          "M": 8,
          "L": 6,
          "XL": 3
        },
        "description": "Straw Hat Pirates crew emblem. Oversized boxy cut in 200gsm jersey cotton.",
        "details": [
          "200gsm jersey",
          "Crew emblem print",
          "Oversized fit",
          "Drop shoulder",
          "Unisex sizing"
        ],
        "materials": "100% Cotton",
        "audience": [
          "Men",
          "Women"
        ],
        "fit": "Oversized / drop shoulder",
        "model_info": "Luca is 178cm, wearing M",
        "weight": "200gsm compact jersey",
        "origin": "Printed and finished in Tokyo, Japan",
        "artwork": "Discharge-print Straw Hat crew emblem",
        "care": [
          "Machine wash cold",
          "Wash print inside out",
          "Do not bleach",
          "Line dry"
        ]
      },
      {
        "id": 13,
        "slug": "jujutsu-void-knit",
        "name": "Jujutsu Void Knit",
        "series": "JUJUTSU KAISEN",
        "series_slug": "jujutsu-kaisen",
        "price": 112,
        "category": "Knitwear",
        "images": [
          "https://images.unsplash.com/photo-1713392899774-5f1c261c4a77?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1700150662401-9b96a5fedfbb?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1732704895089-ec0e78d7ce91?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "NEW",
        "sizes": [
          "XS",
          "S",
          "M",
          "L",
          "XL"
        ],
        "stock": {
          "XS": 4,
          "S": 8,
          "M": 12,
          "L": 7,
          "XL": 3
        },
        "description": "Dense cotton-merino knit with a tonal Infinite Void jacquard that emerges under directional light.",
        "details": [
          "12-gauge double jacquard",
          "Ribbed mock neck",
          "Dropped shoulder",
          "Tonal domain motif",
          "Fully fashioned seams"
        ],
        "materials": "70% Cotton, 30% Merino Wool",
        "audience": [
          "Men",
          "Women"
        ],
        "fit": "Relaxed / architectural",
        "model_info": "Akio is 182cm, wearing M; Mei is 171cm, wearing S",
        "weight": "420gsm dense knit",
        "origin": "Fully fashioned in Bishu, Japan",
        "artwork": "Reversible Infinite Void jacquard",
        "care": [
          "Hand wash cold",
          "Use wool-safe detergent",
          "Dry flat",
          "Store folded"
        ],
        "colors": [
          "Void Black",
          "Cursed Charcoal"
        ],
        "fit_scale": 4
      },
      {
        "id": 14,
        "slug": "nana-tokyo-pleated-skirt",
        "name": "NANA Tokyo Pleated Skirt",
        "series": "NANA",
        "series_slug": "nana",
        "price": 86,
        "category": "Bottoms",
        "images": [
          "https://images.unsplash.com/photo-1631902143354-17e7031c7422?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1663126960431-ed92d1dd4cd6?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1665712638676-ff7045551805?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "LIMITED",
        "sizes": [
          "XS",
          "S",
          "M",
          "L"
        ],
        "stock": {
          "XS": 5,
          "S": 9,
          "M": 6,
          "L": 2
        },
        "description": "Knife-pleated midi skirt with removable chain hardware and a stage-ready asymmetric wrap panel.",
        "details": [
          "Permanent knife pleats",
          "Removable nickel-free chain",
          "Hidden side zip",
          "Asymmetric overlay",
          "Soft cupro lining"
        ],
        "materials": "65% Recycled Polyester, 35% Viscose",
        "audience": [
          "Women"
        ],
        "fit": "High rise / fluid A-line",
        "model_info": "Ren is 169cm, wearing S",
        "weight": "260gsm draped twill",
        "origin": "Pleated and assembled in Tokyo, Japan",
        "artwork": "Laser-etched rose hardware",
        "care": [
          "Dry clean only",
          "Remove chain before cleaning",
          "Steam pleats lightly",
          "Hang from waist tabs"
        ],
        "colors": [
          "Stage Black",
          "Smoke Plaid"
        ],
        "fit_scale": 2
      },
      {
        "id": 15,
        "slug": "moon-eclipse-baby-tee",
        "name": "Moon Eclipse Baby Tee",
        "series": "SAILOR MOON",
        "series_slug": "sailor-moon",
        "price": 46,
        "category": "T-Shirts",
        "images": [
          "https://images.unsplash.com/photo-1599255068390-206e0d068539?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1604520164966-8ca929961ebe?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1753164717773-2a876ce888ba?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "NEW",
        "sizes": [
          "XS",
          "S",
          "M",
          "L"
        ],
        "stock": {
          "XS": 8,
          "S": 14,
          "M": 9,
          "L": 4
        },
        "description": "Compact rib baby tee with a micro crystal moon mark and contrast eclipse binding.",
        "details": [
          "2×2 compact rib",
          "Micro crystal moon emblem",
          "Contrast neckline binding",
          "Coverstitched hem",
          "Pre-shrunk finish"
        ],
        "materials": "95% Cotton, 5% Elastane",
        "audience": [
          "Women"
        ],
        "fit": "Fitted / cropped",
        "model_info": "Usagi is 167cm, wearing S",
        "weight": "220gsm stretch rib",
        "origin": "Knitted and finished in Wakayama, Japan",
        "artwork": "Heat-set crystal moon constellation",
        "care": [
          "Machine wash cold",
          "Use a wash bag",
          "Lay flat to dry",
          "Do not iron crystals"
        ],
        "colors": [
          "Eclipse Black",
          "Lunar White"
        ],
        "fit_scale": 1
      },
      {
        "id": 16,
        "slug": "akira-utility-cargo",
        "name": "Akira Utility Cargo",
        "series": "AKIRA 1988",
        "series_slug": "akira-1988",
        "price": 124,
        "category": "Bottoms",
        "images": [
          "https://images.unsplash.com/photo-1660486044177-45cd45bb5e99?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1552902865-b72c031ac5ea?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1663512405561-6ca1e7289b6b?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "COLLAB",
        "sizes": [
          "XS",
          "S",
          "M",
          "L",
          "XL"
        ],
        "stock": {
          "XS": 3,
          "S": 7,
          "M": 11,
          "L": 8,
          "XL": 4
        },
        "description": "Articulated cargo trouser with modular pockets and reflective Neo-Tokyo route markings.",
        "details": [
          "Water-resistant cotton nylon",
          "Articulated knee panels",
          "Six functional pockets",
          "Adjustable hem tabs",
          "Reflective route print"
        ],
        "materials": "62% Cotton, 38% Recycled Nylon",
        "audience": [
          "Men",
          "Women"
        ],
        "fit": "Relaxed taper / mid rise",
        "model_info": "Tetsuo is 179cm, wearing M",
        "weight": "300gsm utility weave",
        "origin": "Cut and sewn in Kojima, Japan",
        "artwork": "Reflective Neo-Tokyo route transfer",
        "care": [
          "Machine wash cold",
          "Fasten all hardware",
          "Line dry",
          "Do not iron reflective print"
        ],
        "colors": [
          "Asphalt Black",
          "Concrete Grey"
        ],
        "fit_scale": 3
      },
      {
        "id": 17,
        "slug": "grand-line-luffy-figure",
        "name": "Grand Line Luffy Figure",
        "series": "ONE PIECE",
        "series_slug": "one-piece",
        "price": 96,
        "category": "Figurines",
        "images": [
          "https://images.unsplash.com/photo-1621478374422-35206faeddfb?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1714537076751-f3955b5578a7?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1724001637941-3b4e91555c35?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "LIMITED",
        "sizes": [
          "Standard",
          "Deluxe"
        ],
        "stock": {
          "Standard": 12,
          "Deluxe": 4
        },
        "description": "A dynamic Grand Line display figure with interchangeable expression and arm parts.",
        "details": [
          "1/8 scale display figure",
          "Interchangeable face and arm parts",
          "Numbered display base",
          "PVC and ABS construction",
          "Collector window box"
        ],
        "materials": "PVC, ABS, acrylic display base",
        "audience": [],
        "fit": "Standard or Deluxe edition",
        "model_info": "28cm high × 18cm wide",
        "weight": "1.1kg boxed",
        "origin": "Sculpted in Tokyo, produced in Japan",
        "artwork": "Hand-finished gradient paint and weathering",
        "care": [
          "Display away from direct sun",
          "Dust with a soft brush",
          "Do not use solvents",
          "Adult collectible, age 15+"
        ],
        "colors": [
          "Classic Finish",
          "Weathered Finish"
        ],
        "department": "Merchandise",
        "option_label": "Edition",
        "color_label": "Finish"
      },
      {
        "id": 18,
        "slug": "nerv-unit-01-display-bust",
        "name": "NERV Unit-01 Display Bust",
        "series": "NERV DIVISION",
        "series_slug": "nerv-division",
        "price": 138,
        "category": "Figurines",
        "images": [
          "https://images.unsplash.com/photo-1770116119301-87ff10661443?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1765633358993-c8a68fd47d6f?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1665712638676-ff7045551805?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "COLLAB",
        "sizes": [
          "Standard",
          "Deluxe"
        ],
        "stock": {
          "Standard": 8,
          "Deluxe": 2
        },
        "description": "Architectural Unit-01 bust with translucent armor inserts and an illuminated NERV base.",
        "details": [
          "24cm polystone bust",
          "Translucent armor panels",
          "USB-C illuminated base",
          "Magnetic shoulder pylons",
          "Serialized authenticity card"
        ],
        "materials": "Polystone, ABS, LED components",
        "audience": [],
        "fit": "Standard or illuminated Deluxe",
        "model_info": "24cm high × 20cm deep",
        "weight": "2.4kg boxed",
        "origin": "Designed and assembled in Tokyo, Japan",
        "artwork": "Multi-layer metallic and matte armor finish",
        "care": [
          "Indoor display only",
          "Use supplied USB cable",
          "Dust with microfiber cloth",
          "Handle by the base"
        ],
        "colors": [
          "Unit-01 Finish",
          "Monochrome Test Type"
        ],
        "department": "Merchandise",
        "option_label": "Edition",
        "color_label": "Finish"
      },
      {
        "id": 19,
        "slug": "spirit-forest-utility-tote",
        "name": "Spirit Forest Utility Tote",
        "series": "STUDIO GHIBLI",
        "series_slug": "studio-ghibli",
        "price": 48,
        "category": "Accessories",
        "images": [
          "https://images.unsplash.com/photo-1654707634802-a8282d72950e?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1654707635472-15b150245847?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1610338732118-09d3b6fd030c?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "NEW",
        "sizes": [
          "One Size"
        ],
        "stock": {
          "One Size": 24
        },
        "description": "Structured utility tote with forest-spirit jacquard lining and convertible shoulder straps.",
        "details": [
          "14L everyday capacity",
          "Padded internal laptop sleeve",
          "Two exterior utility pockets",
          "Convertible carry straps",
          "Reinforced base panel"
        ],
        "materials": "Recycled cotton canvas, nylon lining",
        "audience": [],
        "fit": "One size / adjustable carry",
        "model_info": "42 × 34 × 10cm",
        "weight": "620g",
        "origin": "Sewn in Kurashiki, Japan",
        "artwork": "Tonal forest-spirit embroidery",
        "care": [
          "Spot clean",
          "Do not machine wash",
          "Air dry open",
          "Store flat"
        ],
        "colors": [
          "Soot Black",
          "Moss Charcoal"
        ],
        "department": "Merchandise",
        "option_label": "Format"
      },
      {
        "id": 20,
        "slug": "cursed-energy-crossbody",
        "name": "Cursed Energy Crossbody",
        "series": "JUJUTSU KAISEN",
        "series_slug": "jujutsu-kaisen",
        "price": 64,
        "category": "Accessories",
        "images": [
          "https://images.unsplash.com/photo-1654707635472-15b150245847?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1654707634802-a8282d72950e?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1732704895089-ec0e78d7ce91?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "sizes": [
          "One Size"
        ],
        "stock": {
          "One Size": 15
        },
        "description": "Compact technical crossbody with modular webbing and a reflective cursed-energy seal.",
        "details": [
          "3.5L capacity",
          "Water-resistant coated canvas",
          "Adjustable quick-release strap",
          "Hidden passport pocket",
          "YKK AquaGuard zip"
        ],
        "materials": "Recycled nylon, coated canvas",
        "audience": [],
        "fit": "One size / adjustable strap",
        "model_info": "26 × 18 × 8cm",
        "weight": "380g",
        "origin": "Assembled in Osaka, Japan",
        "artwork": "Reflective cursed-energy transfer",
        "care": [
          "Wipe clean",
          "Do not soak",
          "Air dry",
          "Keep hardware free of sand"
        ],
        "colors": [
          "Void Black",
          "Seal Grey"
        ],
        "department": "Merchandise",
        "option_label": "Format"
      },
      {
        "id": 21,
        "slug": "bebop-sessions-vinyl",
        "name": "Bebop Sessions Vinyl",
        "series": "COWBOY BEBOP",
        "series_slug": "cowboy-bebop",
        "price": 52,
        "category": "Collectibles",
        "images": [
          "https://images.unsplash.com/photo-1669801158950-f663cf15298c?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1603048588665-791ca8aea617?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1779384570690-c9665e4e07ed?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "LIMITED",
        "sizes": [
          "Standard",
          "Deluxe"
        ],
        "stock": {
          "Standard": 18,
          "Deluxe": 6
        },
        "description": "A double-LP jazz session pressing with gatefold liner notes and archival spacecraft artwork.",
        "details": [
          "Two 180g vinyl records",
          "Remastered session sequence",
          "Gatefold sleeve",
          "12-page liner booklet",
          "Anti-static inner sleeves"
        ],
        "materials": "180g vinyl, FSC-certified paper",
        "audience": [],
        "fit": "Standard black or Deluxe red pressing",
        "model_info": "12-inch double LP",
        "weight": "720g",
        "origin": "Pressed in Yokohama, Japan",
        "artwork": "Archival Bebop schematics and session notes",
        "care": [
          "Store vertically",
          "Use anti-static brush",
          "Keep away from heat",
          "Handle by edges"
        ],
        "colors": [
          "Jet Black Pressing",
          "Red Tail Pressing"
        ],
        "department": "Merchandise",
        "option_label": "Edition",
        "color_label": "Edition"
      },
      {
        "id": 22,
        "slug": "nana-live-house-print-set",
        "name": "NANA Live House Print Set",
        "series": "NANA",
        "series_slug": "nana",
        "price": 38,
        "category": "Home & Print",
        "images": [
          "https://images.unsplash.com/photo-1595419909375-acd5e8a25f52?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1786946332635-16f75eb058dd?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1665712638676-ff7045551805?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "sizes": [
          "One Size"
        ],
        "stock": {
          "One Size": 30
        },
        "description": "A numbered set of three monochrome live-house prints on museum-grade uncoated stock.",
        "details": [
          "Three A3 art prints",
          "250gsm archival paper",
          "Individually numbered",
          "Blind-embossed LOXADA mark",
          "Rigid protective mailer"
        ],
        "materials": "FSC archival paper, soy-based ink",
        "audience": [],
        "fit": "A3 print set",
        "model_info": "29.7 × 42cm each",
        "weight": "420g packed",
        "origin": "Printed in Tokyo, Japan",
        "artwork": "Two-color risograph live-house series",
        "care": [
          "Frame behind UV glass",
          "Keep dry",
          "Handle with clean hands",
          "Ships unframed"
        ],
        "colors": [
          "Black / Bone",
          "Black / Signal Red"
        ],
        "department": "Merchandise",
        "option_label": "Format"
      },
      {
        "id": 23,
        "slug": "moon-kingdom-ceramic-mug",
        "name": "Moon Kingdom Ceramic Mug",
        "series": "SAILOR MOON",
        "series_slug": "sailor-moon",
        "price": 32,
        "category": "Home & Print",
        "images": [
          "https://images.unsplash.com/photo-1794135334807-0eeccfd63158?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1764531051778-353a0bf750cf?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1753164717773-2a876ce888ba?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "tag": "NEW",
        "sizes": [
          "One Size"
        ],
        "stock": {
          "One Size": 22
        },
        "description": "Hand-glazed stoneware mug with a subtle moon-phase relief and metallic crescent interior.",
        "details": [
          "360ml capacity",
          "Hand-glazed stoneware",
          "Embossed moon phases",
          "Metallic crescent detail",
          "Gift-ready rigid box"
        ],
        "materials": "Japanese stoneware, food-safe glaze",
        "audience": [],
        "fit": "360ml vessel",
        "model_info": "9cm high × 8.5cm diameter",
        "weight": "410g",
        "origin": "Fired in Seto, Japan",
        "artwork": "Relief moon phases with metallic glaze",
        "care": [
          "Hand wash recommended",
          "Not microwave safe",
          "Avoid abrasive cleaners",
          "Dry before storing"
        ],
        "colors": [
          "Eclipse Black",
          "Lunar White"
        ],
        "department": "Merchandise",
        "option_label": "Format"
      },
      {
        "id": 24,
        "slug": "scout-regiment-pin-set",
        "name": "Scout Regiment Pin Set",
        "series": "ATTACK ON TITAN",
        "series_slug": "attack-on-titan",
        "price": 28,
        "category": "Collectibles",
        "images": [
          "https://images.unsplash.com/photo-1574097638739-725b61f511a5?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1574097639425-d1dce599e9f3?auto=format&fit=crop&w=900&h=1125&q=85",
          "https://images.unsplash.com/photo-1771893351803-f1d244961c76?auto=format&fit=crop&w=900&h=1125&q=85"
        ],
        "sizes": [
          "Standard",
          "Deluxe"
        ],
        "stock": {
          "Standard": 26,
          "Deluxe": 9
        },
        "description": "Hard-enamel regiment insignia set with locking backs and a numbered archive card.",
        "details": [
          "Four hard-enamel pins",
          "Polished black-nickel finish",
          "Locking metal backs",
          "Numbered archive card",
          "Deluxe adds display pennant"
        ],
        "materials": "Black nickel, hard enamel, card stock",
        "audience": [],
        "fit": "Four-pin set",
        "model_info": "Pins range from 24–38mm",
        "weight": "160g boxed",
        "origin": "Finished in Kyoto, Japan",
        "artwork": "Recessed enamel regiment insignia",
        "care": [
          "Keep dry",
          "Polish with soft cloth",
          "Store with backs attached",
          "Contains small parts"
        ],
        "colors": [
          "Black Nickel",
          "Antique Silver"
        ],
        "department": "Merchandise",
        "option_label": "Edition",
        "color_label": "Finish"
      }
    ]
    $catalog$::jsonb
  ) as item (
    id bigint, slug text, name text, series text, series_slug text, price numeric,
    category text, images text[], tag text, sizes text[], stock jsonb, description text,
    details text[], materials text, audience text[], fit text, model_info text, weight text,
    origin text, artwork text, care text[], colors text[], fit_scale smallint,
    department text, option_label text, color_label text
  )
),
seeded_products as (
  insert into public.products (
    id, slug, name, series, series_slug, price, category, images, tag, sizes,
    description, details, materials, audience, fit, model_info, weight, origin,
    artwork, care, colors, fit_scale, department, option_label, color_label
  )
  select
    id, slug, name, series, series_slug, price, category, images, tag, sizes,
    description, details, materials, audience, fit, model_info, weight, origin,
    artwork, care, colors, fit_scale, department, option_label, color_label
  from catalog
  on conflict (id) do nothing
  returning id
)
insert into public.product_variants (product_id, size, stock)
select
  catalog.id,
  sizes.size,
  coalesce((catalog.stock ->> sizes.size)::integer, 0)
from catalog
cross join lateral unnest(catalog.sizes) as sizes(size)
on conflict (product_id, size) do nothing;

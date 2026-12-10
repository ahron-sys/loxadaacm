import { Link } from "react-router"
import { PRODUCTS, type Audience } from "../data/products"
import { useCurrency } from "../store/currency"
import ProductRating from "../components/ProductRating"
import ImageWithFallback from "../components/ImageWithFallback"

const COLLECTION_COPY = {
  Men: {
    index: "COLLECTION / 01",
    title: "Men",
    japanese: "メンズ",
    statement:
      "Anime-inspired heavyweight layers and original graphics, built for expressive everyday rotation.",
    note: "Relaxed hoodies · Graphic tees · Unisex sizing",
  },
  Women: {
    index: "COLLECTION / 02",
    title: "Women",
    japanese: "ウィメンズ",
    statement:
      "Wearable anime references, comfortable silhouettes, and collectible details made to mix into your own style.",
    note: "Comfort-first cuts · Graphic tees · Unisex sizing",
  },
} as const

export default function CollectionLanding({
  audience,
}: {
  audience: Audience
}) {
  const { format } = useCurrency()
  const content = COLLECTION_COPY[audience]
  const products = PRODUCTS.filter(
    (product) =>
      product.department !== "Merchandise" &&
      product.audience.includes(audience),
  )
  const hero = products.find((product) => product.category === "Hoodies")!

  return (
    <div className="animate-page">
      <section className="grid min-h-[72vh] border-b border-site-border lg:grid-cols-2">
        <div className="flex flex-col justify-between px-5 py-10 sm:px-10 lg:p-14">
          <p className="font-mono text-xs tracking-[0.28em] text-site-muted">
            {content.index} · SS/26
          </p>
          <div className="my-16">
            <p className="mb-3 font-mono text-xs tracking-[0.28em] text-site-muted">
              {content.japanese}
            </p>
            <h1 className="font-display text-8xl font-black uppercase leading-[0.78] text-site-fg sm:text-9xl">
              {content.title}
            </h1>
            <p className="mt-8 max-w-md text-base leading-7 text-site-muted">
              {content.statement}
            </p>
          </div>
          <div className="flex flex-col gap-4 border-t border-site-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-mono text-[0.65rem] uppercase tracking-wider text-site-muted">
              {content.note}
            </p>
            <Link
              to={`/shop?audience=${audience}`}
              className="font-display text-xs font-bold uppercase tracking-widest text-site-fg underline underline-offset-4"
            >
              Shop all {products.length} pieces →
            </Link>
          </div>
        </div>
        <Link
          to={`/product/${hero.id}`}
          className="group relative min-h-[34rem] overflow-hidden bg-site-card"
        >
          <ImageWithFallback
            src={hero.images[0]}
            alt={hero.name}
            className="absolute inset-0 h-full w-full object-cover grayscale transition-all duration-700 group-hover:scale-105 group-hover:grayscale-0"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-7 text-white sm:p-10">
            <div>
              <p className="font-mono text-[0.65rem] tracking-widest text-white/55">
                FEATURED / {hero.series}
              </p>
              <p className="mt-1 font-display text-2xl font-black uppercase">
                {hero.name}
              </p>
            </div>
            <span className="font-mono text-sm">{format(hero.price)}</span>
          </div>
        </Link>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-8">
        <div className="mb-9 flex items-end justify-between">
          <div>
            <p className="font-mono text-xs tracking-[0.28em] text-site-muted">
              CURATED FOR {audience.toUpperCase()}
            </p>
            <h2 className="mt-1 font-display text-4xl font-black uppercase text-site-fg">
              The edit
            </h2>
          </div>
          <p className="font-mono text-xs text-site-muted">
            {products.length} pieces
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-9 lg:grid-cols-4">
          {products.slice(0, 8).map((product, index) => (
            <Link
              key={product.id}
              to={`/product/${product.id}`}
              className={`group ${index === 0 ? "col-span-2 row-span-2" : ""}`}
            >
              <div
                className={`relative overflow-hidden bg-site-card ${
                  index === 0 ? "h-[34rem]" : "h-72"
                }`}
              >
                <ImageWithFallback
                  src={product.images[0]}
                  alt={product.name}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover grayscale transition-all duration-700 group-hover:scale-105 group-hover:grayscale-0"
                />
                {product.tag && (
                  <span className="absolute left-3 top-3 bg-site-fg px-2 py-1 font-mono text-[0.6rem] text-site-bg">
                    {product.isPlaceholder ? "DETAILS SOON" : product.tag}
                  </span>
                )}
              </div>
              <p className="mt-3 font-mono text-[0.65rem] text-site-muted">
                {product.series}
              </p>
              <div className="mt-1 flex items-start justify-between gap-3">
                <h3 className="font-display text-base font-bold uppercase leading-tight text-site-fg">
                  {product.name}
                </h3>
                <span className="font-mono text-xs font-bold text-site-fg">
                  {product.isPlaceholder
                    ? "DETAILS SOON"
                    : format(product.price)}
                </span>
              </div>
              <div className="mt-1">
                <ProductRating productId={product.id} />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}

export function MenCollection() {
  return <CollectionLanding audience="Men" />
}

export function WomenCollection() {
  return <CollectionLanding audience="Women" />
}

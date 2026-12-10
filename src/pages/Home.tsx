import { useState } from "react"

import { Link } from "react-router"

import ImageWithFallback from "../components/ImageWithFallback"

import {
  PRODUCTS,
  SERIES_LIST,
  getDefaultProductOption,
  hasAvailableStock,
} from "../data/products"

import { useCart } from "../store/cart"

import { useCurrency } from "../store/currency"

import { useToast } from "../store/toast"

import { useWishlist } from "../store/wishlist"

const FEATURED_PRODUCTS = SERIES_LIST.map((series) =>
  PRODUCTS.find((product) => product.seriesSlug === series.slug),
)
  .filter((product) => product !== undefined)
  .slice(0, 8)

const CATEGORIES = [
  "All",
  "Hoodies",
  "T-Shirts",
  "Figurines",
  "Collectibles",
  "Home & Print",
]

function ProductCard({ product }: { product: typeof PRODUCTS[number] }) {
  const { addItem } = useCart()

  const { format } = useCurrency()

  const { add: addToast } = useToast()

  const { toggle, has } = useWishlist()

  const available = hasAvailableStock(product, getDefaultProductOption(product))

  const saved = has(product.id)

  return (
    <article className="anime-product-card group">
      <div className="relative overflow-hidden rounded-xl bg-site-card">
        <Link
          to={`/product/${product.id}`}
          aria-label={`View ${product.name} product preview`}
          className="block"
        >
          <div className="anime-product-image">
            <ImageWithFallback
              src={product.images[0]}
              alt={`${product.name} concept preview`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
          </div>
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 font-mono text-[0.6rem] font-bold uppercase tracking-wider text-neutral-950">
            {product.tag}
          </span>
        </Link>
        <button
          type="button"
          onClick={() => toggle(product.id)}
          aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          aria-pressed={saved}
          className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-lg text-neutral-950 shadow-sm transition hover:scale-110"
        >
          {saved ? "♥" : "♡"}
        </button>
        <button
          type="button"
          disabled={!available}
          onClick={() => {
            const option = getDefaultProductOption(product)

            if (!addItem(product, option)) return

            addToast({
              type: "success",

              title: "Added to bag",

              body: `${product.name} · ${option}`,

              image: product.images[0],
            })
          }}
          className="absolute inset-x-3 bottom-3 rounded-lg bg-neutral-950 px-4 py-3 font-display text-sm font-bold uppercase tracking-wider text-white opacity-100 transition duration-300 hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-50 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
        >
          {available ? "Quick add" : "Out of stock"}
        </button>
      </div>
      <div className="flex items-start justify-between gap-3 px-1 pt-3">
        <div className="min-w-0">
          <p className="mb-1 truncate font-mono text-[0.62rem] uppercase tracking-wider text-site-muted">
            {product.series} · {product.category}
          </p>
          <Link
            to={`/product/${product.id}`}
            className="font-display text-lg font-bold leading-tight text-site-fg transition-colors hover:text-site-muted"
          >
            {product.name}
          </Link>
        </div>
        <span className="whitespace-nowrap pt-1 font-mono text-xs font-bold text-site-fg">
          {format(product.price)}
        </span>
      </div>
    </article>
  )
}

export default function Home() {
  const [activeCategory, setActiveCategory] = useState("All")

  const products =
    activeCategory === "All"
      ? FEATURED_PRODUCTS
      : PRODUCTS.filter((product) => product.category === activeCategory).slice(
          0,
          8,
        )

  return (
    <main className="animate-page">
      <section className="relative isolate overflow-hidden bg-[#101010] text-white">
        <div className="anime-hero-grid absolute inset-0 -z-10" />
        <div className="absolute -right-32 -top-40 -z-10 h-[35rem] w-[35rem] rounded-full bg-white/10 blur-[100px]" />
        <div className="absolute -bottom-48 left-1/4 -z-10 h-[32rem] w-[32rem] rounded-full bg-neutral-400/10 blur-[100px]" />
        <div className="mx-auto flex min-h-[520px] max-w-7xl items-center px-4 py-16 sm:px-8 lg:py-24">
          <div className="relative z-10 max-w-3xl py-5">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 font-mono text-[0.65rem] uppercase tracking-[0.2em] text-white/80">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
              LOXADA A.C.M. · ANIME CULTURE MARKET
            </p>
            <h1 className="max-w-3xl font-display text-6xl font-black uppercase leading-[.88] tracking-tight sm:text-7xl lg:text-8xl">
              Wear your
              <br />
              <span className="anime-gradient-text">next arc.</span>
            </h1>
            <p className="mt-7 max-w-lg text-base leading-7 text-white/65 sm:text-lg">
              A fresh archive of anime-inspired apparel, collectibles, and art.
              Ten iconic worlds. Fifty original concept pieces. Pick your side
              quest.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/shop"
                className="rounded-lg bg-white px-7 py-4 font-display text-sm font-black uppercase tracking-widest text-neutral-950 shadow-lg shadow-white/10 transition hover:-translate-y-0.5 hover:bg-neutral-200"
              >
                Shop all 50
              </Link>
              <Link
                to="/series"
                className="rounded-lg border border-white/25 bg-white/5 px-7 py-4 font-display text-sm font-bold uppercase tracking-widest text-white transition hover:border-white hover:bg-white/10"
              >
                Explore worlds
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden border-b border-site-border bg-site-bg py-4">
        <div className="anime-marquee flex whitespace-nowrap">
          {Array.from({ length: 2 }).map((_, index) => (
            <p
              key={index}
              className="font-display text-sm font-bold uppercase tracking-[0.2em] text-site-muted"
            >
              Find your fandom <span className="mx-5 text-neutral-500">✦</span>{" "}
              Choose your next arc{" "}
              <span className="mx-5 text-neutral-400">✦</span> Wear your next
              arc <span className="mx-5 text-neutral-400">✦</span>
            </p>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-8 lg:py-20">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.25em] text-site-fg">
              Pick your universe
            </p>
            <h2 className="mt-2 font-display text-4xl font-black uppercase leading-none text-site-fg sm:text-5xl">
              The series lineup
            </h2>
          </div>
          <Link
            to="/series"
            className="font-mono text-xs font-bold uppercase tracking-wider text-site-fg underline decoration-neutral-500 underline-offset-4 transition hover:text-site-muted"
          >
            All collections <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {SERIES_LIST.map((series, index) => (
            <Link
              key={series.slug}
              to={`/series/${series.slug}`}
              className="anime-series-card group relative min-h-[205px] overflow-hidden rounded-xl bg-neutral-900 sm:min-h-[235px]"
              style={{ animationDelay: `${index * 45}ms` }}
            >
              <ImageWithFallback
                src={series.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110 group-hover:rotate-1"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent transition group-hover:from-neutral-950/90" />
              <span className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full border border-white/30 bg-black/20 font-mono text-[0.65rem] text-white backdrop-blur">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="absolute inset-x-3 bottom-3">
                <h3 className="mt-1 font-display text-lg font-black uppercase leading-tight text-white sm:text-xl">
                  {series.name}
                </h3>
                <span className="mt-2 inline-block translate-y-2 font-mono text-[0.55rem] uppercase tracking-wider text-white/75 opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100">
                  Enter collection →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-site-card py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.25em] text-site-fg">
                Curated for your shelf
              </p>
              <h2 className="mt-2 font-display text-4xl font-black uppercase leading-none text-site-fg sm:text-5xl">
                Drop into the archive
              </h2>
            </div>
            <Link
              to="/shop"
              className="font-mono text-xs font-bold uppercase tracking-wider text-site-fg underline decoration-neutral-500 underline-offset-4 transition hover:text-site-muted"
            >
              Browse the archive <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div
            className="my-7 flex gap-2 overflow-x-auto pb-2"
            role="group"
            aria-label="Filter featured products by category"
          >
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                aria-pressed={activeCategory === category}
                className={`shrink-0 rounded-full border px-4 py-2 font-mono text-[0.65rem] uppercase tracking-wider transition ${
                  activeCategory === category
                    ? "border-neutral-950 bg-neutral-950 text-white"
                    : "border-site-border text-site-muted hover:border-neutral-950 hover:text-site-fg dark:hover:border-white"
                }`}
              >
                {category}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      <section className="relative isolate overflow-hidden bg-[#151515] px-4 py-16 text-white sm:px-8 lg:py-24">
        <div className="absolute -right-20 top-0 -z-10 h-80 w-80 rounded-full bg-white/10 blur-[90px]" />
        <div className="absolute -bottom-40 left-10 -z-10 h-96 w-96 rounded-full bg-neutral-400/10 blur-[90px]" />
        <div className="mx-auto grid max-w-7xl items-center gap-8 md:grid-cols-[1fr_auto]">
          <div>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.25em] text-neutral-200">
              The complete collection
            </p>
            <h2 className="mt-3 max-w-3xl font-display text-4xl font-black uppercase leading-[.95] sm:text-6xl">
              Build your own anime archive.
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-6 text-white/60">
              Explore every drop across apparel, figures, pins, and prints. Five
              original concept listings for each series.
            </p>
          </div>
          <Link
            to="/shop"
            className="inline-flex items-center justify-center rounded-lg bg-white px-7 py-4 font-display text-sm font-black uppercase tracking-widest text-neutral-950 transition hover:-translate-y-1 hover:bg-neutral-200"
          >
            Find your favorite{" "}
            <span className="ml-3 text-lg" aria-hidden="true">
              ↗
            </span>
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 text-center sm:px-8">
        <p className="font-mono text-[0.6rem] leading-5 text-site-muted">
          Series references link to official franchise or publisher sites.
          Collection preview photography via{" "}
          <a
            href="https://unsplash.com"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-site-fg"
          >
            Unsplash
          </a>{" "}
          under the{" "}
          <a
            href="https://unsplash.com/license"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-site-fg"
          >
            Unsplash License
          </a>
          . Product artwork and listing details are concept previews, not
          official licensed merchandise.
        </p>
      </section>
    </main>
  )
}

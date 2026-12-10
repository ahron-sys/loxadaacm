import { Link, useParams } from "react-router"

import ImageWithFallback from "../components/ImageWithFallback"

import ProductRating from "../components/ProductRating"

import {
  PRODUCTS,
  SERIES_LIST,
  SERIES_STORIES,
  getDefaultProductOption,
  hasAvailableStock,
} from "../data/products"

import { useCart } from "../store/cart"

import { useCurrency } from "../store/currency"

import { useToast } from "../store/toast"

export default function SeriesPage() {
  const { slug } = useParams<{ slug?: string }>()

  if (slug) {
    const series = SERIES_LIST.find((item) => item.slug === slug)

    const products = PRODUCTS.filter((product) => product.seriesSlug === slug)

    const story = SERIES_STORIES[slug]

    const seriesName =
      series?.name ?? products[0]?.series ?? slug.replace(/-/g, " ")

    const seriesIndex = SERIES_LIST.findIndex((item) => item.slug === slug)

    return (
      <main className="animate-page">
        <section className="relative isolate min-h-[420px] overflow-hidden bg-[#101010] text-white">
          {series && (
            <ImageWithFallback
              src={series.image}
              alt=""
              className="absolute inset-0 -z-10 h-full w-full object-cover opacity-40"
            />
          )}
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#101010] via-[#101010]/75 to-neutral-950/30" />
          <div className="mx-auto flex min-h-[420px] max-w-7xl flex-col justify-end px-4 py-12 sm:px-8 sm:py-16">
            <Link
              to="/series"
              className="mb-auto inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-white/65 transition hover:text-white"
            >
              <span aria-hidden="true">←</span> All series
            </Link>
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.25em] text-neutral-200">
              Collection {String(seriesIndex + 1).padStart(2, "0")} /{" "}
              {SERIES_LIST.length}
            </p>
            <h1 className="mt-3 max-w-5xl font-display text-5xl font-black uppercase leading-[.9] sm:text-7xl lg:text-8xl">
              {seriesName}
            </h1>
            <p className="mt-5 max-w-2xl text-sm leading-6 text-white/70 sm:text-base">
              {story?.story ?? "Explore this LOXADA A.C.M. series archive."}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <span className="rounded-full border border-white/20 bg-white/10 px-4 py-2 font-mono text-xs text-white/80">
                {products.length} concept pieces
              </span>
              {series?.officialUrl && (
                <a
                  href={series.officialUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-xs text-neutral-200 underline decoration-white/50 underline-offset-4 transition hover:text-white"
                >
                  Official series reference ↗
                </a>
              )}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8 lg:py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-site-fg">
                The collection
              </p>
              <h2 className="mt-2 font-display text-3xl font-black uppercase text-site-fg">
                Five ways to rep your world
              </h2>
            </div>
            <Link
              to="/shop"
              className="font-mono text-xs uppercase tracking-wider text-site-muted underline underline-offset-4 hover:text-site-fg"
            >
              Shop all series →
            </Link>
          </div>
          {products.length === 0 ? (
            <div className="rounded-2xl border border-site-border bg-site-card px-6 py-20 text-center">
              <p className="font-display text-3xl font-black uppercase text-site-fg">
                Collection not found
              </p>
              <Link
                to="/series"
                className="mt-5 inline-flex rounded-lg bg-neutral-950 px-5 py-3 font-mono text-xs uppercase tracking-wider text-white transition hover:bg-neutral-700"
              >
                Back to the lineup
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
              {products.map((product) => (
                <SeriesProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
          <div className="mt-12 flex flex-col gap-2 border-t border-site-border pt-5 text-xs text-site-muted sm:flex-row sm:items-center sm:justify-between">
            <p>
              LOXADA product concepts are unofficial and not licensed franchise
              merchandise.
            </p>
            <p>
              Preview photography via{" "}
              <a
                href="https://unsplash.com"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-site-fg"
              >
                Unsplash
              </a>{" "}
              ·{" "}
              <a
                href="https://unsplash.com/license"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-site-fg"
              >
                license
              </a>
            </p>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="animate-page">
      <section className="bg-[#101010] px-4 py-16 text-white sm:px-8 lg:py-20">
        <div className="mx-auto max-w-7xl">
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.25em] text-neutral-200">
            LOXADA A.C.M. / SERIES ARCHIVE
          </p>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-5">
            <div>
              <h1 className="font-display text-5xl font-black uppercase leading-none sm:text-7xl">
                Choose your world.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-6 text-white/60">
                Ten fan-favorite anime universes, each reimagined as a
                five-piece apparel and collectibles concept capsule.
              </p>
            </div>
            <p className="font-mono text-xs uppercase tracking-wider text-white/50">
              {SERIES_LIST.length} series{" "}
              <span className="mx-2 text-neutral-400">/</span> {PRODUCTS.length}{" "}
              products
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERIES_LIST.map((series, index) => (
            <Link
              key={series.slug}
              to={`/series/${series.slug}`}
              className="anime-series-card group relative min-h-[330px] overflow-hidden rounded-2xl bg-neutral-900 sm:min-h-[380px]"
              style={{ animationDelay: `${index * 45}ms` }}
            >
              <ImageWithFallback
                src={series.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent transition group-hover:from-neutral-950/90" />
              <div className="absolute left-5 top-5 flex items-center gap-2">
                <span className="rounded-full border border-white/30 bg-black/20 px-3 py-1 font-mono text-[0.6rem] uppercase tracking-wider text-white backdrop-blur">
                  Collection {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              <div className="absolute inset-x-5 bottom-5">
                <h2 className="max-w-md font-display text-3xl font-black uppercase leading-[.95] text-white sm:text-4xl">
                  {series.name}
                </h2>
                <p className="mt-3 font-mono text-xs text-white/60">
                  5 concept pieces{" "}
                  <span className="mx-2 text-neutral-300">·</span> Explore
                  collection <span aria-hidden="true">↗</span>
                </p>
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-center font-mono text-[0.6rem] leading-5 text-site-muted">
          Series references link to official franchise or publisher sources.
          Product imagery is illustrative editorial photography from{" "}
          <a
            href="https://unsplash.com/license"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-site-fg"
          >
            Unsplash
          </a>
          .
        </p>
      </section>
    </main>
  )
}

function SeriesProductCard({ product }: { product: typeof PRODUCTS[number] }) {
  const { addItem } = useCart()

  const { format } = useCurrency()

  const { add: addToast } = useToast()

  const option = getDefaultProductOption(product)

  const available = hasAvailableStock(product, option)

  return (
    <article className="anime-product-card group">
      <div className="relative overflow-hidden rounded-xl bg-site-card">
        <Link to={`/product/${product.id}`} aria-label={`View ${product.name}`}>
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
          disabled={!available}
          onClick={() => {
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
          {available ? `Quick add · ${format(product.price)}` : "Out of stock"}
        </button>
      </div>
      <p className="mt-3 font-mono text-[0.62rem] uppercase tracking-wider text-site-muted">
        {product.category}
      </p>
      <div className="mt-1 flex items-start justify-between gap-3">
        <Link
          to={`/product/${product.id}`}
          className="font-display text-lg font-bold leading-tight text-site-fg transition-colors hover:text-site-muted"
        >
          {product.name}
        </Link>
        <span className="whitespace-nowrap pt-1 font-mono text-xs font-bold text-site-fg">
          {format(product.price)}
        </span>
      </div>
      <div className="mt-2">
        <ProductRating productId={product.id} />
      </div>
    </article>
  )
}

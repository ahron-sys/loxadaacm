import { Link } from "react-router"
import { SERIES_LIST, PRODUCTS } from "../data/products"
import ImageWithFallback from "./ImageWithFallback"
import { useCurrency } from "../store/currency"

interface MegaMenuProps {
  onClose: () => void
}

export default function MegaMenu({ onClose }: MegaMenuProps) {
  const { format } = useCurrency()
  const newProducts = [...PRODUCTS.filter((p) => p.tag === "NEW")].slice(0, 3)
  const limitedProducts = PRODUCTS.filter((p) => p.tag === "LIMITED").slice(
    0,
    2,
  )
  const featured = [...newProducts, ...limitedProducts].slice(0, 3)

  return (
    <div
      id="series-mega-menu"
      className="absolute left-0 right-0 top-full z-30 max-h-[calc(100dvh-7rem)] overflow-y-auto border-b border-site-border bg-site-bg shadow-2xl animate-slide-in-top"
    >
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="grid gap-8 md:grid-cols-12">
          <section
            className="md:col-span-6"
            aria-labelledby="series-archive-heading"
          >
            <p
              id="series-archive-heading"
              className="mb-4 font-mono text-xs tracking-[0.3em] text-site-muted"
            >
              COLLECTION ARCHIVE
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {SERIES_LIST.map((series) => {
                const count = PRODUCTS.filter(
                  (p) => p.seriesSlug === series.slug,
                ).length
                return (
                  <Link
                    key={series.slug}
                    to={`/series/${series.slug}`}
                    onClick={onClose}
                    className="group relative h-28 overflow-hidden bg-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:h-32"
                  >
                    <ImageWithFallback
                      src={series.image}
                      alt={series.name}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/5 transition-colors group-hover:from-black/80" />
                    <div className="absolute inset-0 flex flex-col justify-end p-3">
                      <p className="font-display text-xs font-black uppercase leading-tight text-white">
                        {series.name}
                      </p>
                      <p className="mt-1 font-mono text-[0.65rem] text-white/75">
                        {count} {count === 1 ? "piece" : "pieces"}
                      </p>
                    </div>
                  </Link>
                )
              })}
            </div>
            <Link
              to="/series"
              onClick={onClose}
              className="mt-4 inline-flex min-h-10 items-center font-mono text-xs text-site-muted underline underline-offset-4 transition-colors hover:text-site-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Browse all {SERIES_LIST.length} series →
            </Link>
          </section>

          <section
            className="md:col-span-4"
            aria-labelledby="featured-now-heading"
          >
            <p
              id="featured-now-heading"
              className="mb-4 font-mono text-xs tracking-[0.3em] text-site-muted"
            >
              FEATURED NOW
            </p>
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-1">
              {featured.map((p) => (
                <Link
                  key={p.id}
                  to={`/product/${p.id}`}
                  onClick={onClose}
                  className="group flex min-w-0 gap-3 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
                >
                  <div className="h-20 w-16 shrink-0 overflow-hidden bg-site-card">
                    <ImageWithFallback
                      src={p.images[0]}
                      alt={p.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate font-mono text-xs text-site-muted">
                      {p.series}
                    </p>
                    <p className="line-clamp-2 font-display text-sm font-bold uppercase leading-tight text-site-fg group-hover:underline">
                      {p.name}
                    </p>
                    <p className="font-mono text-xs text-site-muted mt-0.5">
                      {format(p.price)}
                    </p>
                  </div>
                  {p.tag && (
                    <span className="font-mono text-xs self-start bg-black dark:bg-white text-white dark:text-black px-1.5 py-0.5 flex-shrink-0">
                      {p.tag}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </section>

          <section
            className="md:col-span-2"
            aria-labelledby="quick-links-heading"
          >
            <p
              id="quick-links-heading"
              className="mb-4 font-mono text-xs tracking-[0.3em] text-site-muted"
            >
              QUICK LINKS
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 md:grid-cols-1">
              {[
                { to: "/shop", label: "Shop All" },
                { to: "/shop?tag=NEW", label: "New Arrivals" },
                { to: "/shop?tag=LIMITED", label: "Limited Drops" },
                { to: "/shop?department=Apparel", label: "Apparel" },
                { to: "/shop?department=Merchandise", label: "Merchandise" },
                { to: "/wishlist", label: "Wishlist" },
              ].map(({ to, label }) => (
                <Link
                  key={to}
                  to={to}
                  onClick={onClose}
                  className="flex min-h-9 items-center font-display text-sm font-bold uppercase text-site-fg transition-colors hover:text-site-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  {label}
                </Link>
              ))}
            </div>

            {/* Promo card */}
            <div className="mt-5 border border-site-border bg-black p-4 text-white">
              <p className="mb-1 font-mono text-xs text-gray-400">
                FREE SHIPPING
              </p>
              <p className="font-display text-sm font-bold uppercase leading-tight">
                On orders over {format(3000)}
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

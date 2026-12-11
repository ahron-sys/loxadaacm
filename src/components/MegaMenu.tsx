import { Link } from "react-router"
import { SERIES_LIST, PRODUCTS } from "../data/products"
import ImageWithFallback from "./ImageWithFallback"
import { useCurrency } from "../store/currency"

interface MegaMenuProps {
  onClose: () => void
}

export default function MegaMenu({ onClose }: MegaMenuProps) {
  const { format } = useCurrency()
  const previewProducts = PRODUCTS.filter((p) => p.isPlaceholder).slice(0, 3)
  const newProducts = [
    ...previewProducts,
    ...PRODUCTS.filter((p) => p.tag === "NEW"),
  ].slice(0, 3)
  const limitedProducts = PRODUCTS.filter((p) => p.tag === "LIMITED").slice(
    0,
    2,
  )
  const featured = [...newProducts, ...limitedProducts].slice(0, 3)

  return (
    <div
      className="absolute top-full left-0 right-0 bg-site-bg border-b border-site-border shadow-2xl z-30 animate-slide-in-top"
      onMouseLeave={onClose}
    >
      <div className="max-w-7xl mx-auto px-8 py-8">
        <div className="grid grid-cols-12 gap-8">
          {/* Series grid — 6 cols */}
          <div className="col-span-6">
            <p className="font-mono text-xs tracking-[0.3em] text-site-muted mb-4">
              COLLECTION ARCHIVE
            </p>
            <div className="grid grid-cols-4 gap-2">
              {SERIES_LIST.map((series) => {
                const count = PRODUCTS.filter(
                  (p) => p.seriesSlug === series.slug,
                ).length
                return (
                  <Link
                    key={series.slug}
                    to={`/series/${series.slug}`}
                    onClick={onClose}
                    className="group relative overflow-hidden"
                    style={{ height: 100 }}
                  >
                    <ImageWithFallback
                      src={series.image}
                      alt={series.name}
                      className="absolute inset-0 w-full h-full object-cover grayscale group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                    />
                    <div className="absolute inset-0 bg-black/55 group-hover:bg-black/35 transition-colors" />
                    <div className="absolute inset-0 p-2 flex flex-col justify-end">
                      <p className="font-display font-black uppercase text-white text-xs leading-tight">
                        {series.name}
                      </p>
                      <p className="font-mono text-white/50 text-xs">
                        {count}pc
                      </p>
                    </div>
                  </Link>
                )
              })}
            </div>
            <Link
              to="/series"
              onClick={onClose}
              className="inline-block mt-4 font-mono text-xs text-site-muted hover:text-site-fg underline underline-offset-4 transition-colors"
            >
              All {SERIES_LIST.length} series →
            </Link>
          </div>

          {/* Featured products — 4 cols */}
          <div className="col-span-4">
            <p className="font-mono text-xs tracking-[0.3em] text-site-muted mb-4">
              FEATURED NOW
            </p>
            <div className="flex flex-col gap-3">
              {featured.map((p) => (
                <Link
                  key={p.id}
                  to={`/product/${p.id}`}
                  onClick={onClose}
                  className="flex gap-3 group"
                >
                  <div className="w-14 h-16 flex-shrink-0 overflow-hidden bg-site-card">
                    <ImageWithFallback
                      src={p.images[0]}
                      alt={p.name}
                      className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-300"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-mono text-xs text-site-muted">
                      {p.series}
                    </p>
                    <p className="font-display font-bold uppercase text-sm leading-tight group-hover:underline text-site-fg">
                      {p.name}
                    </p>
                    <p className="font-mono text-xs text-site-muted mt-0.5">
                      {p.isPlaceholder ? "DETAILS SOON" : format(p.price)}
                    </p>
                  </div>
                  {p.tag && (
                    <span className="font-mono text-xs self-start bg-black dark:bg-white text-white dark:text-black px-1.5 py-0.5 flex-shrink-0">
                      {p.isPlaceholder ? "DETAILS SOON" : p.tag}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          </div>

          {/* Quick links — 2 cols */}
          <div className="col-span-2">
            <p className="font-mono text-xs tracking-[0.3em] text-site-muted mb-4">
              QUICK LINKS
            </p>
            <div className="flex flex-col gap-2">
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
                  className="font-display font-bold uppercase text-sm text-site-fg hover:text-site-muted transition-colors"
                >
                  {label}
                </Link>
              ))}
            </div>

            {/* Promo card */}
            <div className="mt-5 p-4 bg-black text-white">
              <p className="font-mono text-xs text-gray-400 mb-1">
                FREE SHIPPING
              </p>
              <p className="font-display font-bold uppercase text-sm leading-tight">
                On orders over {format(3000)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

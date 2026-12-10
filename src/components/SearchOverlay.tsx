import { useState, useEffect, useRef } from "react"
import { Link, useNavigate } from "react-router"
import { PRODUCTS } from "../data/products"
import ImageWithFallback from "./ImageWithFallback"
import { useCurrency } from "../store/currency"

interface SearchOverlayProps {
  onClose: () => void
}

export default function SearchOverlay({ onClose }: SearchOverlayProps) {
  const [query, setQuery] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const { format } = useCurrency()

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const results =
    query.trim().length > 1
      ? PRODUCTS.filter((p) => {
          const q = query.toLowerCase()
          return (
            p.name.toLowerCase().includes(q) ||
            p.series.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)
          )
        }).slice(0, 6)
      : []

  const trending = PRODUCTS.filter((p) => p.tag === "NEW").slice(0, 4)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (query.trim()) {
      navigate(`/shop?q=${encodeURIComponent(query.trim())}`)
      onClose()
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Product search"
      className="fixed inset-0 z-50 flex flex-col"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-md" />

      {/* Panel */}
      <div
        className="relative bg-site-bg border-b border-site-border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Input row */}
        <form
          onSubmit={handleSubmit}
          className="max-w-3xl mx-auto px-4 sm:px-8 flex items-center gap-4 py-5"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            className="text-gray-400 flex-shrink-0"
          >
            <circle
              cx="8.5"
              cy="8.5"
              r="6"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <path
              d="M14 14L18 18"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products, series, categories…"
            className="flex-1 font-display text-2xl font-bold uppercase bg-transparent focus:outline-none placeholder:text-gray-300 dark:placeholder:text-gray-600 text-site-fg"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="font-mono text-sm text-gray-400 hover:text-site-fg transition-colors"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-xs text-gray-400 hover:text-site-fg transition-colors ml-2"
          >
            ESC
          </button>
        </form>

        {/* Results */}
        <div className="max-w-3xl mx-auto px-4 sm:px-8 pb-6">
          {results.length > 0 ? (
            <>
              <p className="font-mono text-xs text-gray-400 mb-4">
                {results.length} result{results.length !== 1 ? "s" : ""} for "
                {query}"
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {results.map((p) => (
                  <Link
                    key={p.id}
                    to={`/product/${p.id}`}
                    onClick={onClose}
                    className="flex gap-4 p-3 border border-site-border hover:border-black dark:hover:border-white transition-colors group"
                  >
                    <div className="w-14 h-16 flex-shrink-0 overflow-hidden bg-gray-100 dark:bg-gray-800">
                      <ImageWithFallback
                        src={p.images[0]}
                        alt={p.name}
                        className="w-full h-full object-cover grayscale"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-mono text-xs text-gray-400">
                        {p.series}
                      </p>
                      <p className="font-display font-bold uppercase text-sm leading-tight group-hover:underline">
                        {p.name}
                      </p>
                      <p className="font-mono text-xs mt-1">
                        {p.isPlaceholder ? "DETAILS SOON" : format(p.price)}
                      </p>
                    </div>
                    {p.tag && (
                      <span className="font-mono text-xs bg-black text-white dark:bg-white dark:text-black self-start px-1.5 py-0.5">
                        {p.isPlaceholder ? "DETAILS SOON" : p.tag}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
              <button
                onClick={() => {
                  navigate(`/shop?q=${encodeURIComponent(query.trim())}`)
                  onClose()
                }}
                className="mt-4 font-mono text-xs text-gray-500 hover:text-site-fg underline transition-colors"
              >
                See all results for "{query}" →
              </button>
            </>
          ) : query.length > 1 ? (
            <p className="font-mono text-xs text-gray-400 py-4">
              No results for "{query}" — try a different search.
            </p>
          ) : (
            <>
              <p className="font-mono text-xs text-gray-400 mb-3">
                TRENDING NOW
              </p>
              <div className="flex gap-2 flex-wrap">
                {trending.map((p) => (
                  <Link
                    key={p.id}
                    to={`/product/${p.id}`}
                    onClick={onClose}
                    className="flex items-center gap-2 border border-site-border px-3 py-2 hover:border-black dark:hover:border-white transition-colors group"
                  >
                    <div className="w-8 h-8 overflow-hidden bg-gray-100 dark:bg-gray-800 flex-shrink-0">
                      <ImageWithFallback
                        src={p.images[0]}
                        alt={p.name}
                        className="w-full h-full object-cover grayscale"
                      />
                    </div>
                    <span className="font-display font-bold uppercase text-xs">
                      {p.name}
                    </span>
                  </Link>
                ))}
              </div>
              <div className="flex gap-4 mt-4 flex-wrap">
                {[
                  "Hoodies",
                  "Jackets",
                  "T-Shirts",
                  "Knitwear",
                  "Bottoms",
                  "Accessories",
                  "Figurines",
                  "Collectibles",
                  "Home & Print",
                ].map((cat) => (
                  <Link
                    key={cat}
                    to={`/shop?category=${cat}`}
                    onClick={onClose}
                    className="font-mono text-xs text-gray-500 hover:text-site-fg underline transition-colors"
                  >
                    {cat}
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

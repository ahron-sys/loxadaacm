import { useState, useEffect, useRef, useMemo } from "react"
import { Link, useSearchParams } from "react-router"
import {
  PRODUCTS,
  CATEGORIES,
  SERIES_LIST,
  getDefaultProductOption,
  hasAvailableStock,
} from "../data/products"
import { useCart } from "../store/cart"
import { useWishlist } from "../store/wishlist"
import { useToast } from "../store/toast"
import { useCurrency } from "../store/currency"
import ProductRating from "../components/ProductRating"
import ImageWithFallback from "../components/ImageWithFallback"
import type { Audience, Category, Product, Size } from "../data/products"

type AudienceFilter = "All" | Audience
type DepartmentFilter = "All" | "Apparel" | "Merchandise"

function SkeletonCard() {
  return (
    <div className="animate-pulse">
      <div className="skeleton mb-3" style={{ height: 340 }} />
      <div className="skeleton h-3 w-24 mb-2" />
      <div className="skeleton h-4 w-36" />
    </div>
  )
}

function WishBtn({ productId }: { productId: number }) {
  const { toggle, has } = useWishlist()
  const { add: addToast } = useToast()
  const inWish = has(productId)
  const [anim, setAnim] = useState(false)
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const wasIn = has(productId)
    toggle(productId)
    addToast({
      type: "wishlist",
      title: wasIn ? "Removed from wishlist" : "Added to wishlist",
    })
    setAnim(true)
    setTimeout(() => setAnim(false), 400)
  }
  return (
    <button
      onClick={handleClick}
      className={`absolute top-3 right-3 z-10 w-8 h-8 bg-site-bg border border-site-border flex items-center justify-center transition-all hover:scale-110 ${
        anim ? "animate-heart-pop" : ""
      }`}
      aria-label={inWish ? "Remove from wishlist" : "Add to wishlist"}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill={inWish ? "currentColor" : "none"}
        className="text-site-fg"
      >
        <path
          d="M7 11C7 11 1.5 7.8 1.5 4.8C1.5 3.2 2.9 2 4.5 2C5.4 2 6.2 2.4 7 3.1C7.8 2.4 8.6 2 9.5 2C11.1 2 12.5 3.2 12.5 4.8C12.5 7.8 7 11 7 11Z"
          stroke="currentColor"
          strokeWidth="1.2"
        />
      </svg>
    </button>
  )
}

function ProductCard({ product }: { product: Product }) {
  const { addItem } = useCart()
  const { add: addToast } = useToast()
  const { format } = useCurrency()
  const [selectedSize, setSelectedSize] = useState<Size | null>(null)
  const [added, setAdded] = useState(false)

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const size = selectedSize || getDefaultProductOption(product)
    if (!addItem(product, size)) return
    setAdded(true)
    addToast({
      type: "success",
      title: "Added to bag",
      body: `${product.name} · ${size}`,
      image: product.images[0],
    })
    setTimeout(() => setAdded(false), 1500)
  }
  const addSize = selectedSize || getDefaultProductOption(product)
  const canAdd = hasAvailableStock(product, addSize)

  return (
    <div className="group relative">
      <WishBtn productId={product.id} />
      <div className="perspective-1000 mb-3">
        <div className="product-card-inner relative" style={{ height: 340 }}>
          {/* Front */}
          <div className="card-face absolute inset-0 overflow-hidden bg-site-card">
            <Link
              to={`/product/${product.id}`}
              aria-label={`View ${product.name} product preview`}
              className="absolute inset-0 block"
            >
              <ImageWithFallback
                src={product.images[0]}
                alt={product.name}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
            </Link>
            {product.tag && (
              <div className="absolute top-3 left-3 bg-black dark:bg-white text-white dark:text-black font-mono text-xs px-2 py-0.5">
                {product.isPlaceholder ? "DETAILS SOON" : product.tag}
              </div>
            )}
            {product.isPlaceholder && (
              <div className="pointer-events-none absolute inset-x-3 bottom-3 border border-white/40 bg-black/70 p-3 text-white backdrop-blur-sm">
                <p className="font-mono text-[0.6rem] uppercase tracking-[0.18em] text-white/60">
                  Catalog slot
                </p>
                <p className="mt-1 font-display text-lg font-bold uppercase">
                  Product details coming soon
                </p>
              </div>
            )}
          </div>
          {/* Back */}
          <div className="card-face card-back absolute inset-0 flex flex-col justify-between border border-site-border bg-site-bg p-5 text-site-fg">
            <Link
              to={`/product/${product.id}`}
              aria-label={`View ${product.name} details`}
              className="mb-auto block rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-site-fg"
            >
              <p className="mb-1 font-mono text-xs text-site-muted">
                {product.series}
              </p>
              <h3 className="mb-2 font-display text-xl font-bold uppercase leading-tight">
                {product.name}
              </h3>
              <p className="line-clamp-3 text-sm leading-relaxed text-site-muted">
                {product.description}
              </p>
            </Link>
            <div>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {product.sizes.map((s) => {
                  const qty = product.stock[s]
                  const oos = qty === 0
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={oos}
                      onClick={(e) => {
                        e.preventDefault()
                        setSelectedSize(s)
                      }}
                      className={`border px-2.5 py-1.5 font-mono text-xs transition-colors ${
                        oos
                          ? "cursor-not-allowed border-site-border text-site-muted line-through"
                          : addSize === s
                            ? "border-site-fg bg-site-fg text-site-bg"
                            : "border-site-border text-site-muted hover:border-site-fg hover:text-site-fg"
                      }`}
                    >
                      {s}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                disabled={!canAdd}
                onClick={handleAdd}
                className="w-full bg-site-fg py-3 font-display text-xs font-bold uppercase tracking-widest text-site-bg transition-opacity hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-site-fg disabled:cursor-not-allowed disabled:opacity-50"
              >
                {added
                  ? "— ADDED —"
                  : canAdd
                    ? `ADD TO BAG · ${format(product.price)}`
                    : product.isPlaceholder
                      ? "DETAILS COMING SOON"
                      : "OUT OF STOCK"}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="product-card-mobile-controls mt-3">
        <p className="mb-2 font-mono text-[0.65rem] uppercase tracking-widest text-site-muted">
          Choose {product.optionLabel?.toLowerCase() ?? "option"}
        </p>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {product.sizes.map((size) => {
            const outOfStock = (product.stock[size] ?? 0) <= 0
            return (
              <button
                key={size}
                type="button"
                disabled={outOfStock}
                aria-pressed={addSize === size}
                onClick={() => setSelectedSize(size)}
                className={`min-h-10 border px-3 font-mono text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  addSize === size
                    ? "border-site-fg bg-site-fg text-site-bg"
                    : "border-site-border text-site-fg"
                }`}
              >
                {size}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          disabled={!canAdd}
          onClick={handleAdd}
          className="min-h-11 w-full bg-site-fg px-4 font-display text-xs font-bold uppercase tracking-widest text-site-bg transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
        >
          {added
            ? "Added to bag"
            : canAdd
              ? `Quick add · ${format(product.price)}`
              : "Out of stock"}
        </button>
      </div>
      <div className="flex justify-between items-start">
        <div>
          <p className="font-mono text-xs text-site-muted">
            {product.series} ·{" "}
            {product.department === "Merchandise"
              ? product.category
              : product.audience.join(" / ")}
          </p>
          <Link to={`/product/${product.id}`}>
            <h3 className="font-display text-base font-bold uppercase leading-tight hover:underline text-site-fg">
              {product.name}
            </h3>
          </Link>
          <div className="mt-1">
            <ProductRating productId={product.id} />
          </div>
        </div>
        <span className="font-mono text-sm font-bold ml-2 flex-shrink-0 text-site-fg">
          {product.isPlaceholder ? "DETAILS SOON" : format(product.price)}
        </span>
      </div>
    </div>
  )
}

export default function Shop() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { format } = useCurrency()
  const [loading, setLoading] = useState(true)

  const getParam = (key: string, fallback = "") =>
    searchParams.get(key) || fallback

  const [activeCategory, setActiveCategory] = useState<Category>(() => {
    const c = getParam("category") as Category
    return CATEGORIES.includes(c) ? c : "All"
  })
  const [activeSeries, setActiveSeries] = useState(() => {
    const series = getParam("series")
    return SERIES_LIST.some((item) => item.slug === series) ? series : ""
  })
  const [sortBy, setSortBy] =
    useState<"featured" | "price-asc" | "price-desc" | "new">(
      getParam(
        "sort",
        "featured",
      ) as "featured" | "price-asc" | "price-desc" | "new",
    )
  const [priceMax, setPriceMax] = useState(() =>
    Number(getParam("max", "5999")),
  )
  const [query, setQuery] = useState(() => getParam("q"))
  const [filterTag, setFilterTag] = useState(() => getParam("tag"))
  const [audience, setAudience] = useState<AudienceFilter>(() => {
    const value = getParam("audience")
    return value === "Men" || value === "Women" ? value : "All"
  })
  const [department, setDepartment] = useState<DepartmentFilter>(() => {
    const value = getParam("department")
    return value === "Apparel" || value === "Merchandise" ? value : "All"
  })
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid")
  const categoryScrollRef = useRef<HTMLDivElement>(null)
  const [categoryScroll, setCategoryScroll] = useState({ value: 0, max: 0 })

  // Simulate skeleton for initial load
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 600)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    const q = getParam("q")
    const tag = getParam("tag")
    const cat = getParam("category") as Category
    const series = getParam("series")
    const sort = getParam("sort", "featured")
    const max = Number(getParam("max", "5999"))
    const nextAudience = getParam("audience")
    const nextDepartment = getParam("department")
    setQuery(q)
    setFilterTag(tag)
    setAudience(
      nextAudience === "Men" || nextAudience === "Women" ? nextAudience : "All",
    )
    setDepartment(
      nextDepartment === "Apparel" || nextDepartment === "Merchandise"
        ? nextDepartment
        : "All",
    )
    setActiveSeries(
      SERIES_LIST.some((item) => item.slug === series) ? series : "",
    )
    setActiveCategory(CATEGORIES.includes(cat) ? cat : "All")
    setSortBy(sort as "featured" | "price-asc" | "price-desc" | "new")
    setPriceMax(max)
    setLoading(true)
    const t = setTimeout(() => setLoading(false), 400)
    return () => clearTimeout(t)
  }, [searchParams])

  useEffect(() => {
    const scroller = categoryScrollRef.current
    if (!scroller) return
    const updateSlider = () => {
      const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth)
      setCategoryScroll({ value: Math.min(scroller.scrollLeft, max), max })
    }
    updateSlider()
    const observer = new ResizeObserver(updateSlider)
    observer.observe(scroller)
    window.addEventListener("resize", updateSlider)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", updateSlider)
    }
  }, [])

  const productsBeforeCategory = useMemo(
    () =>
      PRODUCTS.filter(
        (p) =>
          department === "All" || (p.department ?? "Apparel") === department,
      )
        .filter((p) => !activeSeries || p.seriesSlug === activeSeries)
        .filter((p) => audience === "All" || p.audience.includes(audience))
        .filter((p) => p.price <= priceMax)
        .filter((p) => !filterTag || p.tag === filterTag)
        .filter((p) => {
          if (!query) return true
          const q = query.toLowerCase()
          return (
            p.name.toLowerCase().includes(q) ||
            p.series.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)
          )
        }),
    [department, activeSeries, audience, priceMax, filterTag, query],
  )

  const categoryOptions = useMemo(
    () =>
      CATEGORIES.map((category) => ({
        category,
        count:
          category === "All"
            ? productsBeforeCategory.length
            : productsBeforeCategory.filter(
                (product) => product.category === category,
              ).length,
      })).filter((option) => option.category === "All" || option.count > 0),
    [productsBeforeCategory],
  )

  useEffect(() => {
    if (
      activeCategory !== "All" &&
      !productsBeforeCategory.some(
        (product) => product.category === activeCategory,
      )
    ) {
      setActiveCategory("All")
    }
  }, [activeCategory, productsBeforeCategory])

  const filtered = productsBeforeCategory
    .filter((p) => activeCategory === "All" || p.category === activeCategory)
    .sort((a, b) => {
      if (sortBy === "price-asc") return a.price - b.price
      if (sortBy === "price-desc") return b.price - a.price
      if (sortBy === "new") {
        const score = (tag: string | undefined) =>
          tag === "PLACEHOLDER" ? 2 : tag === "NEW" ? 1 : 0
        return score(b.tag) - score(a.tag)
      }
      return 0
    })

  const clearFilters = () => {
    setActiveCategory("All")
    setActiveSeries("")
    setSortBy("featured")
    setPriceMax(200)
    setQuery("")
    setFilterTag("")
    setAudience("All")
    setDepartment("All")
    setSearchParams({})
  }

  const hasFilters =
    activeCategory !== "All" ||
    activeSeries !== "" ||
    audience !== "All" ||
    department !== "All" ||
    priceMax < 5999 ||
    query ||
    filterTag

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 animate-page">
      {/* Header */}
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs tracking-[0.3em] text-site-muted mb-1">
              THE COLLECTION
            </p>
            <h1 className="font-display font-black uppercase text-5xl sm:text-6xl leading-none text-site-fg">
              {query
                ? `"${query}"`
                : filterTag
                  ? `${filterTag} Items`
                  : audience !== "All"
                    ? `${audience}'s Collection`
                    : department === "Merchandise"
                      ? "Merchandise"
                      : department === "Apparel"
                        ? "Clothing"
                        : activeCategory === "All"
                          ? "Shop All"
                          : activeCategory}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {/* View toggle */}
            <div
              className="hidden border border-site-border sm:flex"
              role="group"
              aria-label="Product view"
            >
              <button
                onClick={() => setViewMode("grid")}
                className={`px-3 py-2 transition-colors ${
                  viewMode === "grid"
                    ? "bg-site-fg text-site-bg"
                    : "text-site-fg hover:bg-site-overlay"
                }`}
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <rect x="0" y="0" width="6" height="6" fill="currentColor" />
                  <rect x="8" y="0" width="6" height="6" fill="currentColor" />
                  <rect x="0" y="8" width="6" height="6" fill="currentColor" />
                  <rect x="8" y="8" width="6" height="6" fill="currentColor" />
                </svg>
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`border-l border-site-border px-3 py-2 transition-colors ${
                  viewMode === "list"
                    ? "bg-site-fg text-site-bg"
                    : "text-site-fg hover:bg-site-overlay"
                }`}
                aria-label="List view"
                aria-pressed={viewMode === "list"}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <rect x="0" y="1" width="14" height="2" fill="currentColor" />
                  <rect x="0" y="6" width="14" height="2" fill="currentColor" />
                  <rect
                    x="0"
                    y="11"
                    width="14"
                    height="2"
                    fill="currentColor"
                  />
                </svg>
              </button>
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="font-mono text-xs border border-site-border bg-site-bg text-site-fg px-3 py-2 focus:outline-none focus:border-site-fg cursor-pointer"
            >
              <option value="featured">Featured</option>
              <option value="new">New First</option>
              <option value="price-asc">Price: Low → High</option>
              <option value="price-desc">Price: High → Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Department filter */}
      <div className="mb-3 grid grid-cols-3 border border-site-border">
        {(["All", "Apparel", "Merchandise"] as DepartmentFilter[]).map(
          (option) => (
            <button
              key={option}
              onClick={() => {
                setDepartment(option)
                if (option === "Merchandise") setAudience("All")
                setActiveCategory("All")
              }}
              className={`py-3 font-display text-sm font-bold uppercase tracking-[0.16em] transition-colors ${
                department === option
                  ? "bg-site-fg text-site-bg"
                  : "text-site-muted hover:bg-site-overlay hover:text-site-fg"
              }`}
            >
              {option === "All"
                ? "All products"
                : option === "Apparel"
                  ? "Clothing"
                  : "Merchandise"}
              <span className="ml-2 font-mono text-[0.6rem] font-normal opacity-50">
                {option === "All"
                  ? PRODUCTS.length
                  : PRODUCTS.filter(
                      (product) => (product.department ?? "Apparel") === option,
                    ).length}
              </span>
            </button>
          ),
        )}
      </div>

      {/* Audience collection filter */}
      {department !== "Merchandise" && (
        <div className="mb-5 grid grid-cols-3 border border-site-border">
          {(["All", "Men", "Women"] as AudienceFilter[]).map((option) => (
            <button
              key={option}
              onClick={() => {
                setAudience(option)
                if (option !== "All") setDepartment("Apparel")
              }}
              className={`py-3 font-display text-sm font-bold uppercase tracking-[0.16em] transition-colors ${
                audience === option
                  ? "bg-site-fg text-site-bg"
                  : "text-site-muted hover:bg-site-overlay hover:text-site-fg"
              }`}
            >
              {option === "All" ? "All fits" : option}
              <span className="ml-2 font-mono text-[0.6rem] font-normal opacity-50">
                {option === "All"
                  ? PRODUCTS.length
                  : PRODUCTS.filter((product) =>
                      product.audience.includes(option),
                    ).length}
              </span>
            </button>
          ))}
        </div>
      )}

      <label className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <span className="font-mono text-xs uppercase tracking-widest text-site-muted">
          Anime series
        </span>
        <select
          value={activeSeries}
          onChange={(event) => setActiveSeries(event.target.value)}
          className="w-full border border-site-border bg-site-bg px-3 py-3 font-mono text-xs text-site-fg focus:border-site-fg focus:outline-none sm:max-w-sm"
        >
          <option value="">All series</option>
          {SERIES_LIST.map((series) => (
            <option key={series.slug} value={series.slug}>
              {series.name} (
              {
                PRODUCTS.filter((product) => product.seriesSlug === series.slug)
                  .length
              }
              )
            </option>
          ))}
        </select>
      </label>

      {/* Category + price filters */}
      <div className="flex flex-col gap-5 mb-6 pb-6 border-b border-site-border">
        <div className="min-w-0 flex-1">
          <div
            ref={categoryScrollRef}
            onScroll={(event) => {
              const scroller = event.currentTarget
              setCategoryScroll({
                value: scroller.scrollLeft,
                max: Math.max(0, scroller.scrollWidth - scroller.clientWidth),
              })
            }}
            className="flex snap-x scroll-px-4 gap-0 overflow-x-auto overscroll-x-contain"
          >
            {categoryOptions.map(({ category, count }) => (
              <button
                key={category}
                onClick={(event) => {
                  setActiveCategory(category)
                  setFilterTag("")
                  const target = event.currentTarget
                  window.requestAnimationFrame(() => {
                    target.scrollIntoView({
                      behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)",
                      ).matches
                        ? "auto"
                        : "smooth",
                      block: "nearest",
                      inline: "center",
                    })
                  })
                }}
                aria-pressed={activeCategory === category && !filterTag}
                className={`interactive-highlight min-h-11 snap-start touch-manipulation px-4 py-2.5 font-display font-bold uppercase text-xs tracking-widest whitespace-nowrap border-b-2 transition-colors ${
                  activeCategory === category && !filterTag
                    ? "text-site-fg border-site-fg"
                    : "text-site-muted border-transparent hover:text-site-fg"
                }`}
              >
                {category}
                <span className="font-mono font-normal ml-1 opacity-40 text-xs">
                  ({count})
                </span>
              </button>
            ))}
          </div>
          {categoryScroll.max > 0 && (
            <div className="mt-2 flex items-center gap-3 px-1">
              <span className="font-mono text-[0.55rem] uppercase tracking-widest text-site-muted">
                Browse
              </span>
              <input
                type="range"
                min={0}
                max={categoryScroll.max}
                step={1}
                value={categoryScroll.value}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  categoryScrollRef.current?.scrollTo({
                    left: value,
                    behavior: "auto",
                  })
                  setCategoryScroll((current) => ({ ...current, value }))
                }}
                className="category-scroll-range w-full"
                aria-label="Scroll product categories"
              />
            </div>
          )}
        </div>
        <div className="relative z-10 flex flex-shrink-0 items-center justify-end gap-3 bg-site-bg">
          <span className="font-mono text-xs text-site-muted whitespace-nowrap">
            Max: {format(priceMax)}
          </span>
          <input
            type="range"
            min={599}
            max={5999}
            step={100}
            value={priceMax}
            onChange={(e) => setPriceMax(Number(e.target.value))}
            className="w-28"
          />
          {hasFilters && (
            <button
              onClick={clearFilters}
              className="font-mono text-xs text-site-muted hover:text-site-fg underline whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Active filter pills */}
      {(query ||
        filterTag ||
        audience !== "All" ||
        department !== "All" ||
        activeSeries ||
        activeCategory !== "All" ||
        priceMax < 5999) && (
        <div className="flex gap-2 mb-6 flex-wrap">
          {activeSeries && (
            <div className="flex items-center gap-1.5 border border-site-border px-3 py-1">
              <span className="font-mono text-xs text-site-fg">
                Series:{" "}
                {SERIES_LIST.find((series) => series.slug === activeSeries)
                  ?.name ?? activeSeries}
              </span>
              <button
                onClick={() => setActiveSeries("")}
                className="font-mono text-xs text-site-muted hover:text-site-fg"
                aria-label="Remove series filter"
              >
                ×
              </button>
            </div>
          )}
          {activeCategory !== "All" && (
            <div className="flex items-center gap-1.5 border border-site-border px-3 py-1">
              <span className="font-mono text-xs text-site-fg">
                Category: {activeCategory}
              </span>
              <button
                onClick={() => setActiveCategory("All")}
                className="font-mono text-xs text-site-muted hover:text-site-fg"
                aria-label="Remove category filter"
              >
                ×
              </button>
            </div>
          )}
          {priceMax < 5999 && (
            <div className="flex items-center gap-1.5 border border-site-border px-3 py-1">
              <span className="font-mono text-xs text-site-fg">
                Max price: {format(priceMax)}
              </span>
              <button
                onClick={() => setPriceMax(5999)}
                className="font-mono text-xs text-site-muted hover:text-site-fg"
                aria-label="Remove maximum price filter"
              >
                ×
              </button>
            </div>
          )}
          {query && (
            <div className="flex items-center gap-1.5 border border-site-border px-3 py-1">
              <span className="font-mono text-xs text-site-fg">
                Search: {query}
              </span>
              <button
                onClick={() => setQuery("")}
                className="font-mono text-xs text-site-muted hover:text-site-fg"
              >
                ×
              </button>
            </div>
          )}
          {filterTag && (
            <div className="flex items-center gap-1.5 border border-site-border px-3 py-1">
              <span className="font-mono text-xs text-site-fg">
                Tag: {filterTag}
              </span>
              <button
                onClick={() => setFilterTag("")}
                className="font-mono text-xs text-site-muted hover:text-site-fg"
              >
                ×
              </button>
            </div>
          )}
          {audience !== "All" && (
            <div className="flex items-center gap-1.5 border border-site-border px-3 py-1">
              <span className="font-mono text-xs text-site-fg">
                Collection: {audience}
              </span>
              <button
                onClick={() => setAudience("All")}
                className="font-mono text-xs text-site-muted hover:text-site-fg"
              >
                ×
              </button>
            </div>
          )}
          {department !== "All" && (
            <div className="flex items-center gap-1.5 border border-site-border px-3 py-1">
              <span className="font-mono text-xs text-site-fg">
                Department: {department === "Apparel" ? "Clothing" : department}
              </span>
              <button
                onClick={() => setDepartment("All")}
                className="font-mono text-xs text-site-muted hover:text-site-fg"
              >
                ×
              </button>
            </div>
          )}
        </div>
      )}

      <p className="font-mono text-xs text-site-muted mb-6">
        {loading
          ? "Loading…"
          : `${filtered.length} product${filtered.length !== 1 ? "s" : ""}`}
      </p>

      {/* Grid / List / Skeleton */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-32 text-center">
          <p className="font-display text-4xl uppercase text-site-muted font-black">
            No results
          </p>
          <p className="font-mono text-xs text-site-muted mt-3 mb-6">
            Try adjusting your filters
          </p>
          <button
            onClick={clearFilters}
            className="border border-site-fg font-display font-bold uppercase text-xs tracking-widest px-6 py-3 hover:bg-site-fg hover:text-site-bg transition-colors"
          >
            Clear Filters
          </button>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col divide-y divide-site-border">
          {filtered.map((product) => (
            <Link
              key={product.id}
              to={`/product/${product.id}`}
              className="group flex gap-6 py-5 hover:bg-site-overlay -mx-2 px-2 transition-colors"
            >
              <div className="w-24 h-28 flex-shrink-0 overflow-hidden bg-site-card relative">
                <ImageWithFallback
                  src={product.images[0]}
                  alt={product.name}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transition-transform duration-400 group-hover:scale-105"
                />
              </div>
              <div className="flex-1 flex flex-col justify-between py-1">
                <div>
                  <p className="font-mono text-xs text-site-muted">
                    {product.series} ·{" "}
                    {product.department === "Merchandise"
                      ? product.category
                      : product.audience.join(" / ")}
                  </p>
                  <h3 className="font-display font-bold uppercase text-xl leading-tight mt-0.5 text-site-fg">
                    {product.name}
                  </h3>
                  <div className="mt-1">
                    <ProductRating productId={product.id} />
                  </div>
                  <p className="text-sm text-site-muted mt-1.5 leading-relaxed line-clamp-2">
                    {product.description}
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  {product.sizes.map((s) => {
                    const qty = product.stock[s]
                    return (
                      <span
                        key={s}
                        className={`font-mono text-xs border px-2 py-0.5 border-site-border ${
                          qty === 0
                            ? "text-site-muted line-through opacity-40"
                            : "text-site-fg"
                        }`}
                      >
                        {s}
                      </span>
                    )
                  })}
                  {product.tag && (
                    <span className="font-mono text-xs bg-black dark:bg-white text-white dark:text-black px-2 py-0.5">
                      {product.isPlaceholder ? "DETAILS SOON" : product.tag}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end justify-between flex-shrink-0">
                <span className="font-mono font-bold text-lg text-site-fg">
                  {product.isPlaceholder
                    ? "DETAILS SOON"
                    : format(product.price)}
                </span>
                <div className="flex items-center gap-2">
                  <WishBtn productId={product.id} />
                  <span className="font-mono text-xs text-site-muted group-hover:text-site-fg transition-colors">
                    View →
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

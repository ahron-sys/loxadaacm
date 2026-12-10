import { useState, useRef, useEffect, useCallback } from "react"
import { useParams, Link, Navigate } from "react-router"
import {
  PRODUCTS,
  REVIEWS,
  SERIES_STORIES,
  getDefaultProductOption,
  hasAvailableStock,
} from "../data/products"
import { useCart } from "../store/cart"
import { useWishlist } from "../store/wishlist"
import { useRecentlyViewed } from "../store/recentlyViewed"
import { useToast } from "../store/toast"
import { useCurrency } from "../store/currency"
import ImageZoom from "../components/ImageZoom"
import ImageWithFallback from "../components/ImageWithFallback"
import SizeQuiz from "../components/SizeQuiz"
import type { Size } from "../data/products"

interface StarRatingProps {
  rating: number
  size?: number
}

function StarRating({ rating, size = 14 }: StarRatingProps) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          width={size}
          height={size}
          viewBox="0 0 14 14"
          fill={i <= rating ? "currentColor" : "none"}
          className={i <= rating ? "text-site-fg" : "text-site-border"}
        >
          <path
            d="M7 1L8.8 5.3H13.3L9.7 7.9L11.1 12.4L7 9.7L2.9 12.4L4.3 7.9L0.7 5.3H5.2L7 1Z"
            stroke="currentColor"
            strokeWidth="0.5"
          />
        </svg>
      ))}
    </div>
  )
}

function StockBadge({ qty }: { qty: number | undefined }) {
  if (qty === undefined) return null
  if (qty === 0)
    return <span className="font-mono text-xs text-red-500">Out of stock</span>
  if (qty <= 3)
    return (
      <span className="font-mono text-xs text-amber-600 dark:text-amber-400">
        Only {qty} left
      </span>
    )
  if (qty <= 8)
    return <span className="font-mono text-xs text-site-muted">Low stock</span>
  return (
    <span className="font-mono text-xs text-green-600 dark:text-green-400">
      In stock
    </span>
  )
}

/** Pick complementary items: same series first, then same category, different product */
function getCompleteTheLook(product: typeof PRODUCTS[number]) {
  const sameSeries = PRODUCTS.filter(
    (p) => p.seriesSlug === product.seriesSlug && p.id !== product.id,
  )
  const sameCategory = PRODUCTS.filter(
    (p) =>
      p.category === product.category &&
      p.id !== product.id &&
      !sameSeries.includes(p),
  )
  const crossCategory = PRODUCTS.filter(
    (p) =>
      p.category !== product.category &&
      p.id !== product.id &&
      !sameSeries.includes(p),
  )
  return [...sameSeries, ...crossCategory, ...sameCategory].slice(0, 3)
}

export default function ProductDetail() {
  const { id } = useParams<{ id: string }>()
  const product = PRODUCTS.find((p) => p.id === Number(id))

  const [selectedSize, setSelectedSize] = useState<Size | null>(null)
  const [selectedColor, setSelectedColor] = useState("")
  const [activeImage, setActiveImage] = useState(0)
  const [added, setAdded] = useState(false)
  const [sizeError, setSizeError] = useState(false)
  const [activeTab, setActiveTab] =
    useState<"description" | "details" | "sizing" | "reviews">("description")
  const [showStickyBar, setShowStickyBar] = useState(false)
  const [wishlistAnim, setWishlistAnim] = useState(false)
  const [quizOpen, setQuizOpen] = useState(false)
  const [notifySize, setNotifySize] = useState<Size | null>(null)
  const [notifyEmail, setNotifyEmail] = useState("")
  const [notifySent, setNotifySent] = useState<Size | null>(null)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxIdx, setLightboxIdx] = useState(0)

  const addBtnRef = useRef<HTMLButtonElement>(null)

  const { addItem } = useCart()
  const { toggle: toggleWish, has: inWishlist } = useWishlist()
  const { push: pushRecent, ids: recentIds } = useRecentlyViewed()
  const { add: addToast } = useToast()
  const { format } = useCurrency()

  useEffect(() => {
    if (product) pushRecent(product.id)
  }, [product?.id])

  useEffect(() => {
    setSelectedSize(product?.sizes.length === 1 ? product.sizes[0] : null)
    setActiveImage(0)
    setActiveTab("description")
    setAdded(false)
    setSelectedColor(product?.colors?.[0] ?? "Ink Black")
  }, [id, product])

  useEffect(() => {
    const btn = addBtnRef.current
    if (!btn) return
    const observer = new IntersectionObserver(
      ([e]) => setShowStickyBar(!e.isIntersecting),
      { threshold: 0 },
    )
    observer.observe(btn)
    return () => observer.disconnect()
  }, [product])

  const imageCount = product?.images.length ?? 1

  useEffect(() => {
    if (!lightboxOpen) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false)
      if (e.key === "ArrowRight") setLightboxIdx((i) => (i + 1) % imageCount)
      if (e.key === "ArrowLeft")
        setLightboxIdx((i) => (i - 1 + imageCount) % imageCount)
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [lightboxOpen, imageCount])

  if (!product) return <Navigate to="/shop" replace />

  const related = PRODUCTS.filter(
    (p) => p.category === product.category && p.id !== product.id,
  ).slice(0, 4)
  const completeTheLook = getCompleteTheLook(product)
  const recentProducts = PRODUCTS.filter(
    (p) => recentIds.includes(p.id) && p.id !== product.id,
  ).slice(0, 6)
  const reviews = REVIEWS[product.id] || []
  const avgRating = reviews.length
    ? Math.round(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length)
    : 0
  const inWish = inWishlist(product.id)
  const colors = product.colors ?? ["Ink Black", "Washed Charcoal"]
  const fitScale =
    product.fitScale ??
    (product.fit.toLowerCase().includes("oversized")
      ? 5
      : product.fit.toLowerCase().includes("fitted")
        ? 1
        : 3)
  const seriesStory = SERIES_STORIES[product.seriesSlug]
  const galleryLabels = product.isPlaceholder
    ? ["Collection mood"]
    : ["Silhouette", "Construction", "Series world"]
  const swatchClasses = [
    "bg-black",
    "bg-zinc-600",
    "bg-stone-200",
    "bg-red-950",
  ]
  const isMerchandise = product.department === "Merchandise"
  const optionLabel = product.optionLabel ?? "Size"
  const colorLabel = product.colorLabel ?? "Color"
  const detailTabs = isMerchandise
    ? ["description", "details", "reviews"] as const
    : ["description", "details", "sizing", "reviews"] as const
  const canAdd = selectedSize
    ? hasAvailableStock(product, selectedSize)
    : product.sizes.some((size) => hasAvailableStock(product, size))
  const canAddFullLook = [product, ...completeTheLook].every((item) =>
    hasAvailableStock(item, getDefaultProductOption(item)),
  )

  const handleAdd = useCallback(
    (size?: Size) => {
      const s = size || selectedSize
      if (!s) {
        setSizeError(true)
        setTimeout(() => setSizeError(false), 2000)
        return
      }
      if (!addItem(product, s, selectedColor || colors[0])) return
      setAdded(true)
      addToast({
        type: "success",
        title: "Added to bag",
        body: `${product.name} · ${s} · ${selectedColor || colors[0]}`,
        image: product.images[0],
      })
      setTimeout(() => setAdded(false), 2000)
    },
    [selectedSize, selectedColor, colors, product, addItem, addToast],
  )

  const handleWishlist = () => {
    const wasIn = inWishlist(product.id)
    toggleWish(product.id)
    addToast({
      type: "wishlist",
      title: wasIn ? "Removed from wishlist" : "Saved to wishlist",
      body: product.name,
    })
    setWishlistAnim(true)
    setTimeout(() => setWishlistAnim(false), 400)
  }

  const handleNotify = (e: React.FormEvent, size: Size) => {
    e.preventDefault()
    setNotifySent(size)
    setNotifySize(null)
    setNotifyEmail("")
    addToast({
      type: "info",
      title: "Notification set",
      body: `We'll email you when ${size} is back in stock`,
    })
  }

  const handleQuizResult = (size: Size) => {
    setSelectedSize(size)
    setQuizOpen(false)
  }

  return (
    <div className="animate-page">
      {/* Breadcrumb */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-4 border-b border-site-border">
        <nav className="flex items-center gap-2 font-mono text-xs text-site-muted flex-wrap">
          <Link to="/" className="hover:text-site-fg transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link to="/shop" className="hover:text-site-fg transition-colors">
            Shop
          </Link>
          <span>/</span>
          <Link
            to={`/series/${product.seriesSlug}`}
            className="hover:text-site-fg transition-colors"
          >
            {product.series}
          </Link>
          <span>/</span>
          <span className="text-site-fg">{product.name}</span>
        </nav>
      </div>

      {/* Main */}
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
          {/* Images */}
          <div className="flex gap-4">
            {/* Thumbnails */}
            <div className="flex flex-col gap-2 flex-shrink-0">
              {product.images.map((img, i) => (
                <button
                  key={i}
                  onClick={() => setActiveImage(i)}
                  className={`w-16 h-20 overflow-hidden border-2 transition-all flex-shrink-0 ${
                    activeImage === i
                      ? "border-site-fg"
                      : "border-transparent opacity-50 hover:opacity-100"
                  }`}
                >
                  <ImageWithFallback
                    src={img}
                    alt={`View ${i + 1}`}
                    className="w-full h-full object-cover grayscale"
                  />
                  <span className="sr-only">
                    {galleryLabels[i] ?? `View ${i + 1}`}
                  </span>
                </button>
              ))}
            </div>

            {/* Zoomable main image */}
            <div className="flex-1 relative" style={{ height: 560 }}>
              <ImageZoom
                src={product.images[activeImage]}
                alt={product.name}
                className="w-full h-full bg-site-card"
              />
              {product.tag && (
                <div className="absolute top-3 left-3 bg-black dark:bg-white text-white dark:text-black font-mono text-xs px-3 py-1 pointer-events-none">
                  {product.isPlaceholder ? "DETAILS SOON" : product.tag}
                </div>
              )}
              <div className="pointer-events-none absolute bottom-3 left-3 bg-black/60 px-2 py-1 font-mono text-[0.6rem] uppercase tracking-widest text-white backdrop-blur-sm">
                {String(activeImage + 1).padStart(2, "0")} /{" "}
                {galleryLabels[activeImage] ?? "Editorial"}
              </div>
              <button
                onClick={() => {
                  setLightboxIdx(activeImage)
                  setLightboxOpen(true)
                }}
                className="absolute bottom-3 right-3 bg-black/60 text-white font-mono text-xs px-2 py-1.5 flex items-center gap-1.5 hover:bg-black/80 transition-colors"
                aria-label="View full screen"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M1 4V1H4M8 1H11V4M11 8V11H8M4 11H1V8"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </svg>
                Full view
              </button>
            </div>
          </div>

          {/* Info */}
          <div className="lg:py-2">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Link
                  to={`/series/${product.seriesSlug}`}
                  className="font-mono text-xs tracking-[0.2em] text-site-muted hover:text-site-fg transition-colors"
                >
                  {product.series} ↗
                </Link>
                <h1 className="font-display font-black uppercase text-4xl sm:text-5xl leading-none mt-1 text-site-fg">
                  {product.name}
                </h1>
              </div>
              <button
                onClick={handleWishlist}
                className={`flex-shrink-0 mt-1 p-2 border border-site-border hover:border-site-fg transition-colors ${
                  wishlistAnim ? "animate-heart-pop" : ""
                }`}
                aria-label={
                  inWish ? "Remove from wishlist" : "Save to wishlist"
                }
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill={inWish ? "currentColor" : "none"}
                  className="text-site-fg"
                >
                  <path
                    d="M10 17C10 17 2.5 12.5 2.5 7.5C2.5 5.3 4.3 3.5 6.5 3.5C7.9 3.5 9.1 4.2 10 5.2C10.9 4.2 12.1 3.5 13.5 3.5C15.7 3.5 17.5 5.3 17.5 7.5C17.5 12.5 10 17 10 17Z"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                </svg>
              </button>
            </div>

            {/* Price + rating */}
            <div className="flex items-center gap-4 mt-3 mb-5">
              <div>
                <span className="font-display text-3xl font-bold text-site-fg">
                  {product.isPlaceholder
                    ? "PRICE PENDING"
                    : format(product.price)}
                </span>
              </div>
              {reviews.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <StarRating rating={avgRating} />
                  <button
                    onClick={() => setActiveTab("reviews")}
                    className="font-mono text-xs text-site-muted hover:text-site-fg underline transition-colors"
                  >
                    ({reviews.length})
                  </button>
                </div>
              )}
            </div>

            {product.isPlaceholder && (
              <div
                role="note"
                className="mb-5 border border-amber-500/40 bg-amber-500/5 p-4"
              >
                <p className="font-mono text-xs font-bold uppercase tracking-widest text-site-fg">
                  Placeholder listing · not available for sale
                </p>
                <p className="mt-2 text-xs leading-5 text-site-muted">
                  Product name, images, options, price, materials, and
                  specifications will be added when you provide the approved
                  details. Inventory is zero.
                </p>
              </div>
            )}

            {/* Color / finish selector */}
            {product.isPlaceholder ? (
              <div className="mb-6 border-y border-site-border py-4 font-mono text-xs text-site-muted">
                Color and finish options will be added later.
              </div>
            ) : (
              <div className="mb-6 border-y border-site-border py-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-display text-sm font-bold uppercase tracking-widest text-site-fg">
                    {colorLabel}
                  </span>
                  <span className="font-mono text-xs text-site-muted">
                    {selectedColor || colors[0]}
                  </span>
                </div>
                <div className="flex gap-2">
                  {colors.map((color, index) => (
                    <button
                      key={color}
                      onClick={() => setSelectedColor(color)}
                      className={`flex h-9 w-9 items-center justify-center border transition-all ${
                        selectedColor === color ||
                        (!selectedColor && index === 0)
                          ? "border-site-fg p-1"
                          : "border-site-border p-1.5 hover:border-site-fg"
                      }`}
                      aria-label={`Select ${color}`}
                      title={color}
                    >
                      <span
                        className={`h-full w-full border border-black/10 ${swatchClasses[index % swatchClasses.length]}`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Product option selector */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <span className="font-display font-bold uppercase text-sm tracking-widest text-site-fg">
                  {optionLabel}
                </span>
                {!isMerchandise && (
                  <div className="flex gap-3">
                    <button
                      onClick={() => setQuizOpen(true)}
                      className="font-mono text-xs text-site-muted hover:text-site-fg underline transition-colors"
                    >
                      Find my size
                    </button>
                    <span className="text-site-border">·</span>
                    <button
                      onClick={() => setActiveTab("sizing")}
                      className="font-mono text-xs text-site-muted hover:text-site-fg underline transition-colors"
                    >
                      Size guide
                    </button>
                  </div>
                )}
              </div>
              {product.isPlaceholder ? (
                <p className="border border-dashed border-site-border px-4 py-3 font-mono text-xs text-site-muted">
                  Product options will be listed after details are supplied.
                </p>
              ) : (
                <div className="flex gap-2 flex-wrap">
                  {product.sizes.map((s) => {
                    const qty = product.stock[s]
                    const outOfStock = qty === 0
                    return (
                      <div key={s} className="flex flex-col items-center gap-1">
                        <button
                          onClick={() => {
                            if (outOfStock) {
                              setNotifySize(notifySize === s ? null : s)
                            } else {
                              setSelectedSize(s)
                              setSizeError(false)
                            }
                          }}
                          disabled={outOfStock}
                          className={`min-w-14 h-12 border-2 px-3 font-display font-bold text-sm transition-all ${
                            outOfStock
                              ? "border-site-border text-site-muted opacity-50 cursor-pointer line-through hover:border-amber-500 hover:text-amber-500 hover:opacity-80"
                              : selectedSize === s
                                ? "border-site-fg bg-site-fg text-site-bg"
                                : "border-site-border text-site-fg hover:border-site-fg"
                          }`}
                        >
                          {s}
                        </button>
                        {outOfStock && notifySent === s ? (
                          <span className="font-mono text-[10px] text-green-600 dark:text-green-400">
                            Notified ✓
                          </span>
                        ) : (
                          <StockBadge qty={qty} />
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
              {sizeError && (
                <p className="font-mono text-xs text-red-500 mt-2 animate-fade-up">
                  Please select a size to continue
                </p>
              )}

              {/* Back-in-stock notify */}
              {notifySize && (
                <div className="mt-3 p-3 border border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950 animate-fade-up">
                  <p className="font-mono text-xs text-amber-700 dark:text-amber-400 mb-2">
                    Notify me when {notifySize} is back in stock:
                  </p>
                  <form
                    onSubmit={(e) => handleNotify(e, notifySize)}
                    className="flex gap-2"
                  >
                    <input
                      type="email"
                      required
                      value={notifyEmail}
                      onChange={(e) => setNotifyEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="flex-1 bg-transparent border border-amber-400 dark:border-amber-600 font-mono text-xs px-2 py-1.5 text-site-fg placeholder:text-site-muted outline-none focus:border-site-fg"
                    />
                    <button
                      type="submit"
                      className="bg-black dark:bg-white text-white dark:text-black font-mono text-xs px-3 py-1.5 uppercase tracking-widest hover:opacity-80 transition-opacity"
                    >
                      Notify
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* CTA buttons */}
            <button
              ref={addBtnRef}
              disabled={!canAdd}
              onClick={() => handleAdd()}
              className={`w-full py-4 font-display font-bold uppercase text-sm tracking-widest transition-all mb-3 btn-primary disabled:cursor-not-allowed disabled:opacity-50 ${
                added
                  ? "bg-gray-700 text-white"
                  : "bg-site-fg text-site-bg hover:opacity-90"
              }`}
            >
              {added
                ? "✓ Added to Bag"
                : canAdd
                  ? "Add to Bag"
                  : product.isPlaceholder
                    ? "Details coming soon"
                    : "Out of stock"}
            </button>
            <button
              onClick={handleWishlist}
              className={`w-full py-4 border font-display font-bold uppercase text-sm tracking-widest transition-colors ${
                inWish
                  ? "border-site-fg bg-site-overlay text-site-fg"
                  : "border-site-border text-site-muted hover:border-site-fg hover:text-site-fg"
              }`}
            >
              {inWish ? "♥ Saved to Wishlist" : "♡ Save to Wishlist"}
            </button>

            {/* Materials */}
            <div className="mt-5 grid grid-cols-2 border-l border-t border-site-border">
              {[
                [
                  isMerchandise ? "Department" : "Collection",
                  isMerchandise
                    ? product.category
                    : product.audience.join(" / "),
                ],
                [isMerchandise ? "Format" : "Fit", product.fit],
                ["Weight", product.weight],
                ["Material", product.materials],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="border-b border-r border-site-border bg-site-overlay p-3"
                >
                  <p className="font-mono text-[0.6rem] uppercase tracking-wider text-site-muted">
                    {label}
                  </p>
                  <p className="mt-1 font-display text-sm font-bold uppercase text-site-fg">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            {/* Tabs */}
            <div className="mt-6">
              <div className="flex border-b border-site-border overflow-x-auto">
                {detailTabs.map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`px-4 py-2.5 font-display font-bold uppercase text-xs tracking-widest capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                      activeTab === tab
                        ? "border-site-fg text-site-fg"
                        : "border-transparent text-site-muted hover:text-site-fg"
                    }`}
                  >
                    {tab}
                    {tab === "reviews" && reviews.length > 0
                      ? ` (${reviews.length})`
                      : ""}
                  </button>
                ))}
              </div>
              <div className="py-5">
                {activeTab === "description" && (
                  <div>
                    <p className="text-sm text-site-muted leading-relaxed">
                      {product.description}
                    </p>
                    {seriesStory && (
                      <div className="mt-5 border-l-2 border-site-fg bg-site-overlay p-4">
                        <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-site-muted">
                          {seriesStory.label}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-site-fg">
                          {seriesStory.story}
                        </p>
                        <p className="mt-3 font-mono text-[0.6rem] uppercase tracking-widest text-site-muted">
                          {seriesStory.mood}
                        </p>
                      </div>
                    )}
                  </div>
                )}
                {activeTab === "details" && (
                  <div className="space-y-6">
                    <ul className="space-y-2">
                      {product.details.map((d, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 font-mono text-xs text-site-muted"
                        >
                          <span className="mt-0.5 flex-shrink-0">—</span>
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>
                    <dl className="grid gap-px bg-site-border sm:grid-cols-2">
                      {[
                        [
                          isMerchandise ? "Dimensions" : "Model reference",
                          product.modelInfo,
                        ],
                        ["Made in", product.origin],
                        ["Artwork", product.artwork],
                        ["Fabric weight", product.weight],
                      ].map(([label, value]) => (
                        <div key={label} className="bg-site-bg p-3">
                          <dt className="font-mono text-[0.6rem] uppercase tracking-wider text-site-muted">
                            {label}
                          </dt>
                          <dd className="mt-1 text-xs leading-5 text-site-fg">
                            {value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <div>
                      <p className="mb-2 font-display text-sm font-bold uppercase tracking-wider text-site-fg">
                        Care instructions
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {product.care.map((instruction) => (
                          <div
                            key={instruction}
                            className="border border-site-border px-3 py-2 font-mono text-[0.65rem] text-site-muted"
                          >
                            {instruction}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                {activeTab === "sizing" && (
                  <div>
                    <div className="mb-6 border border-site-border p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-display text-sm font-bold uppercase text-site-fg">
                            Fit profile
                          </p>
                          <p className="mt-1 font-mono text-xs text-site-muted">
                            {product.fit}
                          </p>
                        </div>
                        <span className="font-mono text-xs text-site-muted">
                          {product.modelInfo}
                        </span>
                      </div>
                      <div className="mt-4 grid grid-cols-5 gap-1">
                        {[1, 2, 3, 4, 5].map((point) => (
                          <div
                            key={point}
                            className={`h-2 ${
                              point <= fitScale
                                ? "bg-site-fg"
                                : "bg-site-border"
                            }`}
                          />
                        ))}
                      </div>
                      <div className="mt-2 flex justify-between font-mono text-[0.6rem] uppercase tracking-wider text-site-muted">
                        <span>Close fit</span>
                        <span>Oversized</span>
                      </div>
                    </div>
                    <div className="flex justify-between items-center mb-3">
                      <p className="font-mono text-xs text-site-muted">
                        All measurements in inches
                      </p>
                      <button
                        onClick={() => setQuizOpen(true)}
                        className="font-mono text-xs underline text-site-muted hover:text-site-fg transition-colors"
                      >
                        Find my size →
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full font-mono text-xs">
                        <thead>
                          <tr className="border-b border-site-border">
                            {["Size", "Chest", "Length", "Sleeve"].map((h) => (
                              <th
                                key={h}
                                className="py-2 pr-4 text-left text-site-muted font-normal"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-site-border">
                          {([
                            {
                              size: "XS",
                              chest: '34-36"',
                              length: '26"',
                              sleeve: '32"',
                            },
                            {
                              size: "S",
                              chest: '36-38"',
                              length: '27"',
                              sleeve: '33"',
                            },
                            {
                              size: "M",
                              chest: '38-40"',
                              length: '28"',
                              sleeve: '34"',
                            },
                            {
                              size: "L",
                              chest: '40-42"',
                              length: '29"',
                              sleeve: '35"',
                            },
                            {
                              size: "XL",
                              chest: '42-44"',
                              length: '30"',
                              sleeve: '36"',
                            },
                          ] as const)
                            .filter((r) =>
                              product.sizes.includes(r.size as Size),
                            )
                            .map((row) => (
                              <tr
                                key={row.size}
                                className={
                                  selectedSize === row.size
                                    ? "bg-site-overlay"
                                    : ""
                                }
                              >
                                <td className="py-2 pr-4 font-bold text-site-fg">
                                  {row.size}
                                </td>
                                <td className="py-2 pr-4 text-site-muted">
                                  {row.chest}
                                </td>
                                <td className="py-2 pr-4 text-site-muted">
                                  {row.length}
                                </td>
                                <td className="py-2 text-site-muted">
                                  {row.sleeve}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {activeTab === "reviews" && (
                  <div>
                    {reviews.length === 0 ? (
                      <p className="font-mono text-xs text-site-muted">
                        No reviews yet.
                      </p>
                    ) : (
                      <>
                        <div className="flex items-center gap-6 mb-6 pb-5 border-b border-site-border">
                          <div className="text-center flex-shrink-0">
                            <div className="font-display font-black text-5xl leading-none text-site-fg">
                              {avgRating}
                            </div>
                            <StarRating rating={avgRating} size={12} />
                            <p className="font-mono text-xs text-site-muted mt-1">
                              {reviews.length} reviews
                            </p>
                          </div>
                          <div className="flex-1 space-y-1.5">
                            {[5, 4, 3, 2, 1].map((stars) => {
                              const cnt = reviews.filter(
                                (r) => r.rating === stars,
                              ).length
                              return (
                                <div
                                  key={stars}
                                  className="flex items-center gap-2"
                                >
                                  <span className="font-mono text-xs w-3 text-site-muted">
                                    {stars}
                                  </span>
                                  <div className="flex-1 h-1.5 bg-site-border overflow-hidden">
                                    <div
                                      className="h-full bg-site-fg transition-all"
                                      style={{
                                        width: `${(cnt / reviews.length) * 100}%`,
                                      }}
                                    />
                                  </div>
                                  <span className="font-mono text-xs text-site-muted w-4">
                                    {cnt}
                                  </span>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                        <div className="space-y-5">
                          {reviews.map((r, i) => (
                            <div
                              key={i}
                              className="pb-5 border-b border-site-border last:border-0"
                            >
                              <div className="flex items-center justify-between mb-1.5">
                                <div className="flex items-center gap-2">
                                  <StarRating rating={r.rating} size={12} />
                                  <span className="font-display font-bold uppercase text-sm text-site-fg">
                                    {r.author}
                                  </span>
                                </div>
                                <span className="font-mono text-xs text-site-muted">
                                  {r.date}
                                </span>
                              </div>
                              <p className="text-sm text-site-muted leading-relaxed">
                                {r.text}
                              </p>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Shipping info */}
            <div className="mt-4 space-y-2 border-t border-site-border pt-4">
              {[
                {
                  icon: "→",
                  text: `Free shipping on orders over ${format(54)}`,
                },
                { icon: "↩", text: "Free returns within 30 days" },
                { icon: "✓", text: "Ships in 2-3 business days" },
              ].map((item) => (
                <div
                  key={item.text}
                  className="flex items-center gap-2 font-mono text-xs text-site-muted"
                >
                  <span>{item.icon}</span>
                  <span>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Complete the Look ── */}
      <div className="bg-site-card border-t border-site-border py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="flex items-end justify-between mb-8">
            <div>
              <p className="font-mono text-xs tracking-[0.3em] text-site-muted mb-1">
                STYLE IT WITH
              </p>
              <h2 className="font-display font-black uppercase text-4xl leading-none text-site-fg">
                Complete the Look
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {/* Hero product (current) */}
            <div className="relative">
              <div className="absolute top-3 left-3 z-10 bg-site-fg text-site-bg font-mono text-xs px-2 py-0.5">
                This item
              </div>
              <div
                className="overflow-hidden bg-site-bg mb-3"
                style={{ height: 280 }}
              >
                <ImageWithFallback
                  src={product.images[0]}
                  alt={product.name}
                  className="w-full h-full object-cover grayscale"
                />
              </div>
              <p className="font-mono text-xs text-site-muted">
                {product.series}
              </p>
              <p className="font-display font-bold uppercase text-base text-site-fg">
                {product.name}
              </p>
              <p className="font-mono text-sm font-bold text-site-fg">
                {product.isPlaceholder
                  ? "PRICE PENDING"
                  : format(product.price)}
              </p>
            </div>
            {/* Recommended items */}
            {completeTheLook.map((p) => (
              <div key={p.id} className="group relative">
                <Link to={`/product/${p.id}`}>
                  <div
                    className="relative overflow-hidden bg-site-bg mb-3"
                    style={{ height: 280 }}
                  >
                    <ImageWithFallback
                      src={p.images[0]}
                      alt={p.name}
                      className="w-full h-full object-cover grayscale group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                    />
                    {p.tag && (
                      <div className="absolute top-3 left-3 bg-black dark:bg-white text-white dark:text-black font-mono text-xs px-2 py-0.5">
                        {p.isPlaceholder ? "DETAILS SOON" : p.tag}
                      </div>
                    )}
                  </div>
                  <p className="font-mono text-xs text-site-muted">
                    {p.series}
                  </p>
                  <p className="font-display font-bold uppercase text-base text-site-fg">
                    {p.name}
                  </p>
                </Link>
                <div className="flex items-center justify-between mt-1">
                  <span className="font-mono text-sm font-bold text-site-fg">
                    {p.isPlaceholder ? "DETAILS SOON" : format(p.price)}
                  </span>
                  <button
                    disabled={
                      p.isPlaceholder ||
                      !hasAvailableStock(p, getDefaultProductOption(p))
                    }
                    onClick={() => addItem(p, getDefaultProductOption(p))}
                    className="font-display font-bold uppercase text-xs tracking-widest border border-site-border px-3 py-1.5 hover:bg-site-fg hover:text-site-bg hover:border-site-fg transition-colors text-site-fg disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {p.isPlaceholder
                      ? "Details coming soon"
                      : hasAvailableStock(p, getDefaultProductOption(p))
                        ? "Quick Add"
                        : "Out of stock"}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {/* Buy all CTA */}
          <div className="mt-8 pt-6 border-t border-site-border flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="font-mono text-xs text-site-muted">
                Full look total
              </p>
              <p className="font-display font-black text-2xl text-site-fg">
                {canAddFullLook
                  ? format(
                      [product, ...completeTheLook].reduce(
                        (sum, p) => sum + p.price,
                        0,
                      ),
                    )
                  : "DETAILS PENDING"}
              </p>
            </div>
            <button
              disabled={!canAddFullLook}
              onClick={() => {
                addItem(product, getDefaultProductOption(product))
                completeTheLook.forEach((p) =>
                  addItem(p, getDefaultProductOption(p)),
                )
              }}
              className="bg-site-fg text-site-bg font-display font-bold uppercase text-xs tracking-widest px-8 py-4 hover:opacity-90 transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
            >
              {canAddFullLook
                ? "Shop the Full Look"
                : "Full look details pending"}
            </button>
          </div>
        </div>
      </div>

      {/* ── Related Products ── */}
      {related.length > 0 && (
        <div className="border-t border-site-border py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-8">
            <div className="flex items-end justify-between mb-8">
              <div>
                <p className="font-mono text-xs tracking-[0.3em] text-site-muted mb-1">
                  MORE LIKE THIS
                </p>
                <h2 className="font-display font-black uppercase text-3xl leading-none text-site-fg">
                  You May Also Like
                </h2>
              </div>
              <Link
                to="/shop"
                className="font-mono text-xs text-site-muted hover:text-site-fg underline underline-offset-4 transition-colors"
              >
                View all →
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {related.map((p) => (
                <Link
                  key={p.id}
                  to={`/product/${p.id}`}
                  className="group relative"
                >
                  <div
                    className="relative overflow-hidden bg-site-card mb-3"
                    style={{ height: 260 }}
                  >
                    <ImageWithFallback
                      src={p.images[0]}
                      alt={p.name}
                      className="w-full h-full object-cover grayscale group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                    />
                    {p.tag && (
                      <div className="absolute top-2 left-2 bg-black dark:bg-white text-white dark:text-black font-mono text-xs px-1.5 py-0.5">
                        {p.isPlaceholder ? "DETAILS SOON" : p.tag}
                      </div>
                    )}
                  </div>
                  <p className="font-mono text-xs text-site-muted">
                    {p.series}
                  </p>
                  <div className="flex justify-between items-start mt-0.5">
                    <h3 className="font-display font-bold uppercase text-sm leading-tight text-site-fg">
                      {p.name}
                    </h3>
                    <span className="font-mono text-xs font-bold ml-1 flex-shrink-0 text-site-fg">
                      {p.isPlaceholder ? "DETAILS SOON" : format(p.price)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Recently Viewed ── */}
      {recentProducts.length > 0 && (
        <div className="border-t border-site-border py-12 bg-site-card">
          <div className="max-w-7xl mx-auto px-4 sm:px-8">
            <p className="font-mono text-xs tracking-[0.3em] text-site-muted mb-5">
              RECENTLY VIEWED
            </p>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {recentProducts.map((p) => (
                <Link
                  key={p.id}
                  to={`/product/${p.id}`}
                  className="flex-shrink-0 group w-32"
                >
                  <div className="w-32 h-40 overflow-hidden bg-site-bg mb-2">
                    <ImageWithFallback
                      src={p.images[0]}
                      alt={p.name}
                      className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-400"
                    />
                  </div>
                  <p className="font-display font-bold uppercase text-xs leading-tight line-clamp-2 text-site-fg">
                    {p.name}
                  </p>
                  <p className="font-mono text-xs text-site-muted">
                    {p.isPlaceholder ? "DETAILS SOON" : format(p.price)}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sticky mobile bar */}
      {showStickyBar && (
        <div className="fixed bottom-0 left-0 right-0 z-40 md:hidden bg-site-bg border-t border-site-border p-4 flex gap-3 shadow-2xl animate-fade-up">
          <div className="flex-1 min-w-0">
            <p className="font-display font-bold uppercase text-sm leading-tight truncate text-site-fg">
              {product.name}
            </p>
            <p className="font-mono text-xs text-site-muted">
              {product.isPlaceholder ? "PRICE PENDING" : format(product.price)}
              {selectedSize ? ` · ${optionLabel} ${selectedSize}` : ""}
            </p>
          </div>
          <button
            disabled={!canAdd}
            onClick={() => handleAdd()}
            className="flex-shrink-0 bg-site-fg text-site-bg font-display font-bold uppercase text-xs tracking-widest px-6 py-3 hover:opacity-90 transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
          >
            {added
              ? "✓ Added"
              : canAdd
                ? "Add to Bag"
                : product.isPlaceholder
                  ? "Details coming soon"
                  : "Out of stock"}
          </button>
        </div>
      )}

      {/* Size quiz modal */}
      {quizOpen && (
        <SizeQuiz
          category={product.category}
          onResult={handleQuizResult}
          onClose={() => setQuizOpen(false)}
        />
      )}

      {/* Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/95 flex items-center justify-center"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            className="absolute top-4 right-4 text-white font-mono text-sm p-2 hover:bg-white/10 transition-colors"
            onClick={() => setLightboxOpen(false)}
          >
            ESC ×
          </button>

          {/* Prev */}
          {product.images.length > 1 && (
            <button
              className="absolute left-4 top-1/2 -translate-y-1/2 text-white p-3 hover:bg-white/10 transition-colors"
              onClick={(e) => {
                e.stopPropagation()
                setLightboxIdx(
                  (i) =>
                    (i - 1 + product.images.length) % product.images.length,
                )
              }}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path
                  d="M13 4L7 10L13 16"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          )}

          <ImageWithFallback
            src={product.images[lightboxIdx]}
            alt={product.name}
            className="max-h-[90vh] max-w-[90vw] object-contain grayscale"
            onClick={(e) => e.stopPropagation()}
          />

          {/* Next */}
          {product.images.length > 1 && (
            <button
              className="absolute right-14 top-1/2 -translate-y-1/2 text-white p-3 hover:bg-white/10 transition-colors"
              onClick={(e) => {
                e.stopPropagation()
                setLightboxIdx((i) => (i + 1) % product.images.length)
              }}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path
                  d="M7 4L13 10L7 16"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          )}

          {/* Dots */}
          {product.images.length > 1 && (
            <div className="absolute bottom-4 flex gap-2">
              {product.images.map((_, i) => (
                <button
                  key={i}
                  onClick={(e) => {
                    e.stopPropagation()
                    setLightboxIdx(i)
                  }}
                  className={`w-1.5 h-1.5 rounded-full transition-all ${
                    i === lightboxIdx ? "bg-white" : "bg-white/30"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

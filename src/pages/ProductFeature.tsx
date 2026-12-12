import { useState } from "react"

import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router"

import SizeQuiz from "../components/SizeQuiz"

import ImageWithFallback from "../components/ImageWithFallback"

import { PRODUCTS, type Size } from "../data/products"

import useDocumentMetadata from "../hooks/useDocumentMetadata"

const SIZE_ROWS = [
  { size: "XS", chest: '34-36"', length: '26"', sleeve: '32"' },

  { size: "S", chest: '36-38"', length: '27"', sleeve: '33"' },

  { size: "M", chest: '38-40"', length: '28"', sleeve: '34"' },

  { size: "L", chest: '40-42"', length: '29"', sleeve: '35"' },

  { size: "XL", chest: '42-44"', length: '30"', sleeve: '36"' },
] as const

const FEATURES = ["full-view", "find-size", "size-guide"] as const

type Feature = typeof FEATURES[number]

function isFeature(value: string | undefined): value is Feature {
  return FEATURES.some((feature) => feature === value)
}

function FeatureHeader({
  productId,

  productName,

  eyebrow,

  title,
}: {
  productId: number

  productName: string

  eyebrow: string

  title: string
}) {
  return (
    <header className="border-b border-site-border bg-site-bg px-4 py-5 backdrop-blur-sm sm:px-8">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-site-muted">
            {eyebrow} · {productName}
          </p>
          <h1 className="mt-1 truncate font-display text-2xl font-black uppercase text-site-fg sm:text-4xl">
            {title}
          </h1>
        </div>
        <Link
          to={`/product/${productId}`}
          className="shrink-0 border border-site-border px-4 py-2 font-mono text-xs uppercase tracking-wider text-site-fg transition-colors hover:border-black hover:bg-black hover:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
        >
          Back to product
        </Link>
      </div>
    </header>
  )
}

export default function ProductFeature() {
  useDocumentMetadata()

  const { id, feature } = useParams<{ id: string; feature: string }>()

  const navigate = useNavigate()

  const [searchParams, setSearchParams] = useSearchParams()

  const product = PRODUCTS.find((item) => item.id === Number(id))

  const [selectedSize, setSelectedSize] = useState<Size | null>(null)

  if (!product || !isFeature(feature)) {
    return <Navigate to="/shop" replace />
  }

  const productPath = `/product/${product.id}`

  const requestedImage = Number(searchParams.get("image") ?? 0)

  const activeImage =
    Number.isInteger(requestedImage) && requestedImage >= 0
      ? Math.min(requestedImage, product.images.length - 1)
      : 0

  const changeImage = (nextImage: number) => {
    setSearchParams({ image: String(nextImage) })
  }

  const handleSizeResult = (size: Size) => {
    setSelectedSize(size)
    navigate(productPath, { state: { selectedSize: size } })
  }

  if (feature === "full-view") {
    return (
      <div className="min-h-[calc(100vh-5rem)] bg-site-bg text-site-fg">
        <FeatureHeader
          productId={product.id}
          productName={product.name}
          eyebrow="Product gallery"
          title="Full view"
        />
        <main className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-7xl flex-col px-4 py-6 sm:px-8 sm:py-10">
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-sm border border-site-border bg-site-card p-4 sm:p-8">
            <ImageWithFallback
              src={product.images[activeImage]}
              alt={`${product.name}, view ${activeImage + 1}`}
              loading="eager"
              fetchPriority="high"
              className="max-h-[calc(100vh-16rem)] w-full object-contain"
            />
          </div>
          {product.images.length > 1 && (
            <div className="mt-5 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() =>
                  changeImage(
                    (activeImage - 1 + product.images.length) %
                      product.images.length,
                  )
                }
                className="border border-site-border px-5 py-3 font-mono text-xs uppercase tracking-wider text-site-fg transition-colors hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
              >
                Previous
              </button>
              <p className="font-mono text-xs text-site-muted">
                {activeImage + 1} / {product.images.length}
              </p>
              <button
                type="button"
                onClick={() =>
                  changeImage((activeImage + 1) % product.images.length)
                }
                className="border border-site-border px-5 py-3 font-mono text-xs uppercase tracking-wider text-site-fg transition-colors hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
              >
                Next
              </button>
            </div>
          )}
        </main>
      </div>
    )
  }

  if (feature === "find-size") {
    return (
      <div className="min-h-[calc(100vh-5rem)] bg-site-bg">
        <FeatureHeader
          productId={product.id}
          productName={product.name}
          eyebrow="Personal fit"
          title="Find my size"
        />
        <main className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="border border-site-border bg-[#f5f4f0] p-2 sm:p-4">
            <SizeQuiz
              presentation="page"
              category={product.category}
              onResult={handleSizeResult}
              onClose={() => navigate(productPath)}
            />
          </div>
          <aside className="border border-site-border p-6">
            <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-site-muted">
              Selected product
            </p>
            <ImageWithFallback
              src={product.images[0]}
              alt={product.name}
              className="mt-4 aspect-[4/5] w-full bg-site-card object-contain"
            />
            <h2 className="mt-5 font-display text-2xl font-black uppercase text-site-fg">
              {product.name}
            </h2>
            <p className="mt-2 text-sm leading-6 text-site-muted">
              {product.fit}
            </p>
            {selectedSize && (
              <p className="mt-5 border border-site-fg px-4 py-3 font-mono text-xs uppercase tracking-wider text-site-fg">
                Recommended: {selectedSize}
              </p>
            )}
          </aside>
        </main>
      </div>
    )
  }

  const fitScale =
    product.fitScale ??
    (product.fit.toLowerCase().includes("oversized")
      ? 5
      : product.fit.toLowerCase().includes("fitted")
        ? 1
        : 3)

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-site-bg">
      <FeatureHeader
        productId={product.id}
        productName={product.name}
        eyebrow="Garment measurements"
        title="Size guide"
      />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <aside className="border border-site-border p-5">
            <ImageWithFallback
              src={product.images[0]}
              alt={product.name}
              className="aspect-[4/5] w-full bg-site-card object-contain"
            />
            <p className="mt-5 font-mono text-[0.65rem] uppercase tracking-[0.2em] text-site-muted">
              Fit profile
            </p>
            <h2 className="mt-1 font-display text-2xl font-black uppercase text-site-fg">
              {product.fit}
            </h2>
            <div className="mt-5 grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5].map((point) => (
                <span
                  key={point}
                  className={`h-2 ${
                    point <= fitScale ? "bg-site-fg" : "bg-site-border"
                  }`}
                />
              ))}
            </div>
            <div className="mt-2 flex justify-between font-mono text-[0.6rem] uppercase text-site-muted">
              <span>Close fit</span>
              <span>Oversized</span>
            </div>
          </aside>
          <section className="border border-site-border">
            <div className="border-b border-site-border px-5 py-4">
              <h2 className="font-display text-xl font-black uppercase text-site-fg">
                Measurements
              </h2>
              <p className="mt-1 font-mono text-xs text-site-muted">
                All measurements are in inches. Measure a similar garment flat.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] font-mono text-xs">
                <thead>
                  <tr className="border-b border-site-border text-site-muted">
                    {["Size", "Chest", "Length", "Sleeve"].map((heading) => (
                      <th
                        key={heading}
                        className="px-5 py-4 text-left font-normal"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-site-border">
                  {SIZE_ROWS.filter((row) =>
                    product.sizes.includes(row.size as Size),
                  ).map((row) => (
                    <tr key={row.size}>
                      <td className="px-5 py-4 font-bold text-site-fg">
                        {row.size}
                      </td>
                      <td className="px-5 py-4 text-site-muted">{row.chest}</td>
                      <td className="px-5 py-4 text-site-muted">
                        {row.length}
                      </td>
                      <td className="px-5 py-4 text-site-muted">
                        {row.sleeve}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-site-border p-5">
              <Link
                to={`${productPath}/find-size`}
                className="inline-flex border border-site-fg bg-site-fg px-5 py-3 font-mono text-xs uppercase tracking-wider text-site-bg transition-opacity hover:opacity-80"
              >
                Find my size
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}

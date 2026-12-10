import { getProductRating } from "../data/products"

export default function ProductRating({
  productId,
  inverse = false,
}: {
  productId: number
  inverse?: boolean
}) {
  const { rating, count } = getProductRating(productId)
  if (!count) return null

  return (
    <div
      className={`flex items-center gap-1.5 ${
        inverse ? "text-white/70" : "text-site-muted"
      }`}
      aria-label={`${rating.toFixed(1)} out of 5 stars from ${count} reviews`}
    >
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((star) => (
          <svg
            key={star}
            width="10"
            height="10"
            viewBox="0 0 10 10"
            fill={star <= Math.round(rating) ? "currentColor" : "none"}
          >
            <path
              d="M5 1L6.1 3.6H9L6.7 5.3L7.6 8.2L5 6.5L2.4 8.2L3.3 5.3L1 3.6H3.9L5 1Z"
              stroke="currentColor"
              strokeWidth="0.6"
            />
          </svg>
        ))}
      </div>
      <span className="font-mono text-[0.6rem]">
        {rating.toFixed(1)} ({count})
      </span>
    </div>
  )
}

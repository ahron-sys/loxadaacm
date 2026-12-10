import { Link } from "react-router"
import {
  PRODUCTS,
  getDefaultProductOption,
  hasAvailableStock,
} from "../data/products"
import { useWishlist } from "../store/wishlist"
import { useCart } from "../store/cart"
import ImageWithFallback from "../components/ImageWithFallback"
import { useCurrency } from "../store/currency"

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill={filled ? "currentColor" : "none"}
    >
      <path
        d="M9 15.5C9 15.5 2 11 2 6.5C2 4.567 3.567 3 5.5 3C6.7 3 7.8 3.6 8.5 4.5L9 5.1L9.5 4.5C10.2 3.6 11.3 3 12.5 3C14.433 3 16 4.567 16 6.5C16 11 9 15.5 9 15.5Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  )
}

export default function Wishlist() {
  const { ids, toggle } = useWishlist()
  const { addItem } = useCart()
  const { format } = useCurrency()
  const products = PRODUCTS.filter((p) => ids.has(p.id))
  const availableProducts = products.filter((p) =>
    hasAvailableStock(p, getDefaultProductOption(p)),
  )

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10">
      <div className="mb-10">
        <p className="font-mono text-xs tracking-[0.3em] text-gray-400 mb-1">
          SAVED ITEMS
        </p>
        <h1 className="font-display font-black uppercase text-5xl sm:text-6xl leading-none">
          Wishlist
        </h1>
        <p className="font-mono text-xs text-gray-400 mt-2">
          {products.length} item{products.length !== 1 ? "s" : ""} saved
        </p>
      </div>

      {products.length === 0 ? (
        <div className="py-32 text-center border border-site-border">
          <div className="text-5xl mb-4 opacity-20">♡</div>
          <p className="font-display font-black uppercase text-3xl text-gray-300">
            Nothing saved yet
          </p>
          <p className="font-mono text-xs text-gray-400 mt-2 mb-8">
            Tap the heart icon on any product to save it here
          </p>
          <Link
            to="/shop"
            className="inline-block bg-black dark:bg-white text-white dark:text-black font-display font-bold uppercase text-xs tracking-widest px-8 py-4 hover:bg-gray-900 transition-colors"
          >
            Browse Collection
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-6">
            {products.map((product) => (
              <div key={product.id} className="group relative">
                {/* Remove from wishlist */}
                <button
                  onClick={() => toggle(product.id)}
                  className="absolute top-3 right-3 z-10 w-8 h-8 bg-white dark:bg-black border border-site-border flex items-center justify-center hover:bg-red-50 transition-colors text-red-400"
                  aria-label="Remove from wishlist"
                >
                  <HeartIcon filled />
                </button>

                <Link to={`/product/${product.id}`}>
                  <div
                    className="relative overflow-hidden bg-gray-100 dark:bg-gray-800 mb-3"
                    style={{ height: 300 }}
                  >
                    <ImageWithFallback
                      src={product.images[0]}
                      alt={product.name}
                      className="w-full h-full object-cover grayscale group-hover:grayscale-0 group-hover:scale-105 transition-all duration-500"
                    />
                    {product.tag && (
                      <div className="absolute top-3 left-3 bg-black text-white font-mono text-xs px-2 py-0.5">
                        {product.isPlaceholder ? "DETAILS SOON" : product.tag}
                      </div>
                    )}
                  </div>
                </Link>

                <p className="font-mono text-xs text-gray-500">
                  {product.series}
                </p>
                <div className="flex justify-between items-start mt-0.5 mb-3">
                  <Link to={`/product/${product.id}`}>
                    <h3 className="font-display font-bold uppercase text-base leading-tight hover:underline">
                      {product.name}
                    </h3>
                  </Link>
                  <span className="font-mono text-sm font-bold ml-2 flex-shrink-0">
                    {product.isPlaceholder
                      ? "DETAILS SOON"
                      : format(product.price)}
                  </span>
                </div>

                <button
                  disabled={
                    !hasAvailableStock(
                      product,
                      getDefaultProductOption(product),
                    )
                  }
                  onClick={() =>
                    addItem(product, getDefaultProductOption(product))
                  }
                  className="w-full py-3 bg-black dark:bg-white text-white dark:text-black font-display font-bold uppercase text-xs tracking-widest hover:bg-gray-900 dark:hover:bg-gray-100 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {product.isPlaceholder
                    ? "Details coming soon"
                    : hasAvailableStock(
                          product,
                          getDefaultProductOption(product),
                        )
                      ? "Add to Bag"
                      : "Out of stock"}
                </button>
              </div>
            ))}
          </div>

          <div className="mt-12 pt-8 border-t border-site-border flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="font-mono text-xs text-gray-500">
              {products.length} item{products.length !== 1 ? "s" : ""} · Total
              value:{" "}
              <span className="font-bold text-site-fg">
                {products.some((product) => product.isPlaceholder)
                  ? "Details pending"
                  : format(products.reduce((s, p) => s + p.price, 0))}
              </span>
            </p>
            <div className="flex gap-3">
              <button
                disabled={!availableProducts.length}
                onClick={() =>
                  availableProducts.forEach((p) =>
                    addItem(p, getDefaultProductOption(p)),
                  )
                }
                className="bg-black dark:bg-white text-white dark:text-black font-display font-bold uppercase text-xs tracking-widest px-8 py-3.5 hover:bg-gray-900 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
              >
                Add All to Bag
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

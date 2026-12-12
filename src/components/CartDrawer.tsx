import { useEffect, useRef } from "react"
import { Link } from "react-router"
import { useCart } from "../store/cart"
import { useCurrency } from "../store/currency"
import { getBundleDiscount } from "../utils/checkout"
import { useToast } from "../store/toast"
import { ToastMessage } from "./Toaster"
import ImageWithFallback from "./ImageWithFallback"

export default function CartDrawer() {
  const { items, isOpen, close, removeItem, setQty, subtotal, count } =
    useCart()
  const { format } = useCurrency()
  const { toasts, dismiss } = useToast()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(close)
  const bundle = getBundleDiscount(items)
  const discount = bundle?.amount ?? 0
  const shipping = subtotal > 3000 ? 0 : 150
  const total = subtotal - discount + shipping

  useEffect(() => {
    closeRef.current = close
  }, [close])

  useEffect(() => {
    if (!isOpen) return
    const panel = panelRef.current
    if (!panel) return

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const getFocusable = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      )
    getFocusable()[0]?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeRef.current()
        return
      }
      if (event.key !== "Tab") return

      const focusable = getFocusable()
      if (focusable.length === 0) {
        event.preventDefault()
        panel.focus()
        return
      }

      const currentIndex = focusable.indexOf(
        document.activeElement as HTMLElement,
      )
      if (currentIndex === -1 || (event.shiftKey && currentIndex === 0)) {
        event.preventDefault()
        focusable[event.shiftKey ? focusable.length - 1 : 0].focus()
      } else if (!event.shiftKey && currentIndex === focusable.length - 1) {
        event.preventDefault()
        focusable[0].focus()
      }
    }

    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      previousFocus?.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close cart"
        className="absolute inset-0 cursor-default bg-black/40 backdrop-blur-sm"
        onClick={close}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-drawer-title"
        tabIndex={-1}
        className="relative bg-[#f5f4f0] w-full max-w-md h-full flex flex-col animate-slide-in shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#d0cfc8]">
          <div>
            <h2
              id="cart-drawer-title"
              className="font-display text-2xl font-bold uppercase tracking-wide"
            >
              Your Bag
            </h2>
            <p className="font-mono text-xs text-gray-500">
              {count} item{count !== 1 ? "s" : ""}
            </p>
          </div>
          <button
            onClick={close}
            className="w-9 h-9 flex items-center justify-center hover:bg-black/5 transition-colors"
            aria-label="Close cart"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path
                d="M2 2L16 16M16 2L2 16"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          </button>
        </div>

        {toasts.length > 0 && (
          <div
            aria-live="polite"
            className="flex-shrink-0 px-6 pt-3 space-y-2 max-h-36 overflow-y-auto"
          >
            {toasts.map((toast) => (
              <ToastMessage key={toast.id} toast={toast} dismiss={dismiss} />
            ))}
          </div>
        )}

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-20">
              <div className="text-6xl mb-4 opacity-20 font-display">∅</div>
              <p className="font-display text-xl uppercase text-gray-400">
                Your bag is empty
              </p>
              <p className="font-mono text-xs text-gray-400 mt-2">
                Add items from the collection
              </p>
              <button
                onClick={close}
                className="mt-6 border border-black font-display font-bold uppercase text-xs tracking-widest px-6 py-3 hover:bg-black hover:text-white transition-colors"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.id}-${item.selectedSize}-${item.selectedColor}`}
                className="flex gap-4 py-4 border-b border-[#e0dfd8]"
              >
                <Link
                  to={`/product/${item.id}`}
                  onClick={close}
                  className="w-20 h-24 flex-shrink-0 overflow-hidden bg-gray-100"
                >
                  <ImageWithFallback
                    src={item.images[0]}
                    alt={item.name}
                    className="w-full h-full object-cover grayscale"
                  />
                </Link>
                <div className="flex-1 min-w-0">
                  <p className="font-mono text-xs text-gray-500">
                    {item.series}
                  </p>
                  <Link
                    to={`/product/${item.id}`}
                    onClick={close}
                    className="font-display font-bold uppercase text-base leading-tight mt-0.5 hover:underline block"
                  >
                    {item.name}
                  </Link>
                  <p className="font-mono text-xs text-gray-500 mt-1">
                    {item.optionLabel ?? "Size"}: {item.selectedSize} ·{" "}
                    {item.colorLabel ?? "Color"}: {item.selectedColor}
                  </p>
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center border border-[#d0cfc8]">
                      <button
                        className="w-8 h-8 flex items-center justify-center hover:bg-black/5 font-mono text-sm"
                        onClick={() =>
                          setQty(
                            item.id,
                            item.selectedSize,
                            item.selectedColor,
                            item.qty - 1,
                          )
                        }
                      >
                        −
                      </button>
                      <span className="w-8 text-center font-mono text-sm">
                        {item.qty}
                      </span>
                      <button
                        className="w-8 h-8 flex items-center justify-center hover:bg-black/5 font-mono text-sm"
                        onClick={() =>
                          setQty(
                            item.id,
                            item.selectedSize,
                            item.selectedColor,
                            item.qty + 1,
                          )
                        }
                      >
                        +
                      </button>
                    </div>
                    <span className="font-mono text-sm font-bold">
                      {format(item.price * item.qty)}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() =>
                    removeItem(item.id, item.selectedSize, item.selectedColor)
                  }
                  className="self-start mt-1 text-gray-300 hover:text-site-fg transition-colors font-mono text-sm leading-none"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="px-6 py-5 border-t border-[#d0cfc8]">
            <div className="flex justify-between mb-1">
              <span className="font-mono text-xs text-gray-500">Subtotal</span>
              <span className="font-mono text-sm">{format(subtotal)}</span>
            </div>
            {bundle && (
              <div className="flex justify-between mb-1 text-green-600 dark:text-green-400">
                <span className="font-mono text-xs">{bundle.label}</span>
                <span className="font-mono text-xs">−{format(discount)}</span>
              </div>
            )}
            <div className="flex justify-between mb-4">
              <span className="font-mono text-xs text-gray-500">Shipping</span>
              <span className="font-mono text-xs text-gray-500">
                {shipping === 0 ? "FREE" : format(shipping)}
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#d0cfc8] mb-5">
              <span className="font-display text-xl font-bold uppercase">
                Total
              </span>
              <span className="font-display text-xl font-bold">
                {format(total)}
              </span>
            </div>
            <Link
              to="/checkout"
              onClick={close}
              className="block w-full bg-black text-white font-display font-bold uppercase text-sm tracking-widest py-4 text-center hover:bg-gray-900 transition-colors"
            >
              Checkout
            </Link>
            <button
              onClick={close}
              className="w-full mt-2 text-center font-mono text-xs text-gray-500 hover:text-site-fg transition-colors py-2"
            >
              Continue Shopping
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

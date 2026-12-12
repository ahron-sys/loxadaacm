import { useToast, type Toast } from "../store/toast"
import { useCart } from "../store/cart"
import ImageWithFallback from "./ImageWithFallback"

export function ToastMessage({
  toast,
  dismiss,
}: {
  toast: Toast
  dismiss: (id: number) => void
}) {
  return (
    <div className="pointer-events-auto flex items-start gap-3 bg-site-bg border border-site-border shadow-2xl px-4 py-3 max-w-xs w-full animate-fade-up">
      <span className={`flex-shrink-0 mt-0.5 ${ACCENT[toast.type]}`}>
        {ICONS[toast.type]}
      </span>
      <div className="flex-1 min-w-0">
        <p className="font-display font-bold uppercase text-sm leading-tight text-site-fg">
          {toast.title}
        </p>
        {toast.body && (
          <p className="font-mono text-xs text-site-muted mt-0.5 leading-relaxed">
            {toast.body}
          </p>
        )}
      </div>
      {toast.image && (
        <div className="w-10 h-12 flex-shrink-0 overflow-hidden bg-site-card">
          <ImageWithFallback
            src={toast.image}
            alt=""
            className="w-full h-full object-cover grayscale"
          />
        </div>
      )}
      <button
        onClick={() => dismiss(toast.id)}
        className="flex-shrink-0 text-site-muted hover:text-site-fg transition-colors font-mono text-sm leading-none mt-0.5"
        aria-label={`Dismiss ${toast.title} notification`}
      >
        ×
      </button>
    </div>
  )
}

const ICONS = {
  success: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M4.5 8L7 10.5L11.5 5.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  error: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M5.5 5.5L10.5 10.5M10.5 5.5L5.5 10.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  ),
  info: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.3" />
      <path
        d="M8 7v5M8 5v.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  ),
  wishlist: (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
      <path d="M8 14S1.5 10 1.5 6C1.5 4.067 3.067 2.5 5 2.5c1.054 0 2.02.5 2.667 1.3L8 4.2l.333-.4C9.02 3 9.946 2.5 11 2.5c1.933 0 3.5 1.567 3.5 3.5C14.5 10 8 14 8 14Z" />
    </svg>
  ),
}

const ACCENT = {
  success: "text-green-600 dark:text-green-400",
  error: "text-red-500",
  info: "text-blue-500",
  wishlist: "text-rose-500",
}

export default function Toaster() {
  const { toasts, dismiss } = useToast()
  const { isOpen } = useCart()

  if (isOpen) return null

  return (
    <div className="fixed bottom-6 right-4 z-[60] flex flex-col gap-2 items-end pointer-events-none">
      {toasts.map((toast) => (
        <ToastMessage key={toast.id} toast={toast} dismiss={dismiss} />
      ))}
    </div>
  )
}

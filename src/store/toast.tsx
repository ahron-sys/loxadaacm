import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from "react"

export type ToastType = "success" | "error" | "info" | "wishlist"

export interface Toast {
  id: number
  type: ToastType
  title: string
  body?: string
  image?: string
}

interface ToastContextValue {
  toasts: Toast[]
  add: (t: Omit<Toast, "id">) => void
  dismiss: (id: number) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)
let _nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((p) => p.filter((t) => t.id !== id))
  }, [])

  const add = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = _nextId++
      setToasts((p) => [...p.slice(-3), { ...t, id }])
      setTimeout(() => dismiss(id), 3500)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={{ toasts, add, dismiss }}>
      {children}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error("useToast must be inside ToastProvider")
  return ctx
}

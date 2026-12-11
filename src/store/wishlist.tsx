import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react"
import { PRODUCTS } from "../data/products"
import { readJson, writeJson } from "../utils/storage"

interface WishlistContextValue {
  ids: Set<number>
  toggle: (id: number) => void
  has: (id: number) => boolean
  count: number
}

const WishlistContext = createContext<WishlistContextValue | null>(null)

function load(): number[] {
  const saved = readJson<unknown[]>("kw_wishlist", [], Array.isArray)
  const productIds = new Set(PRODUCTS.map((product) => product.id))
  return [
    ...new Set(
      saved.filter(
        (id): id is number =>
          typeof id === "number" && Number.isInteger(id) && productIds.has(id),
      ),
    ),
  ]
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<Set<number>>(() => new Set(load()))

  useEffect(() => {
    const reset = () => setIds(new Set())
    window.addEventListener("loxada:customer-session-reset", reset)
    return () =>
      window.removeEventListener("loxada:customer-session-reset", reset)
  }, [])

  useEffect(() => {
    writeJson("kw_wishlist", [...ids])
  }, [ids])

  const toggle = (id: number) =>
    setIds((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })

  return (
    <WishlistContext.Provider
      value={{ ids, toggle, has: (id) => ids.has(id), count: ids.size }}
    >
      {children}
    </WishlistContext.Provider>
  )
}

export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error("useWishlist must be inside WishlistProvider")
  return ctx
}

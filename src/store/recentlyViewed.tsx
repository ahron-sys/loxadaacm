import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react"
import { PRODUCTS } from "../data/products"
import { readJson, writeJson } from "../utils/storage"

interface RecentlyViewedContextValue {
  ids: number[]
  push: (id: number) => void
}

const RecentlyViewedContext = createContext<RecentlyViewedContextValue | null>(
  null,
)

function load(): number[] {
  const saved = readJson<unknown[]>("kw_recent", [], Array.isArray)
  const productIds = new Set(PRODUCTS.map((product) => product.id))
  return [
    ...new Set(
      saved.filter(
        (id): id is number =>
          typeof id === "number" && Number.isInteger(id) && productIds.has(id),
      ),
    ),
  ].slice(0, 8)
}

export function RecentlyViewedProvider({ children }: { children: ReactNode }) {
  const [ids, setIds] = useState<number[]>(load)

  useEffect(() => {
    writeJson("kw_recent", ids)
  }, [ids])

  const push = (id: number) =>
    setIds((prev) => [id, ...prev.filter((i) => i !== id)].slice(0, 8))

  return (
    <RecentlyViewedContext.Provider value={{ ids, push }}>
      {children}
    </RecentlyViewedContext.Provider>
  )
}

export function useRecentlyViewed() {
  const ctx = useContext(RecentlyViewedContext)
  if (!ctx)
    throw new Error("useRecentlyViewed must be inside RecentlyViewedProvider")
  return ctx
}

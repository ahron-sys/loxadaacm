import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type ReactNode,
} from "react"
import { PRODUCTS, type Product, type Size } from "../data/products"
import { canAddToCart } from "../utils/cart"
import { readJson, writeJson } from "../utils/storage"

const CART_STORAGE_KEY = "kw_cart"

export interface CartItem extends Product {
  qty: number
  selectedSize: Size
  selectedColor: string
}

interface CartState {
  items: CartItem[]
  isOpen: boolean
}

interface PersistedCartItem {
  id: number
  size: Size
  color: string
  qty: number
}

function loadCart(): CartState {
  const parsed = readJson<unknown[]>(CART_STORAGE_KEY, [], Array.isArray)
  const reservedStock = new Map<string, number>()
  const items = parsed.flatMap((saved) => {
    if (!saved || typeof saved !== "object") return []
    const item = saved as Partial<PersistedCartItem> & {
      selectedSize?: Size
      selectedColor?: string
    }
    const product = PRODUCTS.find((candidate) => candidate.id === item.id)
    const size = item.size ?? item.selectedSize
    const requestedColor = item.color ?? item.selectedColor
    const color =
      typeof requestedColor === "string" &&
      product?.colors?.includes(requestedColor)
        ? requestedColor
        : (product?.colors?.[0] ?? "Ink Black")
    const requestedQty = Number(item.qty)
    const qty = Number.isFinite(requestedQty)
      ? Math.max(1, Math.floor(requestedQty))
      : 1

    if (!product || !size || !product.sizes.includes(size)) return []
    const stock = product.stock[size] ?? 0
    const stockKey = `${product.id}:${size}`
    const available = Math.max(0, stock - (reservedStock.get(stockKey) ?? 0))
    if (available <= 0) return []
    const acceptedQty = Math.min(qty, available)
    reservedStock.set(
      stockKey,
      (reservedStock.get(stockKey) ?? 0) + acceptedQty,
    )
    return [
      {
        ...product,
        qty: acceptedQty,
        selectedSize: size,
        selectedColor: color,
      },
    ]
  })

  return { items, isOpen: false }
}

type CartAction =
  | { type: "ADD"; product: Product; size: Size; color: string }
  | {
      type: "REMOVE"
      id: number
      size: Size
      color: string
    }
  | {
      type: "SET_QTY"
      id: number
      size: Size
      color: string
      qty: number
    }
  | { type: "CLEAR" }
  | { type: "OPEN" }
  | { type: "CLOSE" }

function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "ADD": {
      const existing = state.items.find(
        (i) =>
          i.id === action.product.id &&
          i.selectedSize === action.size &&
          i.selectedColor === action.color,
      )
      return {
        ...state,
        items: existing
          ? state.items.map((i) =>
              i.id === action.product.id &&
              i.selectedSize === action.size &&
              i.selectedColor === action.color
                ? { ...i, qty: i.qty + 1 }
                : i,
            )
          : [
              ...state.items,
              {
                ...action.product,
                qty: 1,
                selectedSize: action.size,
                selectedColor: action.color,
              },
            ],
        isOpen: true,
      }
    }
    case "REMOVE":
      return {
        ...state,
        items: state.items.filter(
          (i) =>
            !(
              i.id === action.id &&
              i.selectedSize === action.size &&
              i.selectedColor === action.color
            ),
        ),
      }
    case "SET_QTY":
      if (action.qty <= 0)
        return {
          ...state,
          items: state.items.filter(
            (i) =>
              !(
                i.id === action.id &&
                i.selectedSize === action.size &&
                i.selectedColor === action.color
              ),
          ),
        }
      return {
        ...state,
        items: state.items.flatMap((item) => {
          if (
            item.id !== action.id ||
            item.selectedSize !== action.size ||
            item.selectedColor !== action.color
          )
            return [item]
          const otherColorQty = state.items
            .filter(
              (other) =>
                other.id === action.id &&
                other.selectedSize === action.size &&
                other.selectedColor !== action.color,
            )
            .reduce((total, other) => total + other.qty, 0)
          const remainingStock = Math.max(
            0,
            (item.stock[action.size] ?? 0) - otherColorQty,
          )
          const qty = Math.min(Math.floor(action.qty), remainingStock)
          return qty > 0 ? [{ ...item, qty }] : []
        }),
      }
    case "CLEAR":
      return { ...state, items: [] }
    case "OPEN":
      return { ...state, isOpen: true }
    case "CLOSE":
      return { ...state, isOpen: false }
    default:
      return state
  }
}

interface CartContextValue {
  items: CartItem[]
  isOpen: boolean
  count: number
  subtotal: number
  addItem: (product: Product, size: Size, color?: string) => boolean
  removeItem: (id: number, size: Size, color: string) => void
  setQty: (id: number, size: Size, color: string, qty: number) => void
  clear: () => void
  open: () => void
  close: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, undefined, loadCart)

  useEffect(() => {
    const reset = () => dispatch({ type: "CLEAR" })
    window.addEventListener("loxada:customer-session-reset", reset)
    return () =>
      window.removeEventListener("loxada:customer-session-reset", reset)
  }, [])

  useEffect(() => {
    const persisted: PersistedCartItem[] = state.items.map((item) => ({
      id: item.id,
      size: item.selectedSize,
      color: item.selectedColor,
      qty: item.qty,
    }))

    writeJson(CART_STORAGE_KEY, persisted)
  }, [state.items])

  const value: CartContextValue = {
    items: state.items,
    isOpen: state.isOpen,
    count: state.items.reduce((s, i) => s + i.qty, 0),
    subtotal: state.items.reduce((s, i) => s + i.price * i.qty, 0),
    addItem: (
      product,
      size,
      color = product.colors?.[0] ?? "Signature Black",
    ) => {
      const stock = product.stock[size] ?? 0
      const currentQty = state.items
        .filter((item) => item.id === product.id && item.selectedSize === size)
        .reduce((total, item) => total + item.qty, 0)
      if (!canAddToCart(currentQty, stock)) return false
      dispatch({ type: "ADD", product, size, color })
      return true
    },
    removeItem: (id, size, color) =>
      dispatch({ type: "REMOVE", id, size, color }),
    setQty: (id, size, color, qty) =>
      dispatch({ type: "SET_QTY", id, size, color, qty }),
    clear: () => dispatch({ type: "CLEAR" }),
    open: () => dispatch({ type: "OPEN" }),
    close: () => dispatch({ type: "CLOSE" }),
  }

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error("useCart must be inside CartProvider")
  return ctx
}

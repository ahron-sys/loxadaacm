import type { CartItem } from "../store/cart"

interface BundleDiscount {
  label: string
  amount: number
}

export function getBundleDiscount(
  items: Pick<CartItem, "category" | "qty">[],
): BundleDiscount | null {
  const teeCount = items

    .filter((item) => item.category === "T-Shirts")

    .reduce((sum, item) => sum + item.qty, 0)

  const totalQty = items.reduce((sum, item) => sum + item.qty, 0)

  if (teeCount >= 2) return { label: "2 Tees Bundle", amount: 10 }

  if (totalQty >= 3) return { label: "3-Item Bundle", amount: 15 }

  return null
}

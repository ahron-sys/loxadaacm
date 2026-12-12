import { describe, expect, it } from "vitest"

import {
  getDefaultProductOption,
  hasAvailableStock,
  type Product,
} from "./products"

function product(stock: Partial<Record<"M" | "L", number>>): Product {
  return {
    id: 1,
    name: "Test product",
    series: "Test series",
    seriesSlug: "test-series",
    price: 100,
    category: "T-Shirts",
    images: ["https://example.test/product.jpg"],
    sizes: ["M", "L"],
    stock,
    description: "A production catalog product.",
    details: ["One", "Two", "Three", "Four"],
    materials: "Cotton",
    audience: ["Men", "Women"],
    fit: "Relaxed",
    modelInfo: "Test",
    weight: "250 g",
    origin: "Philippines",
    artwork: "Original",
    care: ["Wash cold"],
  }
}

describe("catalog stock helpers", () => {
  it("uses M when it is available", () => {
    expect(getDefaultProductOption(product({ M: 2, L: 0 }))).toBe("M")
  })

  it("reports availability from live variant quantities", () => {
    const catalogProduct = product({ M: 0, L: 3 })

    expect(hasAvailableStock(catalogProduct, "M")).toBe(false)
    expect(hasAvailableStock(catalogProduct, "L")).toBe(true)
    expect(hasAvailableStock(catalogProduct)).toBe(true)
  })
})

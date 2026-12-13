import { describe, expect, it } from "vitest"

import {
  getFeaturedProducts,
  getDefaultProductOption,
  hasAvailableStock,
  SERIES_LIST,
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

describe("featured product selection", () => {
  it("uses the populated catalog when selection runs after hydration", () => {
    const products = SERIES_LIST.slice(0, 2).map((series, index) => ({
      ...product({ M: index + 1 }),

      id: index + 1,

      series: series.name,

      seriesSlug: series.slug,
    }))

    expect(getFeaturedProducts(products)).toEqual(products)
  })
})

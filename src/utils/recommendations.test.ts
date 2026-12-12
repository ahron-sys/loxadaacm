import { describe, expect, it } from "vitest"

import type { Product } from "../data/products"

import { getRecommendations } from "./recommendations"

describe("product recommendations", () => {
  const products = ["NEW", "LIMITED", "FEATURED", "NEW", "LIMITED"].map(
    (tag, index) =>
      ({
        id: index + 1,
        name: `Product ${index + 1}`,
        series: "Series",
        seriesSlug: "series",
        price: 100,
        category: "T-Shirts",
        images: ["https://example.test/product.jpg"],
        tag,
        sizes: ["M"],
        stock: { M: 10 },
        description: "Description",
        details: ["One", "Two", "Three", "Four"],
        materials: "Cotton",
        audience: ["Men"],
        fit: "Relaxed",
        modelInfo: "Test",
        weight: "100 g",
        origin: "Philippines",
        artwork: "Original",
        care: ["Wash cold"],
      }) satisfies Product,
  )

  it("excludes viewed products and returns up to four related items", () => {
    const recommendations = getRecommendations(products, new Set(), [1])

    expect(recommendations).toHaveLength(4)

    expect(recommendations.some((product) => product.id === 1)).toBe(false)

    expect(recommendations[0].seriesSlug).toBe(products[0].seriesSlug)
  })

  it("uses tagged releases when there are no personal signals", () => {
    const recommendations = getRecommendations(products, new Set(), [])

    expect(recommendations).toHaveLength(4)

    expect(
      recommendations.every(
        (product) =>
          product.tag === "NEW" ||
          product.tag === "LIMITED",
      ),
    ).toBe(true)
  })
})

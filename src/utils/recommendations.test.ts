import { describe, expect, it } from "vitest"

import { PRODUCTS } from "../data/products"

import { getRecommendations } from "./recommendations"

describe("product recommendations", () => {
  it("excludes viewed products and returns up to four related items", () => {
    const recommendations = getRecommendations(PRODUCTS, new Set(), [1])

    expect(recommendations).toHaveLength(4)

    expect(recommendations.some((product) => product.id === 1)).toBe(false)

    expect(recommendations[0].seriesSlug).toBe(PRODUCTS[0].seriesSlug)
  })

  it("uses tagged releases when there are no personal signals", () => {
    const recommendations = getRecommendations(PRODUCTS, new Set(), [])

    expect(recommendations).toHaveLength(4)

    expect(
      recommendations.every(
        (product) =>
          product.tag === "NEW" ||
          product.tag === "LIMITED" ||
          product.isPlaceholder,
      ),
    ).toBe(true)
  })
})

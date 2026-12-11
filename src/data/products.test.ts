import { describe, expect, it } from "vitest"

import { mergeProductCatalog, PRODUCTS, SERIES_LIST } from "./products"

describe("anime merchandise catalog", () => {
  it("contains exactly 50 unique products across the ten requested series", () => {
    const ids = PRODUCTS.map((product) => product.id)

    expect(PRODUCTS).toHaveLength(50)

    expect(new Set(ids).size).toBe(50)

    expect(SERIES_LIST).toHaveLength(10)

    for (const series of SERIES_LIST) {
      expect(PRODUCTS.filter((product) => product.seriesSlug === series.slug))

        .toHaveLength(5)
    }
  })

  it("keeps product categories balanced and product details populated", () => {
    for (const category of [
      "Hoodies",

      "T-Shirts",

      "Figurines",

      "Collectibles",

      "Home & Print",
    ]) {
      expect(PRODUCTS.filter((product) => product.category === category))

        .toHaveLength(10)
    }

    expect(
      PRODUCTS.every(
        (product) =>
          product.name.length > 0 &&
          product.description.length > 0 &&
          product.details.length >= 4 &&
          product.materials.length > 0 &&
          product.images.length === 1 &&
          product.price > 0 &&
          !product.isPlaceholder,
      ),
    ).toBe(true)
  })

  it("uses product-focused descriptions while keeping disclosures in product details", () => {
    expect(
      PRODUCTS.every(
        (product) =>
          product.description.length > 80 &&
          !/\b(concept|licensed|official|pending confirmation)\b/i.test(
            product.description,
          ),
      ),
    ).toBe(true)

    expect(
      PRODUCTS.find((product) => product.category === "Hoodies")?.description,
    ).toContain("chest emblem")
    expect(
      PRODUCTS.find((product) => product.category === "Figurines")?.description,
    ).toContain("display base")
    expect(PRODUCTS[0].details).toContain(
      "LOXADA A.C.M. fan-inspired merchandise. Franchise trademarks and copyrights remain with their respective owners.",
    )
  })

  it("prices every product within the storefront range", () => {
    expect(PRODUCTS).toHaveLength(50)
    expect(
      PRODUCTS.every(
        (product) => product.price >= 599 && product.price <= 5999,
      ),
    ).toBe(true)
    expect(
      PRODUCTS.filter((product) => product.category === "T-Shirts").every(
        (product) => product.price === 599,
      ),
    ).toBe(true)
  })

  it("uses distinct local product images and linked franchise references", () => {
    expect(
      PRODUCTS.every(
        (product) =>
          product.images.length === 1 &&
          product.images[0].includes("product-images/"),
      ),
    ).toBe(true)

    expect(new Set(PRODUCTS.map((product) => product.images[0])).size).toBe(50)

    expect(
      SERIES_LIST.every((series) => series.officialUrl.startsWith("https://")),
    ).toBe(true)
  })

  it("keeps the canonical 50-product catalog while using database inventory", () => {
    const canonicalProduct = PRODUCTS[0]

    const alteredDatabaseProduct = {
      ...canonicalProduct,

      price: 999,

      stock: { ...canonicalProduct.stock, M: 2 },
    }

    const merged = mergeProductCatalog([
      alteredDatabaseProduct,

      { ...canonicalProduct, id: 51 },
    ])

    expect(merged).toHaveLength(50)

    expect(merged.map((product) => product.id)).toEqual(
      PRODUCTS.map((product) => product.id),
    )

    expect(merged[0].price).toBe(canonicalProduct.price)

    expect(merged[0].stock.M).toBe(2)
  })

  it("ignores inventory attached to pre-migration product records", () => {
    const canonicalProduct = PRODUCTS[0]

    const staleDatabaseProduct = {
      ...canonicalProduct,

      seriesSlug: "night-transit",

      category: "T-Shirts",

      stock: { M: 0 },
    }

    const merged = mergeProductCatalog([staleDatabaseProduct])

    expect(merged[0].seriesSlug).toBe(canonicalProduct.seriesSlug)

    expect(merged[0].stock).toEqual(canonicalProduct.stock)
  })
})

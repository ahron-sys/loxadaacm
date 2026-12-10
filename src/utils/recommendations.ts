import type { Product } from "../data/products"

export function getRecommendations(
  products: Product[],

  wishlistIds: ReadonlySet<number>,

  recentlyViewedIds: number[],
): Product[] {
  const referenceIds = new Set([...wishlistIds, ...recentlyViewedIds])

  const references = products.filter((product) => referenceIds.has(product.id))

  const candidates = products.filter((product) => !referenceIds.has(product.id))

  if (references.length === 0) {
    return products

      .filter(
        (product) =>
          product.tag === "NEW" ||
          product.tag === "LIMITED" ||
          product.isPlaceholder,
      )

      .slice(-4)
  }

  return candidates

    .map((product) => ({
      product,

      score: references.reduce((total, reference) => {
        if (product.seriesSlug === reference.seriesSlug) total += 5

        if (product.category === reference.category) total += 3

        if (
          product.audience.some((audience) =>
            reference.audience.includes(audience),
          )
        ) {
          total += 1
        }

        return total
      }, 0),
    }))

    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(Boolean(b.product.tag)) - Number(Boolean(a.product.tag)),
    )

    .slice(0, 4)

    .map((result) => result.product)
}

import { describe, expect, it } from "vitest"

import { canAddToCart } from "./cart"

describe("cart stock guard", () => {
  it("allows adds only while the requested variant has verified stock", () => {
    expect(canAddToCart(0, 1)).toBe(true)

    expect(canAddToCart(1, 1)).toBe(false)

    expect(canAddToCart(0, 0)).toBe(false)
  })

  it("rejects invalid quantities", () => {
    expect(canAddToCart(-1, 4)).toBe(false)

    expect(canAddToCart(1.5, 4)).toBe(false)

    expect(canAddToCart(0, Number.NaN)).toBe(false)
  })
})

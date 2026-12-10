import { describe, expect, it } from "vitest"

import { getBundleDiscount } from "./checkout"

describe("checkout rules", () => {
  it("applies the tee bundle before the general quantity bundle", () => {
    expect(
      getBundleDiscount([
        { category: "T-Shirts", qty: 2 },

        { category: "Hoodies", qty: 1 },
      ]),
    ).toEqual({ label: "2 Tees Bundle", amount: 10 })

    expect(getBundleDiscount([{ category: "Hoodies", qty: 3 }])).toEqual({
      label: "3-Item Bundle",
      amount: 15,
    })
  })
})

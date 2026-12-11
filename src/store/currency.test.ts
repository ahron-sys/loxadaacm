import { describe, expect, it } from "vitest"

import { formatCurrencyAmount } from "./currency"

describe("currency formatting", () => {
  it("uses PHP as the catalog base currency and rounds whole pesos", () => {
    expect(formatCurrencyAmount(2499, "PHP")).toBe("₱2,499")
  })

  it("converts PHP catalog prices for the USD selector", () => {
    expect(formatCurrencyAmount(2499, "USD")).toBe("$43.09")
  })
})

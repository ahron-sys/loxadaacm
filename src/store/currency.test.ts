import { describe, expect, it } from "vitest"

import { formatCurrencyAmount } from "./currency"

describe("currency formatting", () => {
  it("converts USD base prices to PHP and rounds to whole pesos", () => {
    expect(formatCurrencyAmount(88, "PHP")).toBe("₱5,104")
  })

  it("keeps USD formatting available in the currency selector", () => {
    expect(formatCurrencyAmount(88, "USD")).toBe("$88.00")
  })
})

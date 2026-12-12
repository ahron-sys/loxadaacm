import { describe, expect, it } from "vitest"

import { formatCurrencyAmount } from "./currency"

describe("currency formatting", () => {
  it("formats catalog prices as whole Philippine pesos", () => {
    expect(formatCurrencyAmount(2499)).toBe("₱2,499")
    expect(formatCurrencyAmount(2499.6)).toBe("₱2,500")
  })
})

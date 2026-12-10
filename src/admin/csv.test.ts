import { describe, expect, it } from "vitest"

import { csvCell } from "./csv"

describe("csvCell", () => {
  it("quotes values and escapes embedded quotes", () => {
    expect(csvCell('Anime "archive"')).toBe('"Anime ""archive"""')
  })

  it("neutralizes spreadsheet formulas after leading whitespace", () => {
    expect(csvCell("  =1+1")).toBe('"\'  =1+1"')

    expect(csvCell("@SUM(A1:A2)")).toBe('"\'@SUM(A1:A2)"')
  })
})

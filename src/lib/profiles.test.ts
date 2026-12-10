import { describe, expect, it } from "vitest"

import { readProfile } from "./profiles"

describe("readProfile", () => {
  it("accepts manager profiles", () => {
    expect(
      readProfile({ full_name: "Store Manager", role: "manager" }),
    ).toEqual({
      full_name: "Store Manager",

      role: "manager",
    })
  })

  it("continues accepting existing administrator profiles", () => {
    expect(
      readProfile({ full_name: "Legacy Admin", role: "admin" })?.role,
    ).toBe("admin")
  })
})

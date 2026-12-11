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

  it("accepts account contact and preference fields", () => {
    expect(
      readProfile({
        full_name: "Store Manager",
        role: "manager",
        phone: "+639171234567",
        preferred_theme: "dark",
        preferred_currency: "JPY",
      }),
    ).toEqual({
      full_name: "Store Manager",
      role: "manager",
      phone: "+639171234567",
      preferred_theme: "dark",
      preferred_currency: "JPY",
    })
  })

  it("rejects unsupported account preferences", () => {
    expect(() =>
      readProfile({
        full_name: "Customer",
        role: "customer",
        preferred_theme: "neon",
      }),
    ).toThrow("Supabase returned an invalid profile.")
  })
})

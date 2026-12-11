export type ProfileRole = "customer" | "admin" | "manager"
export type ProfileTheme = "light" | "dark"
export type ProfileCurrency = "PHP" | "USD" | "JPY" | "EUR" | "GBP"

export interface Profile {
  full_name: string

  role: ProfileRole

  phone?: string

  preferred_theme?: ProfileTheme | null

  preferred_currency?: ProfileCurrency | null
}

export function readProfile(value: unknown): Profile | null {
  if (value === null) return null

  if (typeof value !== "object" || value === null) {
    throw new Error("Supabase returned an invalid profile.")
  }

  const record = value as Record<string, unknown>

  const preferredTheme =
    record.preferred_theme === "light" || record.preferred_theme === "dark"
      ? record.preferred_theme
      : null
  const preferredCurrency =
    record.preferred_currency === "PHP" ||
    record.preferred_currency === "USD" ||
    record.preferred_currency === "JPY" ||
    record.preferred_currency === "EUR" ||
    record.preferred_currency === "GBP"
      ? record.preferred_currency
      : null

  if (
    typeof record.full_name !== "string" ||
    (record.role !== "customer" &&
      record.role !== "admin" &&
      record.role !== "manager") ||
    (record.phone !== undefined && typeof record.phone !== "string") ||
    (record.preferred_theme !== undefined &&
      record.preferred_theme !== null &&
      preferredTheme === null) ||
    (record.preferred_currency !== undefined &&
      record.preferred_currency !== null &&
      preferredCurrency === null)
  ) {
    throw new Error("Supabase returned an invalid profile.")
  }

  return {
    full_name: record.full_name,

    role: record.role,

    ...(typeof record.phone === "string" ? { phone: record.phone } : {}),

    ...(record.preferred_theme !== undefined
      ? { preferred_theme: preferredTheme }
      : {}),

    ...(record.preferred_currency !== undefined
      ? { preferred_currency: preferredCurrency }
      : {}),
  }
}

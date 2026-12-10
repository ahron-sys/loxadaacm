export type ProfileRole = "customer" | "admin" | "manager"

export interface Profile {
  full_name: string

  role: ProfileRole
}

export function readProfile(value: unknown): Profile | null {
  if (value === null) return null

  if (typeof value !== "object" || value === null) {
    throw new Error("Supabase returned an invalid profile.")
  }

  const record = value as Record<string, unknown>

  if (
    typeof record.full_name !== "string" ||
    (record.role !== "customer" &&
      record.role !== "admin" &&
      record.role !== "manager")
  ) {
    throw new Error("Supabase returned an invalid profile.")
  }

  return {
    full_name: record.full_name,

    role: record.role,
  }
}

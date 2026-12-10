import { redirect } from "react-router"

import { readProfile } from "../lib/profiles"

import { getSupabaseClient } from "../lib/supabase"

export async function isAdminAuthenticated(): Promise<boolean> {
  const client = getSupabaseClient()

  const {
    data: { session },

    error: sessionError,
  } = await client.auth.getSession()

  if (sessionError) throw sessionError

  if (!session) return false

  const { data: profileData, error } = await client

    .from("profiles")

    .select("full_name, role")

    .eq("id", session.user.id)

    .maybeSingle()

  if (error) throw error

  const profile = readProfile(profileData)

  return profile?.role === "manager" || profile?.role === "admin"
}

export async function endAdminSession(): Promise<void> {
  const { error } = await getSupabaseClient().auth.signOut()

  if (error) throw error
}

export async function requireAdmin() {
  if (!(await isAdminAuthenticated())) {
    throw redirect("/admin/login")
  }

  return null
}

export async function redirectAuthenticatedAdmin() {
  if (await isAdminAuthenticated()) {
    throw redirect("/admin")
  }

  return null
}

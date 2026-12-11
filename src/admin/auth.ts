import { redirect } from "react-router"

import { readProfile } from "../lib/profiles"

import {
  getSupabaseClient,
  hasInviteCallbackAtStartup,
} from "../lib/supabase"

export function invitePasswordSetupPath(search: string, hash: string) {
  const searchParams = new URLSearchParams(search)
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""))

  if (
    searchParams.get("type") !== "invite" &&
    hashParams.get("type") !== "invite"
  ) {
    return null
  }

  searchParams.set("flow", "invite")

  return `/reset-password?${searchParams.toString()}${hash}`
}

export function redirectInviteToPasswordSetup() {
  const path = invitePasswordSetupPath(
    window.location.search,
    window.location.hash,
  )

  if (path) throw redirect(path)

  if (hasInviteCallbackAtStartup()) {
    throw redirect("/reset-password?flow=invite")
  }

  return null
}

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
  redirectInviteToPasswordSetup()

  if (!(await isAdminAuthenticated())) {
    throw redirect("/admin/login")
  }

  return null
}

export async function redirectAuthenticatedAdmin() {
  redirectInviteToPasswordSetup()

  if (await isAdminAuthenticated()) {
    throw redirect("/admin")
  }

  return null
}

import { createClient } from "@supabase/supabase-js"

const projectUrl = import.meta.env.VITE_SUPABASE_URL

const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const inviteCallbackAtStartup = (() => {
  if (typeof window === "undefined") return false

  const searchParams = new URLSearchParams(window.location.search)
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""))

  return (
    searchParams.get("type") === "invite" || hashParams.get("type") === "invite"
  )
})()

export const supabase =
  projectUrl && publishableKey ? createClient(projectUrl, publishableKey) : null

export function hasInviteCallbackAtStartup() {
  return inviteCallbackAtStartup
}

export function getSupabaseClient() {
  if (!supabase) {
    throw new Error(
      "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.",
    )
  }

  return supabase
}

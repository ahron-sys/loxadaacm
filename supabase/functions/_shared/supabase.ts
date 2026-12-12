export interface SupabaseConfig {
  url: string
  serviceRoleKey: string
  anonKey: string
}

export function getSupabaseConfig(): SupabaseConfig {
  const url = Deno.env.get("SUPABASE_URL")
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")

  if (!url || !serviceRoleKey || !anonKey) {
    throw new Error("Supabase edge-function configuration is incomplete.")
  }

  return { url: url.replace(/\/$/, ""), serviceRoleKey, anonKey }
}

export async function getAuthenticatedUser(
  config: SupabaseConfig,
  authorization: string | null,
): Promise<{ id: string; email?: string }> {
  if (!authorization?.startsWith("Bearer ")) {
    throw new Error("Authentication is required.")
  }

  const response = await fetch(`${config.url}/auth/v1/user`, {
    headers: {
      apikey: config.anonKey,
      Authorization: authorization,
    },
  })

  if (!response.ok) {
    throw new Error("Authentication is invalid or expired.")
  }

  const user = await response.json()
  if (typeof user.id !== "string") {
    throw new Error("Authenticated user is invalid.")
  }

  return user
}

export async function supabaseRequest(
  config: SupabaseConfig,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set("apikey", config.serviceRoleKey)
  headers.set("Authorization", `Bearer ${config.serviceRoleKey}`)
  headers.set("Content-Type", "application/json")

  return fetch(`${config.url}${path}`, {
    ...init,
    headers,
  })
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  })
}

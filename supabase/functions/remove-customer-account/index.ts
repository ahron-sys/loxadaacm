import {
  getAuthenticatedUser,
  getSupabaseConfig,
  supabaseRequest,
} from "../_shared/supabase.ts"

interface ProfileRow {
  role: string
}

interface RedactionResult {
  redacted_orders: number

  redacted_returns: number

  redacted_payments: number

  redacted_payment_events: number
}

const corsHeaders = {
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",

  "Access-Control-Allow-Methods": "POST, OPTIONS",

  "Access-Control-Allow-Origin": "*",

  "Cache-Control": "no-store",

  Vary: "Origin",
}

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,

    headers: {
      ...corsHeaders,

      "Content-Type": "application/json",
    },
  })
}

async function updateBan(
  config: ReturnType<typeof getSupabaseConfig>,

  userId: string,

  duration: "876000h" | "none",
) {
  const result = await supabaseRequest(
    config,

    `/auth/v1/admin/users/${encodeURIComponent(userId)}`,

    {
      method: "PUT",

      body: JSON.stringify({ ban_duration: duration }),
    },
  )

  if (!result.ok) {
    throw new Error("Unable to block customer sign-in.")
  }
}

async function redactCustomerRecords(
  config: ReturnType<typeof getSupabaseConfig>,

  authorization: string,

  userId: string,
): Promise<RedactionResult> {
  const result = await fetch(
    `${config.url}/rest/v1/rpc/redact_customer_account_records`,

    {
      method: "POST",

      headers: {
        apikey: config.anonKey,

        Authorization: authorization,

        "Content-Type": "application/json",
      },

      body: JSON.stringify({ p_user_id: userId }),
    },
  )

  if (!result.ok) {
    throw new Error("Unable to redact customer order details.")
  }

  const rows: unknown = await result.json()

  if (!Array.isArray(rows) || !rows[0] || typeof rows[0] !== "object") {
    throw new Error("The order redaction result was invalid.")
  }

  const firstRow = rows[0] as Record<string, unknown>

  if (
    typeof firstRow.redacted_orders !== "number" ||
    typeof firstRow.redacted_returns !== "number" ||
    typeof firstRow.redacted_payments !== "number" ||
    typeof firstRow.redacted_payment_events !== "number"
  ) {
    throw new Error("The order redaction result was invalid.")
  }

  return {
    redacted_orders: firstRow.redacted_orders,

    redacted_returns: firstRow.redacted_returns,

    redacted_payments: firstRow.redacted_payments,

    redacted_payment_events: firstRow.redacted_payment_events,
  }
}

async function markRemovalPending(
  config: ReturnType<typeof getSupabaseConfig>,
  authorization: string,
  userId: string,
) {
  const result = await fetch(
    `${config.url}/rest/v1/rpc/mark_customer_account_removal_pending`,
    {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        Authorization: authorization,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_user_id: userId }),
    },
  )

  if (!result.ok) {
    throw new Error("Unable to record the account-removal request.")
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  if (request.method !== "POST") {
    return response({ error: "Method not allowed." }, 405)
  }

  try {
    const config = getSupabaseConfig()

    const authorization = request.headers.get("Authorization")

    let user: { id: string }

    try {
      user = await getAuthenticatedUser(config, authorization)
    } catch {
      return response({ error: "Authentication is required." }, 401)
    }
    if (!authorization) {
      return response({ error: "Authentication is required." }, 401)
    }

    let body: unknown

    try {
      body = await request.json()
    } catch {
      return response({ error: "A valid account ID is required." }, 400)
    }

    const profileId =
      body && typeof body === "object" && "profile_id" in body
        ? body.profile_id
        : null

    if (
      typeof profileId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        profileId,
      )
    ) {
      return response(
        { error: "A valid customer account ID is required." },
        400,
      )
    }

    if (profileId === user.id) {
      return response({ error: "You cannot remove your own account." }, 403)
    }

    const actorResponse = await supabaseRequest(
      config,

      `/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(user.id)}&limit=1`,
    )

    if (!actorResponse.ok) {
      throw new Error("Unable to verify manager permissions.")
    }

    const actorProfiles = (await actorResponse.json()) as ProfileRow[]

    if (
      !actorProfiles[0] ||
      !["admin", "manager"].includes(actorProfiles[0].role)
    ) {
      return response(
        { error: "Manager access is required to remove customer accounts." },

        403,
      )
    }

    const targetResponse = await supabaseRequest(
      config,

      `/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(profileId)}&limit=1`,
    )

    if (!targetResponse.ok) {
      throw new Error("Unable to load the customer account.")
    }

    const targetProfiles = (await targetResponse.json()) as ProfileRow[]

    if (!targetProfiles[0]) {
      return response({ error: "Customer account was not found." }, 404)
    }

    if (targetProfiles[0].role !== "customer") {
      return response(
        { error: "Only customer accounts can be removed here." },

        403,
      )
    }

    await markRemovalPending(config, authorization, profileId)

    try {
      await updateBan(config, profileId, "876000h")
    } catch (error) {
      console.error("Customer sign-in could not be blocked.", error)
      return response(
        {
          pending: true,
          message:
            "The removal request is recorded, but customer sign-in could not be blocked. No order data was changed; retry removal to continue.",
        },
        202,
      )
    }

    let redaction: RedactionResult
    try {
      redaction = await redactCustomerRecords(config, authorization, profileId)
    } catch (error) {
      console.error("Customer order data redaction failed.", error)
      return response(
        {
          pending: true,
          message:
            "Sign-in is blocked, but order details could not be redacted. Retry removal to continue; the account remains blocked.",
        },
        202,
      )
    }

    const deleteResponse = await supabaseRequest(
      config,

      `/auth/v1/admin/users/${encodeURIComponent(profileId)}`,

      { method: "DELETE" },
    )

    if (!deleteResponse.ok) {
      console.error("Customer auth account deletion failed.")

      return response(
        {
          pending: true,

          message:
            "Sign-in is blocked and order personal details are redacted, but the profile could not be deleted. Retry removal to finish.",
        },

        202,
      )
    }

    return response({
      removed: true,

      redacted_orders: redaction.redacted_orders,

      redacted_returns: redaction.redacted_returns,
    })
  } catch (error) {
    console.error("remove-customer-account failed.", error)

    return response(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to remove the customer account.",
      },

      500,
    )
  }
})

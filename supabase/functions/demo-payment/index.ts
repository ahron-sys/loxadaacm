// Test-mode GCash payment: no money moves. The order is recorded through the
// same database routine as a real provider webhook. Set the DEMO_PAYMENTS
// secret to "off" to disable it.
import {
  getAuthenticatedUser,
  getSupabaseConfig,
  supabaseRequest,
} from "../_shared/supabase.ts"

interface OrderRow {
  id: string
  user_id: string
  payment_method: string
  payment_status: string
  currency: string
  total: number
  is_synthetic: boolean
}

const headers = {
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
}

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers })
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers })

  try {
    if (request.method !== "POST") {
      return response({ error: "Method not allowed." }, 405)
    }

    if (
      Deno.env.get("DEMO_PAYMENTS") === "off" ||
      Deno.env.get("STRIPE_SECRET_KEY")?.startsWith("sk_live_")
    ) {
      return response({ error: "Test payments are turned off." }, 403)
    }

    const config = getSupabaseConfig()
    const user = await getAuthenticatedUser(
      config,
      request.headers.get("Authorization"),
    )

    const orderId = (await request.json())?.order_id
    if (typeof orderId !== "string") {
      return response({ error: "A valid order ID is required." }, 400)
    }

    const orderResponse = await supabaseRequest(
      config,
      `/rest/v1/orders?select=id,user_id,payment_method,payment_status,currency,total,is_synthetic&id=eq.${encodeURIComponent(orderId)}&limit=1`,
    )
    if (!orderResponse.ok) throw new Error("Unable to load the order.")

    const [order] = (await orderResponse.json()) as OrderRow[]
    if (!order || order.user_id !== user.id || order.is_synthetic) {
      return response({ error: "Order not found." }, 404)
    }
    if (order.payment_method !== "gcash") {
      return response({ error: "Only GCash orders can be paid here." }, 409)
    }
    if (order.payment_status === "paid") return response({ paid: true })
    if (order.payment_status !== "pending") {
      return response({ error: "This order is no longer awaiting payment." }, 409)
    }

    const paymentResponse = await supabaseRequest(
      config,
      "/rest/v1/rpc/record_payment_event",
      {
        method: "POST",
        body: JSON.stringify({
          p_order_id: order.id,
          p_provider: "demo",
          p_provider_event_id: `demo-event-${order.id}`,
          p_provider_payment_id: `demo-${order.id}`,
          p_provider_session_id: null,
          p_event_type: "payment_succeeded",
          p_amount: order.total,
          p_currency: order.currency,
          p_payload: { demo: true, external_payment: false },
        }),
      },
    )
    if (!paymentResponse.ok) {
      console.error("Demo payment failed.", await paymentResponse.text())
      throw new Error("Unable to record the payment.")
    }

    return response({ paid: true })
  } catch (error) {
    console.error("demo-payment failed.", error)
    return response(
      { error: error instanceof Error ? error.message : "Payment failed." },
      500,
    )
  }
})

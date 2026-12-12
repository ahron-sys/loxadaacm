import {
  getAuthenticatedUser,
  getSupabaseConfig,
  jsonResponse,
  supabaseRequest,
} from "../_shared/supabase.ts"

interface PaymentRow {
  provider_payment_id: string | null
  status: string
  amount: number
  currency: string
}

interface ProfileRow {
  role: string
}

Deno.serve(async (request) => {
  try {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed." }, 405)
    }

    const config = getSupabaseConfig()
    const user = await getAuthenticatedUser(
      config,
      request.headers.get("Authorization"),
    )
    const profileResponse = await supabaseRequest(
      config,
      `/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(user.id)}&limit=1`,
    )
    if (!profileResponse.ok) {
      throw new Error("Unable to verify manager permissions.")
    }
    const profiles = (await profileResponse.json()) as ProfileRow[]
    if (
      !profiles[0] ||
      !["admin", "manager"].includes(profiles[0].role)
    ) {
      return jsonResponse({ error: "Administrator access is required." }, 403)
    }

    const body = await request.json()
    const orderId = body?.order_id
    if (typeof orderId !== "string") {
      return jsonResponse({ error: "A valid order ID is required." }, 400)
    }

    const paymentResponse = await supabaseRequest(
      config,
      `/rest/v1/payments?select=provider_payment_id,status,amount,currency&order_id=eq.${encodeURIComponent(orderId)}&provider=eq.stripe&status=eq.succeeded&order=created_at.desc&limit=1`,
    )
    if (!paymentResponse.ok) {
      throw new Error("Unable to load the payment.")
    }
    const payments = (await paymentResponse.json()) as PaymentRow[]
    const payment = payments[0]
    if (!payment?.provider_payment_id) {
      return jsonResponse(
        { error: "No succeeded provider payment was found for this order." },
        409,
      )
    }

    const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY")
    if (!stripeSecretKey) {
      throw new Error("STRIPE_SECRET_KEY is not configured.")
    }

    const refundResponse = await fetch("https://api.stripe.com/v1/refunds", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": `refund-order:${orderId}`,
      },
      body: new URLSearchParams({
        payment_intent: payment.provider_payment_id,
        amount: String(Math.round(Number(payment.amount) * 100)),
        reason: "requested_by_customer",
      }).toString(),
    })

    if (!refundResponse.ok) {
      const detail = await refundResponse.text()
      console.error("Stripe refund failed.", detail)
      throw new Error("Payment provider rejected the refund.")
    }

    return jsonResponse({ refunded: true })
  } catch (error) {
    console.error("refund-payment failed.", error)
    return jsonResponse(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to refund the payment.",
      },
      500,
    )
  }
})

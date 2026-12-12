import {
  getAuthenticatedUser,
  getSupabaseConfig,
  jsonResponse,
  supabaseRequest,
} from "../_shared/supabase.ts"

interface OrderRow {
  id: string

  user_id: string

  payment_method: string

  payment_status: string

  currency: string

  total: number

  order_number: string
}

interface PaymentRow {
  metadata?: {
    checkout_url?: string
  }
}

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)

  if (!value) throw new Error(`${name} is not configured.`)

  return value
}

function formBody(values: Record<string, string>): string {
  return new URLSearchParams(values).toString()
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

    const body = await request.json()

    const orderId = body?.order_id

    if (typeof orderId !== "string") {
      return jsonResponse({ error: "A valid order ID is required." }, 400)
    }

    const orderResponse = await supabaseRequest(
      config,

      `/rest/v1/orders?select=id,user_id,payment_method,payment_status,currency,total,order_number&id=eq.${encodeURIComponent(orderId)}&limit=1`,
    )

    if (!orderResponse.ok) {
      throw new Error("Unable to load the order.")
    }

    const orders = (await orderResponse.json()) as OrderRow[]

    const order = orders[0]

    if (!order || order.user_id !== user.id) {
      return jsonResponse({ error: "Order not found." }, 404)
    }

    if (order.payment_method !== "gcash") {
      return jsonResponse(
        { error: "Only GCash orders can create a payment session." },

        409,
      )
    }

    if (order.payment_status !== "pending") {
      return jsonResponse(
        { error: "This order is no longer awaiting payment." },

        409,
      )
    }

    const existingResponse = await supabaseRequest(
      config,

      `/rest/v1/payments?select=metadata&order_id=eq.${encodeURIComponent(order.id)}&provider=eq.stripe&status=eq.pending&order=created_at.desc&limit=1`,
    )

    if (!existingResponse.ok) {
      throw new Error("Unable to inspect existing payment sessions.")
    }

    const existingPayments = (await existingResponse.json()) as PaymentRow[]

    const existingUrl = existingPayments[0]?.metadata?.checkout_url

    if (existingUrl) {
      return jsonResponse({ checkout_url: existingUrl })
    }

    const stripeSecretKey = requiredEnv("STRIPE_SECRET_KEY")

    const appUrl = requiredEnv("APP_URL").replace(/\/$/, "")

    const sessionResponse = await fetch(
      "https://api.stripe.com/v1/checkout/sessions",
      {
        method: "POST",

        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,

          "Content-Type": "application/x-www-form-urlencoded",

          "Idempotency-Key": `order:${order.id}`,
        },

        body: formBody({
          mode: "payment",

          success_url: `${appUrl}/account/orders/${order.id}?payment=success`,

          cancel_url: `${appUrl}/checkout?payment=cancelled`,

          customer_email: user.email ?? "",

          "payment_method_types[0]": "gcash",

          "line_items[0][quantity]": "1",

          "line_items[0][price_data][currency]": order.currency.toLowerCase(),

          "line_items[0][price_data][unit_amount]": String(
            Math.round(Number(order.total) * 100),
          ),

          "line_items[0][price_data][product_data][name]": `Order ${order.order_number}`,

          client_reference_id: order.id,

          "metadata[order_id]": order.id,

          "metadata[order_number]": order.order_number,

          "payment_intent_data[metadata][order_id]": order.id,
        }),
      },
    )

    if (!sessionResponse.ok) {
      const detail = await sessionResponse.text()

      console.error("Stripe session creation failed.", detail)

      throw new Error("Payment provider rejected the checkout session.")
    }

    const session = await sessionResponse.json()

    if (typeof session.id !== "string" || typeof session.url !== "string") {
      throw new Error("Payment provider returned an invalid session.")
    }

    const paymentResponse = await supabaseRequest(
      config,

      "/rest/v1/payments",

      {
        method: "POST",

        headers: {
          Prefer: "return=minimal",
        },

        body: JSON.stringify({
          order_id: order.id,

          provider: "stripe",

          provider_session_id: session.id,

          amount: order.total,

          currency: order.currency,

          status: "pending",

          idempotency_key: `stripe-session:${session.id}`,

          metadata: {
            checkout_url: session.url,
          },
        }),
      },
    )

    if (!paymentResponse.ok) {
      const detail = await paymentResponse.text()

      console.error("Payment record creation failed.", detail)

      throw new Error("Unable to record the payment session.")
    }

    return jsonResponse({ checkout_url: session.url })
  } catch (error) {
    console.error("create-payment-session failed.", error)

    return jsonResponse(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to create a payment session.",
      },

      500,
    )
  }
})

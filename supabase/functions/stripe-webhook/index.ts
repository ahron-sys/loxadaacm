import {
  getSupabaseConfig,
  jsonResponse,
  supabaseRequest,
} from "../_shared/supabase.ts"

interface StripeEvent {
  id: string

  type: string

  data: {
    object: Record<string, unknown>
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)

    .map((byte) => byte.toString(16).padStart(2, "0"))

    .join("")
}

async function verifySignature(
  rawBody: string,

  signatureHeader: string | null,

  secret: string,
): Promise<boolean> {
  if (!signatureHeader) return false

  const parts = Object.fromEntries(
    signatureHeader

      .split(",")

      .map((part) => part.trim().split("=", 2))

      .filter((part) => part.length === 2),
  )

  const timestamp = parts.t

  const expectedSignature = parts.v1

  if (!timestamp || !expectedSignature) return false

  const ageSeconds = Math.abs(Date.now() / 1000 - Number(timestamp))

  if (!Number.isFinite(ageSeconds) || ageSeconds > 300) return false

  const key = await crypto.subtle.importKey(
    "raw",

    new TextEncoder().encode(secret),

    { name: "HMAC", hash: "SHA-256" },

    false,

    ["sign"],
  )

  const signature = await crypto.subtle.sign(
    "HMAC",

    key,

    new TextEncoder().encode(`${timestamp}.${rawBody}`),
  )

  return bytesToHex(new Uint8Array(signature)) === expectedSignature
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null
}

Deno.serve(async (request) => {
  try {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed." }, 405)
    }

    const rawBody = await request.text()

    const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET")

    if (!webhookSecret) {
      throw new Error("STRIPE_WEBHOOK_SECRET is not configured.")
    }

    if (
      !(await verifySignature(
        rawBody,

        request.headers.get("Stripe-Signature"),

        webhookSecret,
      ))
    ) {
      return jsonResponse({ error: "Invalid webhook signature." }, 400)
    }

    const event = JSON.parse(rawBody) as StripeEvent

    const object = event.data.object

    const metadata =
      object.metadata && typeof object.metadata === "object"
        ? object.metadata as Record<string, unknown>
        : {}

    let orderId = stringValue(metadata.order_id)

    let eventType: string | null = null

    let providerPaymentId: string | null = null

    let providerSessionId: string | null = null

    let amount: number | null = null

    let currency: string | null = null

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      eventType = "payment_succeeded"

      providerPaymentId = stringValue(object.payment_intent)

      providerSessionId = stringValue(object.id)

      amount =
        typeof object.amount_total === "number"
          ? object.amount_total / 100
          : null

      currency =
        typeof object.currency === "string"
          ? object.currency.toUpperCase()
          : null
    } else if (event.type === "checkout.session.async_payment_failed") {
      eventType = "payment_failed"

      providerSessionId = stringValue(object.id)

      amount =
        typeof object.amount_total === "number"
          ? object.amount_total / 100
          : null

      currency =
        typeof object.currency === "string"
          ? object.currency.toUpperCase()
          : null
    } else if (event.type === "charge.refunded") {
      eventType = "payment_refunded"

      providerPaymentId = stringValue(object.payment_intent)

      amount =
        typeof object.amount_refunded === "number"
          ? object.amount_refunded / 100
          : null

      currency =
        typeof object.currency === "string"
          ? object.currency.toUpperCase()
          : null
    }

    if (!orderId && providerPaymentId) {
      const config = getSupabaseConfig()

      const paymentResponse = await supabaseRequest(
        config,

        `/rest/v1/payments?select=order_id&provider=eq.stripe&provider_payment_id=eq.${encodeURIComponent(providerPaymentId)}&limit=1`,
      )

      if (!paymentResponse.ok) {
        const detail = await paymentResponse.text()

        console.error("Unable to resolve payment order.", detail)

        return jsonResponse(
          { error: "Payment order could not be resolved." },
          500,
        )
      }

      const payments = (await paymentResponse.json()) as { order_id: string }[]

      orderId = payments[0]?.order_id ?? null
    }

    if (!orderId) {
      return jsonResponse({ received: true })
    }

    if (
      !eventType ||
      amount === null ||
      !currency ||
      (!providerPaymentId && !providerSessionId)
    ) {
      return jsonResponse({ received: true })
    }

    const config = getSupabaseConfig()

    const rpcResponse = await supabaseRequest(
      config,

      "/rest/v1/rpc/record_payment_event",

      {
        method: "POST",

        body: JSON.stringify({
          p_order_id: orderId,

          p_provider: "stripe",

          p_provider_event_id: event.id,

          p_provider_payment_id: providerPaymentId,

          p_provider_session_id: providerSessionId,

          p_event_type: eventType,

          p_amount: amount,

          p_currency: currency,

          p_payload: object,
        }),
      },
    )

    if (!rpcResponse.ok) {
      const detail = await rpcResponse.text()

      console.error("Payment event processing failed.", detail)

      return jsonResponse(
        { error: "Payment event could not be processed." },
        500,
      )
    }

    return jsonResponse({ received: true })
  } catch (error) {
    console.error("stripe-webhook failed.", error)

    return jsonResponse(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to process payment webhook.",
      },

      500,
    )
  }
})

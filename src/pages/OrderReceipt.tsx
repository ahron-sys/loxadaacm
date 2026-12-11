import { useEffect, useState } from "react"

import { Link, Navigate, useParams } from "react-router"

import { getSupabaseClient } from "../lib/supabase"

import {
  readCustomerOrders,
  type CustomerOrder,
  type CustomerPaymentStatus,
} from "../customer/orders"

import useDocumentMetadata from "../hooks/useDocumentMetadata"

import { useCurrency } from "../store/currency"

import { useCustomerAuth } from "../store/customerAuth"

const PAYMENT_LABELS: Record<CustomerPaymentStatus, string> = {
  pending: "Payment pending",

  paid: "Payment confirmed",

  failed: "Payment failed",

  refunded: "Refunded",
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "long",

    timeStyle: "short",
  }).format(new Date(value))
}

export default function OrderReceipt() {
  useDocumentMetadata()

  const { id } = useParams<{ id: string }>()

  const { isAuthenticated, authLoading } = useCustomerAuth()

  const { format } = useCurrency()

  const [order, setOrder] = useState<CustomerOrder | null>(null)

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState("")

  useEffect(() => {
    if (authLoading || !isAuthenticated || !id) return

    let active = true

    const loadOrder = async () => {
      setLoading(true)

      setError("")

      try {
        const { data, error: queryError } = await getSupabaseClient()

          .from("orders")

          .select(
            "id, order_number, status, payment_status, payment_method, payment_reference, currency, subtotal, discount, shipping_cost, total, delivery_method, shipping_address, created_at, order_items(product_name, quantity, selected_size, selected_color, unit_price)",
          )

          .eq("id", id)

          .maybeSingle()

        if (queryError) throw queryError

        const [nextOrder] = readCustomerOrders(data ? [data] : [])

        if (active) setOrder(nextOrder ?? null)
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load this receipt.",
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadOrder()

    return () => {
      active = false
    }
  }, [authLoading, id, isAuthenticated])

  if (!authLoading && !isAuthenticated) {
    return <Navigate to="/account" replace />
  }

  const address = order?.shippingAddress

  return (
    <main className="mx-auto min-h-[65vh] max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
      <Link
        to="/account"
        className="font-mono text-xs uppercase tracking-wider text-site-muted underline underline-offset-4"
      >
        ← Purchase history
      </Link>

      {loading || authLoading ? (
        <p role="status" className="mt-8 font-mono text-xs text-site-muted">
          Loading receipt…
        </p>
      ) : error ? (
        <p
          role="alert"
          className="mt-8 border-l-2 border-red-500 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      ) : !order ? (
        <section className="mt-8 border border-site-border p-6">
          <h1 className="font-display text-3xl font-black uppercase">
            Receipt not found
          </h1>
          <p className="mt-2 text-sm text-site-muted">
            This order is not available to your account.
          </p>
        </section>
      ) : (
        <article className="mt-8 border border-site-border bg-white p-6 text-black shadow-sm sm:p-10 print:border-0 print:shadow-none">
          <header className="flex flex-col gap-5 border-b border-black/15 pb-7 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-display text-xl font-black uppercase tracking-[0.16em]">
                LOXADA A.C.M.
              </p>
              <p className="mt-1 font-mono text-xs text-black/55">
                Customer receipt
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-mono text-xs uppercase tracking-wider text-black/55">
                Order
              </p>
              <p className="mt-1 font-display text-2xl font-black">
                {order.orderNumber}
              </p>
              <p className="mt-1 font-mono text-xs text-black/55">
                {formatDate(order.createdAt)}
              </p>
            </div>
          </header>

          <div className="grid gap-8 py-7 sm:grid-cols-2">
            <div>
              <p className="font-mono text-[0.65rem] uppercase tracking-wider text-black/50">
                Ship to
              </p>
              <p className="mt-2 text-sm font-bold">
                {address?.firstName} {address?.lastName}
              </p>
              <p className="mt-1 text-sm text-black/65">{address?.address}</p>
              <p className="text-sm text-black/65">
                {address?.barangay}, {address?.city}
              </p>
              <p className="text-sm text-black/65">
                {address?.province} {address?.zip}
              </p>
            </div>
            <div>
              <p className="font-mono text-[0.65rem] uppercase tracking-wider text-black/50">
                Payment confirmation
              </p>
              <p
                className={`mt-2 font-display text-xl font-black uppercase ${
                  order.paymentStatus === "paid"
                    ? "text-green-700"
                    : "text-black"
                }`}
              >
                {PAYMENT_LABELS[order.paymentStatus]}
              </p>
              <p className="mt-2 font-mono text-xs text-black/60">
                {order.paymentMethod === "cod" ? "Cash on delivery" : "GCash"} ·{" "}
                {order.paymentReference ?? "Reference pending"}
              </p>
              {order.paymentStatus !== "paid" && (
                <p className="mt-2 text-xs leading-5 text-black/55">
                  This reference confirms the order only. A live payment
                  provider has not verified this transaction.
                </p>
              )}
            </div>
          </div>

          <div className="overflow-x-auto border-y border-black/15">
            <table className="w-full min-w-[38rem] text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-black/15 text-black/50">
                  <th className="px-3 py-3 font-normal">Item</th>
                  <th className="px-3 py-3 font-normal">Option</th>
                  <th className="px-3 py-3 text-right font-normal">Qty</th>
                  <th className="px-3 py-3 text-right font-normal">Amount</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item, index) => (
                  <tr
                    key={`${item.productName}-${index}`}
                    className="border-b border-black/10 last:border-0"
                  >
                    <td className="px-3 py-4">
                      <p className="font-bold">{item.productName}</p>
                      <p className="mt-1 text-black/50">{item.selectedColor}</p>
                    </td>
                    <td className="px-3 py-4">{item.selectedSize}</td>
                    <td className="px-3 py-4 text-right">{item.quantity}</td>
                    <td className="px-3 py-4 text-right">
                      {format(item.unitPrice * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <dl className="ml-auto mt-6 max-w-xs space-y-2 font-mono text-xs">
            <div className="flex justify-between">
              <dt className="text-black/55">Subtotal</dt>
              <dd>{format(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-black/55">Discount</dt>
              <dd>-{format(order.discount)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-black/55">Shipping</dt>
              <dd>
                {order.shippingCost === 0 ? "FREE" : format(order.shippingCost)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-black/15 pt-3 text-sm font-bold">
              <dt>Total</dt>
              <dd>{format(order.total)}</dd>
            </div>
          </dl>

          <div className="mt-8 flex flex-wrap gap-3 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="bg-black px-5 py-3 font-mono text-xs uppercase tracking-wider text-white"
            >
              Print / save PDF
            </button>
            <Link
              to="/account"
              className="border border-black px-5 py-3 font-mono text-xs uppercase tracking-wider"
            >
              Back to account
            </Link>
          </div>
        </article>
      )}
    </main>
  )
}

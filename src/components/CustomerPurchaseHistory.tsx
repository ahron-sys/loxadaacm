import { useEffect, useState } from "react"

import { Link } from "react-router"

import { getSupabaseClient } from "../lib/supabase"

import {
  readCustomerOrders,
  type CustomerOrder,
  type CustomerPaymentStatus,
} from "../customer/orders"

import { useCurrency } from "../store/currency"

const PAYMENT_LABELS: Record<CustomerPaymentStatus, string> = {
  pending: "Payment pending",

  paid: "Payment confirmed",

  failed: "Payment failed",

  refunded: "Refunded",
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",

    timeStyle: "short",
  }).format(new Date(value))
}

export default function CustomerPurchaseHistory() {
  const { format } = useCurrency()

  const [orders, setOrders] = useState<CustomerOrder[]>([])

  const [loading, setLoading] = useState(true)

  const [error, setError] = useState("")

  useEffect(() => {
    let active = true

    const loadOrders = async () => {
      setLoading(true)

      setError("")

      try {
        const { data, error: queryError } = await getSupabaseClient()

          .from("orders")

          .select(
            "id, order_number, status, payment_status, payment_method, payment_reference, currency, subtotal, discount, shipping_cost, total, delivery_method, shipping_address, created_at, order_items(product_name, quantity, selected_size, selected_color, unit_price)",
          )

          .order("created_at", { ascending: false })

        if (queryError) throw queryError

        const nextOrders = readCustomerOrders(data)

        if (active) setOrders(nextOrders)
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load purchase history.",
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadOrders()

    return () => {
      active = false
    }
  }, [])

  return (
    <section className="space-y-5">
      <div>
        <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-site-muted">
          Orders and receipts
        </p>
        <h2 className="mt-2 font-display text-3xl font-black uppercase">
          Purchase history
        </h2>
        <p className="mt-2 text-sm leading-6 text-site-muted">
          Review your orders and open a receipt for any purchase.
        </p>
      </div>

      {loading ? (
        <p role="status" className="font-mono text-xs text-site-muted">
          Loading purchase history…
        </p>
      ) : error ? (
        <p
          role="alert"
          className="border-l-2 border-red-500 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      ) : orders.length === 0 ? (
        <div className="border border-site-border p-6">
          <p className="font-display text-xl font-bold uppercase">
            No purchases yet
          </p>
          <p className="mt-2 text-sm text-site-muted">
            Your completed and pending orders will appear here.
          </p>
          <Link
            to="/shop"
            className="mt-5 inline-flex bg-site-fg px-5 py-3 font-mono text-xs uppercase tracking-wider text-site-bg"
          >
            Browse products
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <article
              key={order.id}
              className="border border-site-border p-5 sm:p-6"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-mono text-[0.65rem] uppercase tracking-wider text-site-muted">
                    {formatDate(order.createdAt)}
                  </p>
                  <h3 className="mt-1 font-display text-xl font-black uppercase">
                    {order.orderNumber}
                  </h3>
                  <p className="mt-2 font-mono text-xs text-site-muted">
                    {order.items.length} item
                    {order.items.length === 1 ? "" : "s"} · {order.status}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="font-display text-2xl font-bold">
                    {format(order.total)}
                  </p>
                  <p
                    className={`mt-1 font-mono text-[0.65rem] uppercase tracking-wider ${
                      order.paymentStatus === "paid"
                        ? "text-green-700"
                        : "text-site-muted"
                    }`}
                  >
                    {PAYMENT_LABELS[order.paymentStatus]}
                  </p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap gap-3 border-t border-site-border pt-4">
                <Link
                  to={`/account/orders/${order.id}`}
                  className="border border-site-fg px-4 py-2 font-mono text-xs uppercase tracking-wider transition-colors hover:bg-site-fg hover:text-site-bg"
                >
                  View receipt
                </Link>
                <span className="self-center font-mono text-[0.65rem] text-site-muted">
                  {order.paymentMethod === "cod"
                    ? "Cash on delivery"
                    : "GCash reference"}
                  {order.paymentReference ? ` · ${order.paymentReference}` : ""}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

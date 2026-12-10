import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Link, useNavigate } from "react-router"

import { endAdminSession } from "../admin/auth"

import {
  readAdminOrders,
  type AdminOrder,
  type OrderStatus,
} from "../admin/orders"
import { csvCell } from "../admin/csv"

import {
  hydrateProductCatalog,
  PRODUCTS,
  SERIES_LIST,
  type Product,
  type Size,
} from "../data/products"

import ImageWithFallback from "../components/ImageWithFallback"

import useDocumentMetadata from "../hooks/useDocumentMetadata"

import { getSupabaseClient } from "../lib/supabase"

const ORDER_STATUSES: OrderStatus[] = [
  "pending",

  "confirmed",

  "processing",

  "shipped",

  "delivered",

  "cancelled",
]

const ORDER_PAGE_SIZE = 25

const NAV_ITEMS = [
  { label: "Overview", target: "overview" },

  { label: "Orders", target: "orders" },

  { label: "Inventory", target: "inventory" },

  { label: "Sales", target: "sales" },
]

function formatCurrency(value: number, currency = "USD") {
  return new Intl.NumberFormat(undefined, {
    style: "currency",

    currency,
  }).format(value)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",

    timeStyle: "short",
  }).format(new Date(value))
}

function sanitizeOrderSearch(value: string) {
  return value.trim().replace(/[^a-zA-Z0-9@._+-]/g, "")
}

function canSetOrderStatus(order: AdminOrder, status: OrderStatus) {
  if (status === order.status) return true
  if (status !== "shipped" && status !== "delivered") return true

  return (
    order.paymentStatus === "paid" ||
    (order.paymentMethod === "cod" && order.paymentStatus === "pending")
  )
}

function formatAddressLabel(key: string) {
  return key
    .split(".")
    .map((part) =>
      part
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/[_-]/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase()),
    )
    .join(" / ")
}

export default function AdminDashboard() {
  useDocumentMetadata()

  const navigate = useNavigate()

  const [orders, setOrders] = useState<AdminOrder[]>([])

  const [summaryOrders, setSummaryOrders] = useState<AdminOrder[]>([])

  const [matchingOrderCount, setMatchingOrderCount] = useState(0)

  const [ordersLoading, setOrdersLoading] = useState(true)

  const [ordersError, setOrdersError] = useState("")

  const [refreshing, setRefreshing] = useState(false)

  const [savingOrderId, setSavingOrderId] = useState<string | null>(null)

  const [savingStockKey, setSavingStockKey] = useState<string | null>(null)

  const [refreshingInventory, setRefreshingInventory] = useState(false)

  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({})

  const [inventoryQuery, setInventoryQuery] = useState("")

  const [query, setQuery] = useState("")

  const [statusFilter, setStatusFilter] = useState("all")

  const [paymentFilter, setPaymentFilter] = useState("all")

  const [dateFrom, setDateFrom] = useState("")

  const [dateTo, setDateTo] = useState("")

  const [orderPage, setOrderPage] = useState(0)

  const [activeNav, setActiveNav] = useState("Overview")

  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const [toast, setToast] = useState("")

  const ordersRequestId = useRef(0)

  const refreshOrders = useCallback(async () => {
    const requestId = ordersRequestId.current + 1
    ordersRequestId.current = requestId
    setRefreshing(true)

    setOrdersError("")

    try {
      const client = getSupabaseClient()
      const orderFields =
        "id, order_number, email, status, payment_status, payment_method, payment_reference, shipping_address, currency, total, created_at, order_items(product_name, quantity)"
      const start = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null
      const end = dateTo ? new Date(`${dateTo}T00:00:00`) : null
      if (end) end.setDate(end.getDate() + 1)

      const safeQuery = sanitizeOrderSearch(query)
      if (query.trim() && !safeQuery) {
        throw new Error("Search order numbers or emails using letters/numbers.")
      }

      let pageQuery = client
        .from("orders")
        .select(orderFields, { count: "exact" })
        .order("created_at", { ascending: false })
        .range(
          orderPage * ORDER_PAGE_SIZE,
          (orderPage + 1) * ORDER_PAGE_SIZE - 1,
        )

      if (statusFilter !== "all")
        pageQuery = pageQuery.eq("status", statusFilter)
      if (paymentFilter !== "all")
        pageQuery = pageQuery.eq("payment_status", paymentFilter)
      if (start) pageQuery = pageQuery.gte("created_at", start.toISOString())
      if (end) pageQuery = pageQuery.lt("created_at", end.toISOString())
      if (safeQuery) {
        pageQuery = pageQuery.or(
          `order_number.ilike.%${safeQuery}%,email.ilike.%${safeQuery}%`,
        )
      }

      const [
        { data, error, count },
        { data: summaryData, error: summaryError },
      ] = await Promise.all([
        pageQuery,
        client
          .from("orders")
          .select(orderFields)
          .order("created_at", { ascending: false })
          .limit(100),
      ])

      if (error) throw error
      if (summaryError) throw summaryError

      if (requestId !== ordersRequestId.current) return
      setOrders(readAdminOrders(data))
      setMatchingOrderCount(count ?? 0)
      setSummaryOrders(readAdminOrders(summaryData))
    } catch (error) {
      if (requestId !== ordersRequestId.current) return
      setOrdersError(
        error instanceof Error ? error.message : "Unable to load orders.",
      )
    } finally {
      if (requestId === ordersRequestId.current) {
        setOrdersLoading(false)
        setRefreshing(false)
      }
    }
  }, [dateFrom, dateTo, orderPage, paymentFilter, query, statusFilter])

  useEffect(() => {
    void refreshOrders()
  }, [refreshOrders])

  useEffect(() => {
    if (!toast) return

    const timer = window.setTimeout(() => setToast(""), 3000)

    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    setOrderPage(0)
  }, [query, statusFilter, paymentFilter, dateFrom, dateTo])

  const now = new Date()

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  const currentMonthOrders = summaryOrders.filter(
    (order) => new Date(order.createdAt) >= monthStart,
  )

  const revenueByCurrency = currentMonthOrders

    .filter((order) => order.paymentStatus === "paid")

    .reduce((totals, order) => {
      totals.set(
        order.currency,

        (totals.get(order.currency) ?? 0) + order.total,
      )

      return totals
    }, new Map<string, number>())

  const paidRevenue = revenueByCurrency.size
    ? [...revenueByCurrency]

        .map(([currency, total]) => formatCurrency(total, currency))

        .join(" · ")
    : formatCurrency(0)

  const unfulfilledOrders = summaryOrders.filter(
    (order) =>
      order.paymentStatus === "paid" &&
      ["pending", "confirmed", "processing"].includes(order.status),
  ).length

  const inventory = PRODUCTS.map((product) => ({
    product,

    count: Object.values(product.stock).reduce(
      (sum, quantity) => sum + (quantity ?? 0),

      0,
    ),
  })).sort((left, right) => left.count - right.count)

  const seriesCatalog = SERIES_LIST.map((series) => ({
    series,
    count: PRODUCTS.filter((product) => product.seriesSlug === series.slug)
      .length,
  }))
  const totalStock = inventory.reduce((sum, item) => sum + item.count, 0)

  const lowStockVariants = PRODUCTS.flatMap((product) =>
    product.sizes.map((size) => ({
      product,
      size,
      count: product.stock[size] ?? 0,
    })),
  )
    .filter((variant) => variant.count <= 5)
    .sort((left, right) => left.count - right.count)
    .slice(0, 6)
  const inventoryVariants = inventory
    .flatMap(({ product }) =>
      product.sizes.map((size) => ({
        product,
        size,
        stockKey: `${product.id}-${size}`,
      })),
    )
    .filter(({ product, size }) => {
      const needle = inventoryQuery.trim().toLowerCase()
      return (
        !needle ||
        product.name.toLowerCase().includes(needle) ||
        product.series.toLowerCase().includes(needle) ||
        size.toLowerCase().includes(needle)
      )
    })

  const filteredOrders = orders
  const visibleOrders = orders

  const pageCount = Math.max(1, Math.ceil(matchingOrderCount / ORDER_PAGE_SIZE))

  const recentDailySales = useMemo(() => {
    const days = Array.from({ length: 14 }, (_, index) => {
      const date = new Date()

      date.setUTCHours(0, 0, 0, 0)

      date.setUTCDate(date.getUTCDate() - (13 - index))

      return {
        date: date.toISOString().slice(0, 10),

        paidOrders: 0,
      }
    })

    const byDate = new Map(days.map((day) => [day.date, day]))

    for (const order of summaryOrders) {
      const day = byDate.get(order.createdAt.slice(0, 10))

      if (!day || order.paymentStatus !== "paid") continue

      day.paidOrders += 1
    }

    return days
  }, [summaryOrders])

  const maxDailyOrders = Math.max(
    1,

    ...recentDailySales.map((day) => day.paidOrders),
  )

  const navigateToSection = (label: string, target: string) => {
    setActiveNav(label)

    setMobileNavOpen(false)

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches

    document

      .getElementById(target)

      ?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" })
  }

  const handleSignOut = async () => {
    try {
      await endAdminSession()

      navigate("/admin/login", { replace: true })
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Unable to sign out. Try again.",
      )
    }
  }

  const updateOrderStatus = async (order: AdminOrder, status: OrderStatus) => {
    if (!canSetOrderStatus(order, status)) {
      setToast("Record payment before marking this order shipped or delivered.")
      return
    }

    setSavingOrderId(order.id)

    try {
      const { data, error } = await getSupabaseClient()

        .from("orders")

        .update({ status })

        .eq("id", order.id)

        .select("id")

        .maybeSingle()

      if (error) throw error

      if (!data)
        throw new Error("The order was not found or could not be updated.")

      setOrders((current) =>
        current.map((item) =>
          item.id === order.id ? { ...item, status } : item,
        ),
      )
      setSummaryOrders((current) =>
        current.map((item) =>
          item.id === order.id ? { ...item, status } : item,
        ),
      )
      void refreshOrders()

      setToast(`${order.orderNumber} updated.`)
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Unable to update this order.",
      )
    } finally {
      setSavingOrderId(null)
    }
  }

  const refreshInventory = async () => {
    setRefreshingInventory(true)
    try {
      await hydrateProductCatalog()
      setToast("Catalog inventory refreshed.")
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Unable to refresh inventory.",
      )
    } finally {
      setRefreshingInventory(false)
    }
  }

  const saveVariantStock = async (product: Product, size: Size) => {
    const stockKey = `${product.id}-${size}`
    const rawValue = stockDrafts[stockKey] ?? String(product.stock[size] ?? 0)
    const stock = Number(rawValue)

    if (!Number.isSafeInteger(stock) || stock < 0) {
      setToast("Enter a whole number of zero or more for stock.")
      return
    }

    setSavingStockKey(stockKey)

    try {
      const { data, error } = await getSupabaseClient()
        .from("product_variants")
        .update({ stock })
        .eq("product_id", product.id)
        .eq("size", size)
        .select("product_id, size, stock")
        .maybeSingle()

      if (error) throw error
      if (!data) throw new Error("The inventory variant was not found.")

      product.stock[size] = data.stock
      setStockDrafts((current) => ({ ...current, [stockKey]: `${data.stock}` }))
      setToast(`${product.name} · ${size} stock saved.`)
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Unable to update inventory.",
      )
    } finally {
      setSavingStockKey(null)
    }
  }

  const exportOrders = () => {
    const rows = [
      [
        "Order",
        "Created",
        "Customer email",
        "Items",
        "Total",
        "Payment",
        "Status",
      ],

      ...filteredOrders.map((order) => [
        order.orderNumber,

        order.createdAt,

        order.email,

        order.items

          .map((item) => `${item.productName} x${item.quantity}`)

          .join("; "),

        order.total,

        order.paymentStatus,

        order.status,
      ]),
    ]

    const content = rows.map((row) => row.map(csvCell).join(",")).join("\r\n")

    const url = URL.createObjectURL(
      new Blob([content], { type: "text/csv;charset=utf-8" }),
    )

    const link = document.createElement("a")

    link.href = url

    link.download = "loxada-orders.csv"

    link.click()

    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen bg-[#f2f1ed] text-[#111]">
      {toast && (
        <div
          className="fixed bottom-5 right-5 z-[70] max-w-sm border border-white/20 bg-black px-5 py-4 text-white shadow-2xl"
          role="status"
          aria-live="polite"
        >
          <p className="font-mono text-xs">{toast}</p>
        </div>
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-black text-white transition-transform duration-300 lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-6">
          <Link
            to="/"
            className="font-display text-xl font-black uppercase tracking-[0.16em]"
          >
            LOXADA <span className="text-white/35">A.C.M.</span>
          </Link>
          <button
            className="font-mono text-sm text-white/50 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
          >
            Close
          </button>
        </div>
        <div className="px-6 pb-5 pt-7">
          <p className="font-mono text-[0.6rem] uppercase tracking-[0.25em] text-white/40">
            Store management
          </p>
          <p className="mt-2 font-display text-lg font-bold uppercase">
            Supabase connected
          </p>
        </div>
        <nav className="flex-1 px-3" aria-label="Admin sections">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.label}
              onClick={() => navigateToSection(item.label, item.target)}
              className={`mb-1 w-full px-3 py-3 text-left font-display text-sm font-bold uppercase tracking-wider transition-colors ${
                activeNav === item.label
                  ? "bg-white text-black"
                  : "text-white/55 hover:bg-white/5 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="border-t border-white/10 p-4">
          <p className="mb-4 px-2 font-mono text-xs text-white/55">
            Manager session
          </p>
          <button
            onClick={() => void handleSignOut()}
            className="w-full border border-white/20 py-2.5 font-mono text-xs uppercase tracking-widest text-white/65 transition-colors hover:border-white hover:text-white"
          >
            Sign out
          </button>
        </div>
      </aside>

      {mobileNavOpen && (
        <button
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation overlay"
        />
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-20 items-center border-b border-black/10 bg-[#f2f1ed]/95 px-5 backdrop-blur-sm sm:px-8">
          <button
            className="mr-4 font-mono text-sm lg:hidden"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
          >
            Menu
          </button>
          <div>
            <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
              Admin / {activeNav}
            </p>
            <h1 className="font-display text-2xl font-black uppercase">
              {activeNav}
            </h1>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <button
              onClick={() => void refreshOrders()}
              disabled={refreshing}
              className="border border-black/20 px-4 py-2.5 font-mono text-xs uppercase tracking-wider hover:bg-black hover:text-white disabled:opacity-50"
            >
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
            <Link
              to="/"
              className="hidden border border-black/20 px-4 py-2.5 font-display text-xs font-bold uppercase tracking-wider transition-colors hover:bg-black hover:text-white sm:block"
            >
              View store
            </Link>
          </div>
        </header>

        <main className="space-y-10 p-5 sm:p-8">
          <section id="overview" className="scroll-mt-24">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-black/45">
              {new Intl.DateTimeFormat(undefined, {
                weekday: "long",

                month: "long",

                day: "numeric",
              }).format(now)}
            </p>
            <h2 className="mt-2 font-display text-4xl font-black uppercase sm:text-6xl">
              Store overview
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-black/60">
              Inventory is hydrated from Supabase variants. Order metrics use
              the latest 100 loaded records; visitor and acquisition analytics
              are not connected.
            </p>
            <div className="mt-7 grid border-l border-t border-black/15 sm:grid-cols-2 xl:grid-cols-5">
              {[
                {
                  label: "Orders this month",

                  value: currentMonthOrders.length.toLocaleString(),
                },

                {
                  label: "Paid sales this month",

                  value: paidRevenue,
                },

                {
                  label: "Paid to fulfill",

                  value: unfulfilledOrders.toLocaleString(),
                },

                { label: "Units in stock", value: totalStock.toLocaleString() },
                {
                  label: "Catalog products",
                  value: PRODUCTS.length.toLocaleString(),
                },
              ].map((metric) => (
                <article
                  key={metric.label}
                  className="border-b border-r border-black/15 bg-white/45 p-5 sm:p-6"
                >
                  <p className="font-mono text-[0.65rem] uppercase tracking-wider text-black/50">
                    {metric.label}
                  </p>
                  <p className="mt-5 font-display text-3xl font-black">
                    {metric.value}
                  </p>
                </article>
              ))}
            </div>
          </section>

          <section
            id="orders"
            className="scroll-mt-24 border border-black/15 bg-white/45"
          >
            <div className="flex flex-col justify-between gap-3 border-b border-black/10 p-5 sm:flex-row sm:items-center sm:p-6">
              <div>
                <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
                  Supabase orders · server-paginated · 25 per page
                </p>
                <h2 className="mt-1 font-display text-2xl font-black uppercase">
                  Orders
                </h2>
              </div>
              <button
                onClick={exportOrders}
                disabled={!filteredOrders.length}
                className="self-start font-mono text-xs uppercase tracking-wider underline underline-offset-4 disabled:opacity-40"
              >
                Export current page CSV
              </button>
            </div>
            <div className="grid gap-3 border-b border-black/10 p-4 sm:grid-cols-2 xl:grid-cols-5 sm:px-6">
              <label>
                <span className="sr-only">Search orders</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search order number or email"
                  className="w-full border border-black/15 bg-transparent px-3 py-2.5 font-mono text-xs outline-none placeholder:text-black/40 focus:border-black xl:col-span-2"
                />
              </label>
              <label>
                <span className="sr-only">Filter orders by status</span>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="w-full border border-black/15 bg-transparent px-4 py-2.5 font-mono text-xs uppercase outline-none focus:border-black"
                >
                  <option value="all">All statuses</option>
                  {ORDER_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">Filter orders by payment status</span>
                <select
                  value={paymentFilter}
                  onChange={(event) => setPaymentFilter(event.target.value)}
                  className="w-full border border-black/15 bg-transparent px-4 py-2.5 font-mono text-xs uppercase outline-none focus:border-black"
                >
                  <option value="all">All payment states</option>
                  <option value="pending">Pending</option>
                  <option value="paid">Paid</option>
                  <option value="failed">Failed</option>
                  <option value="refunded">Refunded</option>
                </select>
              </label>
              <label>
                <span className="mb-1 block font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                  From
                </span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                  className="w-full border border-black/15 bg-transparent px-3 py-2 font-mono text-xs outline-none focus:border-black"
                />
              </label>
              <label>
                <span className="mb-1 block font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                  To
                </span>
                <input
                  type="date"
                  min={dateFrom || undefined}
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                  className="w-full border border-black/15 bg-transparent px-3 py-2 font-mono text-xs outline-none focus:border-black"
                />
              </label>
            </div>
            {ordersError && (
              <div
                className="m-5 border-l-2 border-red-700 px-4 py-3 text-sm text-red-800"
                role="alert"
              >
                <p>{ordersError}</p>
                <button
                  onClick={() => void refreshOrders()}
                  className="mt-2 font-mono text-xs uppercase underline underline-offset-4"
                >
                  Try again
                </button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[58rem] text-left">
                <thead>
                  <tr className="border-b border-black/10 font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                    <th className="px-5 py-4 font-normal">Order</th>
                    <th className="px-5 py-4 font-normal">Customer</th>
                    <th className="px-5 py-4 font-normal">Items</th>
                    <th className="px-5 py-4 font-normal">Total</th>
                    <th className="px-5 py-4 font-normal">Payment</th>
                    <th className="px-5 py-4 font-normal">Fulfillment</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="border-b border-black/10 text-sm last:border-0"
                    >
                      <td className="px-5 py-4">
                        <p className="font-mono text-xs">{order.orderNumber}</p>
                        <p className="mt-1 font-mono text-[0.65rem] text-black/50">
                          {formatDate(order.createdAt)}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p>{order.email}</p>
                        <details className="mt-2 text-xs">
                          <summary className="cursor-pointer font-mono text-[0.65rem] uppercase tracking-wider text-black/55 underline underline-offset-4">
                            Delivery details
                          </summary>
                          <dl className="mt-2 space-y-1">
                            {Object.entries(order.shippingAddress).map(
                              ([key, value]) => (
                                <div key={key}>
                                  <dt className="inline font-mono text-[0.6rem] uppercase text-black/45">
                                    {formatAddressLabel(key)}:{" "}
                                  </dt>
                                  <dd className="inline break-words">
                                    {value}
                                  </dd>
                                </div>
                              ),
                            )}
                            {Object.keys(order.shippingAddress).length ===
                              0 && (
                              <dd className="text-black/50">
                                No shipping address recorded.
                              </dd>
                            )}
                          </dl>
                        </details>
                      </td>
                      <td className="max-w-64 px-5 py-4 text-black/65">
                        {order.items.length
                          ? order.items

                              .map(
                                (item) =>
                                  `${item.productName} × ${item.quantity}`,
                              )

                              .join(", ")
                          : "No items recorded"}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs">
                        {formatCurrency(order.total, order.currency)}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs uppercase">
                        <p>{order.paymentStatus}</p>
                        <p className="mt-1 text-[0.6rem] text-black/50">
                          {order.paymentMethod}
                        </p>
                        {order.paymentReference && (
                          <p className="mt-1 break-all text-[0.6rem] text-black/50">
                            Ref: {order.paymentReference}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <label>
                          <span className="sr-only">
                            Update fulfillment for {order.orderNumber}
                          </span>
                          <select
                            value={order.status}
                            disabled={savingOrderId === order.id}
                            onChange={(event) =>
                              void updateOrderStatus(
                                order,

                                event.target.value as OrderStatus,
                              )
                            }
                            className="border border-black/15 bg-transparent px-2 py-1.5 font-mono text-[0.65rem] uppercase outline-none hover:border-black disabled:opacity-50"
                          >
                            {ORDER_STATUSES.filter((status) =>
                              canSetOrderStatus(order, status),
                            ).map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </label>
                        {!canSetOrderStatus(order, "shipped") && (
                          <p className="mt-1 max-w-36 font-mono text-[0.55rem] leading-4 text-black/50">
                            Payment required before shipping.
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!ordersLoading &&
                    !ordersError &&
                    filteredOrders.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-6 py-12 text-center font-mono text-xs leading-6 text-black/55"
                        >
                          {matchingOrderCount === 0
                            ? query ||
                              statusFilter !== "all" ||
                              paymentFilter !== "all" ||
                              dateFrom ||
                              dateTo
                              ? "No orders match the current filters."
                              : "No orders have been recorded yet. Orders will appear here after a secure checkout flow is connected."
                            : "No orders are available on this page."}
                        </td>
                      </tr>
                    )}
                  {ordersLoading && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-6 py-12 text-center font-mono text-xs text-black/55"
                        role="status"
                      >
                        Loading orders…
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-3 border-t border-black/10 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="font-mono text-[0.65rem] text-black/55">
                Showing{" "}
                {matchingOrderCount ? orderPage * ORDER_PAGE_SIZE + 1 : 0}–
                {Math.min(
                  (orderPage + 1) * ORDER_PAGE_SIZE,
                  matchingOrderCount,
                )}{" "}
                of {matchingOrderCount} matching orders.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={orderPage === 0 || ordersLoading}
                  onClick={() => setOrderPage((page) => Math.max(0, page - 1))}
                  className="border border-black/20 px-3 py-2 font-mono text-[0.65rem] uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="font-mono text-[0.65rem] text-black/55">
                  Page {Math.min(orderPage + 1, pageCount)} of {pageCount}
                </span>
                <button
                  type="button"
                  disabled={orderPage + 1 >= pageCount || ordersLoading}
                  onClick={() =>
                    setOrderPage((page) => Math.min(pageCount - 1, page + 1))
                  }
                  className="border border-black/20 px-3 py-2 font-mono text-[0.65rem] uppercase tracking-wider disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </section>

          <section id="inventory" className="scroll-mt-24">
            <div className="mb-4">
              <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
                Live catalog inventory
              </p>
              <h2 className="mt-1 font-display text-3xl font-black uppercase">
                Stock on hand
              </h2>
            </div>
            <article className="border border-black/15 bg-white/45">
              <div className="border-b border-black/10 p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div>
                    <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
                      LOXADA A.C.M. anime archive
                    </p>
                    <h3 className="mt-1 font-display text-xl font-black uppercase">
                      {PRODUCTS.length} product concepts
                    </h3>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-black/55">
                      Ten series with five products each. Listing specifications
                      are concept previews; confirm licensing, final production,
                      and supplier inventory before a commercial launch.
                    </p>
                  </div>
                  <Link
                    to="/series"
                    className="self-start border border-black/20 px-4 py-2.5 font-mono text-xs uppercase tracking-wider transition-colors hover:bg-black hover:text-white"
                  >
                    View collections
                  </Link>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-px border-l border-t border-black/10 sm:grid-cols-3 lg:grid-cols-5">
                  {seriesCatalog.map(({ series, count }) => (
                    <div
                      key={series.slug}
                      className="border-b border-r border-black/10 p-3"
                    >
                      <p className="font-mono text-[0.6rem] uppercase tracking-wider text-black/45">
                        {series.name}
                      </p>
                      <p className="mt-2 font-display text-xl font-black">
                        {count} / 5
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              {lowStockVariants.length ? (
                <div className="divide-y divide-black/10">
                  {lowStockVariants.map(({ product, size, count }) => (
                    <div
                      key={`${product.id}-${size}`}
                      className="flex items-center gap-4 p-4 sm:px-5"
                    >
                      <ImageWithFallback
                        src={product.images[0]}
                        alt=""
                        className="h-14 w-11 object-cover grayscale"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display font-bold uppercase">
                          {product.name}
                        </p>
                        <p className="mt-1 font-mono text-xs text-black/55">
                          {size} · {count} unit{count === 1 ? "" : "s"}
                        </p>
                      </div>
                      <span className="font-mono text-xs uppercase">
                        {count === 0 ? "Out of stock" : "Low stock"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-6 font-mono text-sm text-black/55">
                  No variants are currently at or below five units.
                </p>
              )}
              <div className="border-t border-black/10">
                <div className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center sm:px-6">
                  <div>
                    <h3 className="font-display text-lg font-black uppercase">
                      Manage variant stock
                    </h3>
                    <p className="mt-1 font-mono text-[0.65rem] text-black/50">
                      Changes save directly to Supabase.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <label>
                      <span className="sr-only">
                        Search products, series, or variants
                      </span>
                      <input
                        value={inventoryQuery}
                        onChange={(event) =>
                          setInventoryQuery(event.target.value)
                        }
                        placeholder="Search inventory"
                        className="w-full border border-black/15 bg-transparent px-3 py-2 font-mono text-xs outline-none placeholder:text-black/40 focus:border-black sm:w-64"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={refreshingInventory}
                      onClick={() => void refreshInventory()}
                      className="border border-black/20 px-3 py-2 font-mono text-[0.65rem] uppercase tracking-wider transition-colors hover:bg-black hover:text-white disabled:cursor-wait disabled:opacity-50"
                    >
                      {refreshingInventory ? "Refreshing…" : "Refresh stock"}
                    </button>
                  </div>
                </div>
                <div className="max-h-[34rem] overflow-auto">
                  <table className="w-full min-w-[42rem] text-left">
                    <thead className="sticky top-0 bg-[#f2f1ed]">
                      <tr className="border-y border-black/10 font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                        <th className="px-5 py-3 font-normal">Product</th>
                        <th className="px-5 py-3 font-normal">Variant</th>
                        <th className="px-5 py-3 font-normal">Units</th>
                        <th className="px-5 py-3 font-normal">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inventoryVariants.map(({ product, size, stockKey }) => {
                        const currentStock = product.stock[size] ?? 0
                        const draft =
                          stockDrafts[stockKey] ?? String(currentStock)
                        const quantity = Number(draft)
                        const isValid =
                          Number.isSafeInteger(quantity) && quantity >= 0
                        const changed = draft !== String(currentStock)

                        return (
                          <tr
                            key={stockKey}
                            className="border-b border-black/10 text-sm last:border-0"
                          >
                            <td className="px-5 py-3">
                              <p className="font-display font-bold uppercase">
                                {product.name}
                              </p>
                              <p className="font-mono text-[0.65rem] text-black/50">
                                {product.series}
                              </p>
                            </td>
                            <td className="px-5 py-3 font-mono text-xs">
                              {size}
                            </td>
                            <td className="px-5 py-3">
                              <label>
                                <span className="sr-only">
                                  Stock for {product.name}, {size}
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  inputMode="numeric"
                                  value={draft}
                                  onChange={(event) =>
                                    setStockDrafts((current) => ({
                                      ...current,
                                      [stockKey]: event.target.value,
                                    }))
                                  }
                                  className="w-24 border border-black/15 bg-transparent px-2 py-1.5 font-mono text-xs outline-none focus:border-black"
                                />
                              </label>
                            </td>
                            <td className="px-5 py-3">
                              <button
                                type="button"
                                disabled={
                                  !changed ||
                                  !isValid ||
                                  savingStockKey === stockKey
                                }
                                onClick={() =>
                                  void saveVariantStock(product, size)
                                }
                                className="border border-black/20 px-3 py-1.5 font-mono text-[0.65rem] uppercase tracking-wider transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {savingStockKey === stockKey
                                  ? "Saving…"
                                  : "Save"}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                      {inventoryVariants.length === 0 && (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-5 py-10 text-center font-mono text-xs text-black/55"
                          >
                            No inventory variants match that search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </article>
          </section>

          <section
            id="sales"
            className="scroll-mt-24 border border-black/15 bg-white/45 p-5 sm:p-6"
          >
            <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
              Recorded paid orders only · last 14 days
            </p>
            <h2 className="mt-1 font-display text-2xl font-black uppercase">
              Paid orders by day
            </h2>
            <div
              className="mt-6 grid h-48 items-end gap-1 border-b border-black/20 sm:gap-2"
              style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}
              role="img"
              aria-label="Daily count of paid orders over the last 14 days"
            >
              {recentDailySales.map((day) => (
                <div
                  key={day.date}
                  className="group relative flex h-full items-end"
                  title={`${day.date}: ${day.paidOrders} paid orders`}
                >
                  <div
                    className="w-full bg-black/25 transition-colors group-hover:bg-black"
                    style={{
                      height: `${
                        day.paidOrders
                          ? Math.max(4, (day.paidOrders / maxDailyOrders) * 100)
                          : 1
                      }%`,
                    }}
                  />
                </div>
              ))}
            </div>
            <p className="mt-3 font-mono text-xs text-black/55">
              Based on the latest 100 loaded orders. Visits, conversion rates,
              and acquisition sources are not recorded by the current database.
            </p>
          </section>

          <footer className="border-t border-black/10 pt-5 font-mono text-[0.65rem] leading-5 text-black/55">
            Orders and inventory are read from Supabase. Payment processing,
            customer analytics, suppliers, and purchase orders are not
            configured.
          </footer>
        </main>
      </div>
    </div>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { Link, useNavigate } from "react-router"

import { endAdminSession } from "../admin/auth"

import {
  readAdminOrders,
  type AdminOrder,
  type OrderStatus,
} from "../admin/orders"
import { csvCell } from "../admin/csv"
import SupplierProcurement from "../admin/SupplierProcurement"
import AccountSettings from "../components/AccountSettings"

import {
  getDefaultProductOption,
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

  { label: "Suppliers", target: "suppliers" },

  { label: "Sales", target: "sales" },

  { label: "Operations", target: "operations" },

  { label: "Activity", target: "activity" },

  { label: "Account", target: "account" },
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

function ActivityTable<T extends { id: string }>({
  title,
  rows,
  columns,
  render,
}: {
  title: string
  rows: T[]
  columns: string[]
  render: (row: T) => string[]
}) {
  return (
    <article className="border border-black/10">
      <div className="border-b border-black/10 px-4 py-3">
        <h3 className="font-display text-sm font-bold uppercase">
          {title} ({rows.length})
        </h3>
      </div>
      <div className="max-h-80 overflow-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead className="sticky top-0 bg-[#f2f1ed]">
            <tr className="border-b border-black/10 text-[0.6rem] uppercase text-black/50">
              {columns.map((column) => (
                <th key={column} className="px-3 py-2 font-normal">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-b border-black/10 last:border-0"
              >
                {render(row).map((value, index) => (
                  <td
                    key={`${row.id}-${columns[index]}`}
                    className="max-w-56 px-3 py-2 break-words"
                  >
                    {value}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-6 text-center text-black/50"
                >
                  No records.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </article>
  )
}

export default function AdminDashboard() {
  useDocumentMetadata()

  const navigate = useNavigate()

  const [orders, setOrders] = useState<AdminOrder[]>([])

  const [matchingOrderCount, setMatchingOrderCount] = useState(0)

  const [ordersLoading, setOrdersLoading] = useState(true)

  const [ordersError, setOrdersError] = useState("")

  const [refreshing, setRefreshing] = useState(false)

  const [savingOrderId, setSavingOrderId] = useState<string | null>(null)

  const [fulfillmentOrderId, setFulfillmentOrderId] = useState("")

  const [shipmentCarrier, setShipmentCarrier] = useState("")

  const [shipmentTracking, setShipmentTracking] = useState("")

  const [returnItemId, setReturnItemId] = useState("")

  const [returnQuantity, setReturnQuantity] = useState("1")

  const [returnReason, setReturnReason] = useState("")

  const [returnRestock, setReturnRestock] = useState(true)

  const [savingStockKey, setSavingStockKey] = useState<string | null>(null)

  const [refreshingInventory, setRefreshingInventory] = useState(false)

  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({})

  const [stockAdjustmentReason, setStockAdjustmentReason] = useState("")

  const [selectedInventoryVariants, setSelectedInventoryVariants] =
    useState<Record<number, Size>>({})

  const [inventoryQuery, setInventoryQuery] = useState("")

  const [inventorySeriesFilter, setInventorySeriesFilter] = useState("all")

  const [query, setQuery] = useState("")

  const [statusFilter, setStatusFilter] = useState("all")

  const [paymentFilter, setPaymentFilter] = useState("all")

  const [dateFrom, setDateFrom] = useState("")

  const [dateTo, setDateTo] = useState("")

  const [orderPage, setOrderPage] = useState(0)

  const [activeNav, setActiveNav] = useState("Overview")

  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const [toast, setToast] = useState("")

  const [operationalLoading, setOperationalLoading] = useState(true)
  const [operationalError, setOperationalError] = useState("")
  const [operationalSummary, setOperationalSummary] = useState({
    total_orders: 0,
    pending_orders: 0,
    confirmed_orders: 0,
    processing_orders: 0,
    shipped_orders: 0,
    delivered_orders: 0,
    cancelled_orders: 0,
    paid_orders: 0,
    paid_revenue: 0,
    pending_revenue: 0,
    cancelled_value: 0,
    current_month_orders: 0,
    current_month_paid_revenue: 0,
    current_month_paid_to_fulfill: 0,
  })
  const [operationalHealthCounts, setOperationalHealthCounts] =
    useState<Record<string, number>>({})
  const [operationalInventoryRows, setOperationalInventoryRows] = useState(0)
  const [availableInventoryUnits, setAvailableInventoryUnits] = useState(0)
  const [operationalSales, setOperationalSales] = useState<{
    sale_date: string
    paid_order_count: number
    paid_revenue: number
  }[]>([])
  const [activityRows, setActivityRows] = useState<{
    payments: {
      id: string
      order_id: string
      provider: string
      status: string
      amount: number
      currency: string
      created_at: string
    }[]
    paymentEvents: {
      id: string
      provider_event_id: string
      event_type: string
      processed_at: string
    }[]
    shipments: {
      id: string
      order_id: string
      carrier: string | null
      tracking_number: string | null
      status: string
      shipped_at: string | null
    }[]
    returns: {
      id: string
      order_id: string
      reason: string
      status: string
      restock: boolean
      created_at: string
    }[]
    inventoryMovements: {
      id: string
      movement_type: string
      quantity_change: number
      reference_type: string
      reference_id: string | null
      reason: string | null
      created_at: string
    }[]
    statusHistory: {
      id: string
      order_id: string
      from_status: string | null
      to_status: string
      from_payment_status: string | null
      to_payment_status: string | null
      reason: string | null
      created_at: string
    }[]
    auditLog: {
      id: string
      action: string
      entity_type: string
      entity_id: string | null
      details: Record<string, unknown>
      created_at: string
    }[]
  }>({
    payments: [],
    paymentEvents: [],
    shipments: [],
    returns: [],
    inventoryMovements: [],
    statusHistory: [],
    auditLog: [],
  })
  const [accountRole, setAccountRole] = useState<"admin" | "manager" | null>(
    null,
  )
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [profiles, setProfiles] = useState<{
    id: string
    full_name: string
    role: "customer" | "manager" | "admin"
    phone: string
    created_at: string
  }[]>([])
  const [profilesLoading, setProfilesLoading] = useState(true)

  const ordersRequestId = useRef(0)

  const refreshOrders = useCallback(async () => {
    const requestId = ordersRequestId.current + 1
    ordersRequestId.current = requestId
    setRefreshing(true)

    setOrdersError("")

    try {
      const client = getSupabaseClient()
      const orderFields =
        "id, order_number, email, status, payment_status, payment_method, payment_reference, shipping_address, currency, total, created_at, order_items(id, product_name, quantity)"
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

      const { data, error, count } = await pageQuery

      if (error) throw error

      if (requestId !== ordersRequestId.current) return
      setOrders(readAdminOrders(data))
      setMatchingOrderCount(count ?? 0)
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
    const target = NAV_ITEMS.find((item) => item.label === activeNav)?.target
    if (!target) return

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
    document
      .getElementById(target)
      ?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" })
  }, [activeNav])

  const loadOperationalReporting = useCallback(async () => {
    setOperationalLoading(true)
    setOperationalError("")
    try {
      const client = getSupabaseClient()
      const [
        summaryRes,
        healthRes,
        salesRes,
        profilesRes,
        userRes,
        paymentsRes,
        paymentEventsRes,
        shipmentsRes,
        returnsRes,
        inventoryMovementsRes,
        statusHistoryRes,
        auditLogRes,
      ] = await Promise.all([
        client.from("admin_v_operational_summary").select("*").maybeSingle(),
        client
          .from("admin_v_inventory_health")
          .select("inventory_health, quantity_on_hand"),
        client
          .from("admin_v_sales_daily")
          .select("sale_date, paid_order_count, paid_revenue")
          .gte(
            "sale_date",
            new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10),
          )
          .order("sale_date", { ascending: true }),
        client
          .from("profiles")
          .select("id, full_name, role, phone, created_at")
          .order("created_at", { ascending: false })
          .range(0, 99),
        client.auth.getUser(),
        client
          .from("payments")
          .select(
            "id, order_id, provider, status, amount, currency, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(100),
        client
          .from("payment_events")
          .select("id, provider_event_id, event_type, processed_at")
          .order("processed_at", { ascending: false })
          .limit(100),
        client
          .from("shipments")
          .select("id, order_id, carrier, tracking_number, status, shipped_at")
          .order("created_at", { ascending: false })
          .limit(100),
        client
          .from("returns")
          .select("id, order_id, reason, status, restock, created_at")
          .order("created_at", { ascending: false })
          .limit(100),
        client
          .from("inventory_movements")
          .select(
            "id, movement_type, quantity_change, reference_type, reference_id, reason, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(100),
        client
          .from("order_status_history")
          .select(
            "id, order_id, from_status, to_status, from_payment_status, to_payment_status, reason, created_at",
          )
          .order("created_at", { ascending: false })
          .limit(100),
        client
          .from("admin_audit_log")
          .select("id, action, entity_type, entity_id, details, created_at")
          .order("created_at", { ascending: false })
          .limit(100),
      ])

      if (summaryRes.error) throw summaryRes.error
      if (healthRes.error) throw healthRes.error
      if (salesRes.error) throw salesRes.error
      if (profilesRes.error) throw profilesRes.error
      if (userRes.error) throw userRes.error
      if (paymentsRes.error) throw paymentsRes.error
      if (paymentEventsRes.error) throw paymentEventsRes.error
      if (shipmentsRes.error) throw shipmentsRes.error
      if (returnsRes.error) throw returnsRes.error
      if (inventoryMovementsRes.error) throw inventoryMovementsRes.error
      if (statusHistoryRes.error) throw statusHistoryRes.error
      if (auditLogRes.error) throw auditLogRes.error

      const currentUser = userRes.data.user
      const currentProfileRes = currentUser
        ? await client
            .from("profiles")
            .select("role")
            .eq("id", currentUser.id)
            .maybeSingle()
        : null
      if (currentProfileRes?.error) throw currentProfileRes.error

      if (summaryRes.data) setOperationalSummary(summaryRes.data)

      const counts: Record<string, number> = {}
      for (const row of healthRes.data ?? []) {
        const key = String(row.inventory_health ?? "unknown")
        counts[key] = (counts[key] ?? 0) + 1
      }
      setOperationalHealthCounts(counts)
      setOperationalInventoryRows(healthRes.data?.length ?? 0)
      setAvailableInventoryUnits(
        (healthRes.data ?? []).reduce(
          (total, row) => total + Number(row.quantity_on_hand ?? 0),
          0,
        ),
      )
      setOperationalSales(salesRes.data ?? [])
      setProfiles(profilesRes.data ?? [])
      setActivityRows({
        payments: paymentsRes.data ?? [],
        paymentEvents: paymentEventsRes.data ?? [],
        shipments: shipmentsRes.data ?? [],
        returns: returnsRes.data ?? [],
        inventoryMovements: inventoryMovementsRes.data ?? [],
        statusHistory: statusHistoryRes.data ?? [],
        auditLog: auditLogRes.data ?? [],
      })

      setCurrentUserId(currentUser?.id ?? null)
      const currentRole = currentProfileRes?.data?.role
      setAccountRole(
        currentRole === "admin" || currentRole === "manager"
          ? currentRole
          : null,
      )
    } catch (error) {
      setOperationalError(
        error instanceof Error
          ? error.message
          : "Unable to load operational reporting.",
      )
    } finally {
      setOperationalLoading(false)
      setProfilesLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadOperationalReporting()
  }, [loadOperationalReporting])

  useEffect(() => {
    if (!toast) return

    const timer = window.setTimeout(() => setToast(""), 3000)

    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    setOrderPage(0)
  }, [query, statusFilter, paymentFilter, dateFrom, dateTo])

  const now = new Date()
  const paidRevenue = formatCurrency(
    operationalSummary.current_month_paid_revenue,
    "PHP",
  )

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
  const inventoryProducts = inventory.filter(({ product }) => {
    const needle = inventoryQuery.trim().toLowerCase()
    return (
      (inventorySeriesFilter === "all" ||
        product.seriesSlug === inventorySeriesFilter) &&
      (!needle ||
        product.name.toLowerCase().includes(needle) ||
        product.series.toLowerCase().includes(needle))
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

    for (const row of operationalSales) {
      const day = byDate.get(row.sale_date)
      if (!day) continue
      day.paidOrders = Number(row.paid_order_count ?? 0)
    }

    return days
  }, [operationalSales])

  const maxDailyOrders = Math.max(
    1,

    ...recentDailySales.map((day) => day.paidOrders),
  )
  const navigateToSection = (label: string) => {
    setActiveNav(label)

    setMobileNavOpen(false)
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

  const recordCodPayment = async (order: AdminOrder) => {
    setSavingOrderId(order.id)
    try {
      const { error } = await getSupabaseClient().rpc("record_cod_payment", {
        p_order_id: order.id,
        p_reference: null,
      })

      if (error) throw error

      setOrders((current) =>
        current.map((item) =>
          item.id === order.id
            ? {
                ...item,
                paymentStatus: "paid",
                status: item.status === "pending" ? "confirmed" : item.status,
              }
            : item,
        ),
      )
      void refreshOrders()
      setToast(`${order.orderNumber} COD payment recorded.`)
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Unable to record COD payment.",
      )
    } finally {
      setSavingOrderId(null)
    }
  }

  const refundPayment = async (order: AdminOrder) => {
    setSavingOrderId(order.id)
    try {
      const { error } = await getSupabaseClient().functions.invoke(
        "refund-payment",
        { body: { order_id: order.id } },
      )
      if (error) throw error
      setToast(`${order.orderNumber} refund submitted to the payment provider.`)
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Unable to refund the payment.",
      )
    } finally {
      setSavingOrderId(null)
    }
  }

  const createShipment = async () => {
    if (!fulfillmentOrderId) {
      setToast("Choose an order to ship.")
      return
    }
    setSavingOrderId(fulfillmentOrderId)
    try {
      const { error } = await getSupabaseClient().rpc("create_shipment", {
        p_order_id: fulfillmentOrderId,
        p_carrier: shipmentCarrier,
        p_tracking_number: shipmentTracking,
      })
      if (error) throw error
      setShipmentCarrier("")
      setShipmentTracking("")
      void refreshOrders()
      setToast("Shipment recorded.")
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Unable to record the shipment.",
      )
    } finally {
      setSavingOrderId(null)
    }
  }

  const createReturn = async () => {
    if (!fulfillmentOrderId || !returnItemId || !returnReason.trim()) {
      setToast("Choose an order, item, and return reason.")
      return
    }

    const quantity = Number(returnQuantity)
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      setToast("Return quantity must be a positive whole number.")
      return
    }

    setSavingOrderId(fulfillmentOrderId)
    try {
      const { error } = await getSupabaseClient().rpc("create_return", {
        p_order_id: fulfillmentOrderId,
        p_reason: returnReason,
        p_items: [{ order_item_id: returnItemId, quantity }],
        p_restock: returnRestock,
      })
      if (error) throw error
      setReturnItemId("")
      setReturnQuantity("1")
      setReturnReason("")
      void refreshOrders()
      setToast("Return recorded.")
    } catch (error) {
      setToast(
        error instanceof Error ? error.message : "Unable to record the return.",
      )
    } finally {
      setSavingOrderId(null)
    }
  }

  const updateProfileRole = async (
    profileId: string,
    role: "customer" | "manager" | "admin",
  ) => {
    setSavingOrderId(profileId)
    try {
      const { error } = await getSupabaseClient().rpc("update_user_role", {
        p_user_id: profileId,
        p_role: role,
      })
      if (error) throw error
      setProfiles((current) =>
        current.map((profile) =>
          profile.id === profileId ? { ...profile, role } : profile,
        ),
      )
      setToast("User role updated.")
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Unable to update the user role.",
      )
    } finally {
      setSavingOrderId(null)
    }
  }

  const updateOrderStatus = async (order: AdminOrder, status: OrderStatus) => {
    if (!canSetOrderStatus(order, status)) {
      setToast("Record payment before marking this order shipped or delivered.")
      return
    }

    setSavingOrderId(order.id)

    try {
      const { error } = await getSupabaseClient().rpc("update_order_status", {
        p_order_id: order.id,
        p_status: status,
        p_reason: null,
      })

      if (error) throw error

      setOrders((current) =>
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

    if (rawValue.trim() === "" || !Number.isSafeInteger(stock) || stock < 0) {
      setToast("Enter a whole number of zero or more for stock.")
      return
    }

    setSavingStockKey(stockKey)

    try {
      if (!stockAdjustmentReason.trim()) {
        throw new Error("Enter a reason for the stock adjustment.")
      }

      const variantId = (
        await getSupabaseClient()
          .from("product_variants")
          .select("id")
          .eq("product_id", product.id)
          .eq("size", size)
          .maybeSingle()
      ).data?.id
      if (!variantId) throw new Error("The inventory variant was not found.")

      const { error } = await getSupabaseClient().rpc("adjust_inventory", {
        p_product_variant_id: variantId,
        p_new_stock: stock,
        p_reason: stockAdjustmentReason,
      })
      if (error) throw error

      product.stock[size] = stock
      setStockDrafts((current) => ({ ...current, [stockKey]: `${stock}` }))
      setStockAdjustmentReason("")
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
    <div className="admin-dashboard flex h-screen flex-col overflow-hidden bg-[#f2f1ed] text-[#111]">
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
        <nav
          className="min-h-0 flex-1 overflow-y-auto px-3"
          aria-label="Admin sections"
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.label}
              onClick={() => navigateToSection(item.label)}
              aria-current={activeNav === item.label ? "page" : undefined}
              className={`w-full px-3 py-3 text-left font-display text-sm font-bold uppercase tracking-wider transition-colors ${
                item.target === "account" ? "mt-5" : "mb-1"
              } ${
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

      <div className="flex min-h-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-20 shrink-0 items-center border-b border-black/10 bg-[#f2f1ed]/95 px-5 backdrop-blur-sm sm:px-8">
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
            <label className="sr-only" htmlFor="admin-section-jump">
              Jump to dashboard section
            </label>
            <select
              id="admin-section-jump"
              value={activeNav}
              onChange={(event) => {
                const item = NAV_ITEMS.find(
                  (navItem) => navItem.label === event.target.value,
                )
                if (item) navigateToSection(item.label)
              }}
              className="hidden w-28 border border-black/20 bg-transparent px-2 py-2.5 font-mono text-[0.65rem] uppercase sm:block sm:w-44 sm:px-3"
            >
              {NAV_ITEMS.map((item) => (
                <option key={item.target} value={item.label}>
                  {item.label}
                </option>
              ))}
            </select>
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

        <main className="admin-dashboard-main flex min-h-0 flex-1 flex-col overflow-y-auto p-5 sm:p-8">
          <section
            id="overview"
            className={`${
              activeNav === "Overview" ? "" : "hidden"
            } scroll-mt-24`}
          >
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
              Inventory and order metrics are calculated from live operational
              database records.
            </p>
            <div className="mt-7 grid border-l border-t border-black/15 sm:grid-cols-2 xl:grid-cols-5">
              {[
                {
                  label: "Orders this month",

                  value:
                    operationalSummary.current_month_orders.toLocaleString(),
                },

                {
                  label: "Paid sales this month",

                  value: paidRevenue,
                },

                {
                  label: "Paid to fulfill",

                  value:
                    operationalSummary.current_month_paid_to_fulfill.toLocaleString(),
                },

                {
                  label: "Available units",
                  value: availableInventoryUnits.toLocaleString(),
                },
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
            className={`${
              activeNav === "Orders" ? "" : "hidden"
            } scroll-mt-24 border border-black/15 bg-white/45`}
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
            <div className="max-h-[34rem] overflow-auto">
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
                        {order.paymentMethod === "cod" &&
                          order.paymentStatus === "pending" && (
                            <button
                              type="button"
                              disabled={savingOrderId === order.id}
                              onClick={() => void recordCodPayment(order)}
                              className="mt-2 border border-black/20 px-2 py-1 text-[0.6rem] uppercase hover:bg-black hover:text-white disabled:opacity-50"
                            >
                              Record COD payment
                            </button>
                          )}
                        {order.paymentMethod === "gcash" &&
                          order.paymentStatus === "paid" && (
                            <button
                              type="button"
                              disabled={savingOrderId === order.id}
                              onClick={() => void refundPayment(order)}
                              className="mt-2 border border-black/20 px-2 py-1 text-[0.6rem] uppercase hover:bg-black hover:text-white disabled:opacity-50"
                            >
                              Refund payment
                            </button>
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
            <div className="grid gap-5 border-t border-black/10 p-5 sm:p-6 lg:grid-cols-2">
              <div>
                <h3 className="font-display text-lg font-black uppercase">
                  Shipment
                </h3>
                <p className="mt-1 text-xs text-black/55">
                  Record a carrier and tracking number for a paid order.
                </p>
                <div className="mt-4 grid gap-3">
                  <select
                    value={fulfillmentOrderId}
                    onChange={(event) => {
                      setFulfillmentOrderId(event.target.value)
                      setReturnItemId("")
                    }}
                    className="border border-black/15 bg-transparent px-3 py-2 font-mono text-xs"
                  >
                    <option value="">Select an order</option>
                    {orders.map((order) => (
                      <option key={order.id} value={order.id}>
                        {order.orderNumber} · {order.status}
                      </option>
                    ))}
                  </select>
                  <input
                    value={shipmentCarrier}
                    onChange={(event) => setShipmentCarrier(event.target.value)}
                    placeholder="Carrier"
                    className="border border-black/15 bg-transparent px-3 py-2 font-mono text-xs"
                  />
                  <input
                    value={shipmentTracking}
                    onChange={(event) =>
                      setShipmentTracking(event.target.value)
                    }
                    placeholder="Tracking number"
                    className="border border-black/15 bg-transparent px-3 py-2 font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={savingOrderId === fulfillmentOrderId}
                    onClick={() => void createShipment()}
                    className="self-start border border-black/20 px-4 py-2 font-mono text-xs uppercase hover:bg-black hover:text-white disabled:opacity-50"
                  >
                    Record shipment
                  </button>
                </div>
              </div>
              <div>
                <h3 className="font-display text-lg font-black uppercase">
                  Return
                </h3>
                <p className="mt-1 text-xs text-black/55">
                  Record a delivered item return and optionally restore stock.
                </p>
                <div className="mt-4 grid gap-3">
                  <select
                    value={returnItemId}
                    onChange={(event) => setReturnItemId(event.target.value)}
                    disabled={
                      !orders.find((order) => order.id === fulfillmentOrderId)
                        ?.items.length
                    }
                    className="border border-black/15 bg-transparent px-3 py-2 font-mono text-xs"
                  >
                    <option value="">Select an item</option>
                    {orders
                      .find((order) => order.id === fulfillmentOrderId)
                      ?.items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.productName} · quantity {item.quantity}
                        </option>
                      ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={returnQuantity}
                    onChange={(event) => setReturnQuantity(event.target.value)}
                    placeholder="Return quantity"
                    className="border border-black/15 bg-transparent px-3 py-2 font-mono text-xs"
                  />
                  <input
                    value={returnReason}
                    onChange={(event) => setReturnReason(event.target.value)}
                    placeholder="Return reason"
                    className="border border-black/15 bg-transparent px-3 py-2 font-mono text-xs"
                  />
                  <label className="flex items-center gap-2 font-mono text-xs">
                    <input
                      type="checkbox"
                      checked={returnRestock}
                      onChange={(event) =>
                        setReturnRestock(event.target.checked)
                      }
                    />
                    Restore returned inventory
                  </label>
                  <button
                    type="button"
                    disabled={savingOrderId === fulfillmentOrderId}
                    onClick={() => void createReturn()}
                    className="self-start border border-black/20 px-4 py-2 font-mono text-xs uppercase hover:bg-black hover:text-white disabled:opacity-50"
                  >
                    Record return
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section
            id="inventory"
            className={`${
              activeNav === "Inventory" ? "" : "hidden"
            } scroll-mt-24`}
          >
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
                      {PRODUCTS.length} catalog products
                    </h3>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-black/55">
                      Ten series with five products each. Review product
                      specifications, supplier inventory, and final production
                      details before a commercial launch.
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
                      <span className="sr-only">Stock adjustment reason</span>
                      <input
                        value={stockAdjustmentReason}
                        onChange={(event) =>
                          setStockAdjustmentReason(event.target.value)
                        }
                        placeholder="Adjustment reason"
                        className="w-full border border-black/15 bg-transparent px-3 py-2 font-mono text-xs outline-none placeholder:text-black/40 focus:border-black sm:w-52"
                      />
                    </label>
                    <label>
                      <span className="sr-only">Filter products by series</span>
                      <select
                        value={inventorySeriesFilter}
                        onChange={(event) =>
                          setInventorySeriesFilter(event.target.value)
                        }
                        className="w-full border border-black/15 bg-[#f2f1ed] px-3 py-2 font-mono text-xs outline-none transition-colors focus:border-black focus-visible:ring-1 focus-visible:ring-black sm:w-48"
                      >
                        <option value="all">All series</option>
                        {SERIES_LIST.map((series) => (
                          <option key={series.slug} value={series.slug}>
                            {series.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span className="sr-only">Search products</span>
                      <input
                        value={inventoryQuery}
                        onChange={(event) =>
                          setInventoryQuery(event.target.value)
                        }
                        placeholder="Search products"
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
                <p
                  className="px-5 pb-3 font-mono text-[0.65rem] text-black/50 sm:px-6"
                  aria-live="polite"
                >
                  Showing {inventoryProducts.length} of {PRODUCTS.length}{" "}
                  products
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[48rem] text-left">
                    <thead className="sticky top-0 bg-[#f2f1ed]">
                      <tr className="border-y border-black/10 font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                        <th className="px-5 py-3 font-normal">Product</th>
                        <th className="px-5 py-3 font-normal">Variant</th>
                        <th className="px-5 py-3 font-normal">Units</th>
                        <th className="px-5 py-3 font-normal">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inventoryProducts.map(({ product, count }) => {
                        const size =
                          selectedInventoryVariants[product.id] ??
                          getDefaultProductOption(product)
                        const stockKey = `${product.id}-${size}`
                        const currentStock = product.stock[size] ?? 0
                        const draft =
                          stockDrafts[stockKey] ?? String(currentStock)
                        const quantity = Number(draft)
                        const isValid =
                          draft.trim() !== "" &&
                          Number.isSafeInteger(quantity) &&
                          quantity >= 0
                        const changed = draft !== String(currentStock)

                        return (
                          <tr
                            key={product.id}
                            className="border-b border-black/10 text-sm last:border-0 transition-colors hover:bg-white/50"
                          >
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-3">
                                <ImageWithFallback
                                  src={product.images[0]}
                                  alt=""
                                  className="h-12 w-10 shrink-0 bg-black/5 object-contain"
                                  loading="lazy"
                                />
                                <div className="min-w-0">
                                  <p className="font-display font-bold uppercase">
                                    {product.name}
                                  </p>
                                  <p className="font-mono text-[0.65rem] text-black/50">
                                    {product.series} · {count} total units
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-3">
                              <label>
                                <span className="sr-only">
                                  Variant for {product.name}
                                </span>
                                <select
                                  value={size}
                                  onChange={(event) => {
                                    const nextSize = product.sizes.find(
                                      (option) => option === event.target.value,
                                    )
                                    if (!nextSize) return
                                    setSelectedInventoryVariants((current) => ({
                                      ...current,
                                      [product.id]: nextSize,
                                    }))
                                  }}
                                  className="w-full min-w-40 border border-black/15 bg-white/70 px-3 py-2 font-mono text-xs outline-none transition-colors focus:border-black focus-visible:ring-1 focus-visible:ring-black"
                                >
                                  {product.sizes.map((option) => (
                                    <option key={option} value={option}>
                                      {option} · {product.stock[option] ?? 0} in
                                      stock
                                    </option>
                                  ))}
                                </select>
                              </label>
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
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                      event.preventDefault()
                                      void saveVariantStock(product, size)
                                    }
                                  }}
                                  onChange={(event) =>
                                    setStockDrafts((current) => ({
                                      ...current,
                                      [stockKey]: event.target.value,
                                    }))
                                  }
                                  className="w-24 border border-black/15 bg-transparent px-3 py-2 font-mono text-sm outline-none transition-colors focus:border-black focus-visible:ring-1 focus-visible:ring-black"
                                />
                              </label>
                            </td>
                            <td className="px-5 py-3">
                              <button
                                type="button"
                                aria-label={`Save stock for ${product.name}, ${size}`}
                                disabled={
                                  !changed ||
                                  !isValid ||
                                  savingStockKey === stockKey
                                }
                                onClick={() =>
                                  void saveVariantStock(product, size)
                                }
                                className="min-w-24 border border-black/20 px-3 py-2 font-mono text-[0.65rem] uppercase tracking-wider transition-colors hover:bg-black hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {savingStockKey === stockKey
                                  ? "Saving…"
                                  : "Save"}
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                      {inventoryProducts.length === 0 && (
                        <tr>
                          <td
                            colSpan={4}
                            className="px-5 py-10 text-center font-mono text-xs text-black/55"
                          >
                            No products match that search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </article>
          </section>

          <div className={activeNav === "Suppliers" ? "" : "hidden"}>
            <SupplierProcurement />
          </div>

          <div className={activeNav === "Account" ? "" : "hidden"}>
            <AccountSettings />
            <section className="mt-6 border border-black/15 bg-white/45 p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                <div>
                  <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
                    User administration
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-black uppercase">
                    Accounts
                  </h2>
                </div>
                <p className="font-mono text-[0.65rem] text-black/50">
                  Showing the latest 100 profiles
                </p>
              </div>
              <p className="mt-3 font-mono text-[0.65rem] leading-5 text-black/50">
                {accountRole === "admin"
                  ? "Role changes are recorded. Your own role cannot be changed here."
                  : "Only administrators can change roles. Role changes are recorded."}
              </p>
              {profilesLoading ? (
                <p className="mt-5 font-mono text-xs text-black/55">
                  Loading accounts…
                </p>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[44rem] text-left">
                    <thead>
                      <tr className="border-b border-black/10 font-mono text-[0.6rem] uppercase text-black/50">
                        <th className="px-3 py-3 font-normal">Name</th>
                        <th className="px-3 py-3 font-normal">Phone</th>
                        <th className="px-3 py-3 font-normal">Role</th>
                        <th className="px-3 py-3 font-normal">Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profiles.map((profile) => (
                        <tr
                          key={profile.id}
                          className="border-b border-black/10 text-sm last:border-0"
                        >
                          <td className="px-3 py-3">{profile.full_name}</td>
                          <td className="px-3 py-3 font-mono text-xs">
                            {profile.phone || "—"}
                          </td>
                          <td className="px-3 py-3">
                            {accountRole === "admin" ? (
                              <select
                                value={profile.role}
                                disabled={
                                  savingOrderId === profile.id ||
                                  profile.id === currentUserId
                                }
                                aria-label={`Role for ${profile.full_name}`}
                                title={
                                  profile.id === currentUserId
                                    ? "Your own role cannot be changed."
                                    : undefined
                                }
                                onChange={(event) =>
                                  void updateProfileRole(
                                    profile.id,
                                    event.target
                                      .value as "customer" | "manager" | "admin",
                                  )
                                }
                                className="border border-black/15 bg-transparent px-2 py-1 font-mono text-xs"
                              >
                                <option value="customer">Customer</option>
                                <option value="manager">Manager</option>
                                <option value="admin">Admin</option>
                              </select>
                            ) : (
                              <span className="font-mono text-xs uppercase">
                                {profile.role}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 font-mono text-xs text-black/55">
                            {formatDate(profile.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <section
            id="sales"
            className={`${
              activeNav === "Sales" ? "" : "hidden"
            } scroll-mt-24 border border-black/15 bg-white/45 p-5 sm:p-6`}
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
              Based on live paid orders across the most recent 14 days.
            </p>
          </section>

          <section
            id="operations"
            className={`${
              activeNav === "Operations" ? "" : "hidden"
            } scroll-mt-24 space-y-6 border border-black/15 bg-white/45 p-5 sm:p-6`}
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
                  Live operational reporting · Supabase views
                </p>
                <h2 className="mt-1 font-display text-2xl font-black uppercase">
                  Operations
                </h2>
              </div>
              <button
                type="button"
                disabled={operationalLoading}
                onClick={() => void loadOperationalReporting()}
                className="self-start border border-black/20 px-4 py-2 font-mono text-xs uppercase tracking-wider hover:bg-black hover:text-white disabled:opacity-50"
              >
                {operationalLoading ? "Loading…" : "Refresh operations"}
              </button>
            </div>

            {operationalError && (
              <p
                role="alert"
                className="border-l-2 border-red-700 px-4 py-3 font-mono text-xs text-red-800"
              >
                {operationalError}
              </p>
            )}

            <div className="grid border-l border-t border-black/15 sm:grid-cols-2 xl:grid-cols-4">
              <article className="border-b border-r border-black/15 p-4">
                <p className="font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                  Total paid revenue
                </p>
                <p className="mt-3 font-display text-2xl font-black">
                  {formatCurrency(operationalSummary.paid_revenue, "PHP")}
                </p>
                <p className="mt-2 font-mono text-[0.65rem] leading-5 text-black/50">
                  {operationalSummary.paid_orders.toLocaleString()} paid orders
                </p>
              </article>
              <article className="border-b border-r border-black/15 p-4">
                <p className="font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                  Awaiting payment
                </p>
                <p className="mt-3 font-display text-2xl font-black">
                  {formatCurrency(operationalSummary.pending_revenue, "PHP")}
                </p>
                <p className="mt-2 font-mono text-[0.65rem] leading-5 text-black/50">
                  Pending payment value
                </p>
              </article>
              <article className="border-b border-r border-black/15 p-4">
                <p className="font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                  Total orders
                </p>
                <p className="mt-3 font-display text-2xl font-black">
                  {operationalSummary.total_orders.toLocaleString()}
                </p>
                <p className="mt-2 font-mono text-[0.65rem] leading-5 text-black/50">
                  All operational orders
                </p>
              </article>
              <article className="border-b border-r border-black/15 p-4">
                <p className="font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                  Live inventory health ({operationalInventoryRows} variants)
                </p>
                <p className="mt-3 font-mono text-xs leading-6">
                  Healthy: {operationalHealthCounts.healthy ?? 0} · Reorder:{" "}
                  {operationalHealthCounts.reorder ?? 0} · Stockout:{" "}
                  {operationalHealthCounts.stockout ?? 0} · Excess:{" "}
                  {operationalHealthCounts.excess ?? 0}
                </p>
              </article>
            </div>

            <div className="border border-black/10">
              <div className="border-b border-black/10 px-4 py-3">
                <h3 className="font-display text-sm font-bold uppercase">
                  Fulfillment status
                </h3>
              </div>
              <dl className="grid gap-px bg-black/10 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Pending", operationalSummary.pending_orders],
                  ["Confirmed", operationalSummary.confirmed_orders],
                  ["Processing", operationalSummary.processing_orders],
                  ["Shipped", operationalSummary.shipped_orders],
                  ["Delivered", operationalSummary.delivered_orders],
                  ["Cancelled", operationalSummary.cancelled_orders],
                  ["Paid", operationalSummary.paid_orders],
                  [
                    "Paid to fulfill",
                    operationalSummary.current_month_paid_to_fulfill,
                  ],
                ].map(([label, value]) => (
                  <div key={String(label)} className="bg-white/45 p-4">
                    <dt className="font-mono text-[0.65rem] uppercase text-black/50">
                      {label}
                    </dt>
                    <dd className="mt-2 font-display text-2xl font-black">
                      {Number(value).toLocaleString()}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section
            id="activity"
            className={`${
              activeNav === "Activity" ? "" : "hidden"
            } scroll-mt-24 space-y-6 border border-black/15 bg-white/45 p-5 sm:p-6`}
          >
            <div>
              <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
                Operational records · latest 100 per stream
              </p>
              <h2 className="mt-1 font-display text-2xl font-black uppercase">
                Activity &amp; Audit
              </h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-black/55">
                Payment, fulfillment, inventory, lifecycle, and administrative
                records are shown directly from the production database.
              </p>
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <ActivityTable
                title="Payments"
                rows={activityRows.payments}
                columns={["Provider", "Status", "Amount", "Created"]}
                render={(row) => [
                  row.provider,
                  row.status,
                  formatCurrency(Number(row.amount), row.currency),
                  formatDate(row.created_at),
                ]}
              />
              <ActivityTable
                title="Payment events"
                rows={activityRows.paymentEvents}
                columns={["Event", "Provider event", "Processed"]}
                render={(row) => [
                  row.event_type,
                  row.provider_event_id,
                  formatDate(row.processed_at),
                ]}
              />
              <ActivityTable
                title="Shipments"
                rows={activityRows.shipments}
                columns={["Carrier", "Tracking", "Status", "Shipped"]}
                render={(row) => [
                  row.carrier ?? "—",
                  row.tracking_number ?? "—",
                  row.status,
                  row.shipped_at ? formatDate(row.shipped_at) : "—",
                ]}
              />
              <ActivityTable
                title="Returns"
                rows={activityRows.returns}
                columns={["Reason", "Status", "Restock", "Created"]}
                render={(row) => [
                  row.reason,
                  row.status,
                  row.restock ? "Yes" : "No",
                  formatDate(row.created_at),
                ]}
              />
              <ActivityTable
                title="Inventory movements"
                rows={activityRows.inventoryMovements}
                columns={["Movement", "Quantity", "Reference", "Created"]}
                render={(row) => [
                  row.movement_type,
                  row.quantity_change.toLocaleString(),
                  row.reference_type,
                  formatDate(row.created_at),
                ]}
              />
              <ActivityTable
                title="Order lifecycle"
                rows={activityRows.statusHistory}
                columns={["From", "To", "Payment", "Created"]}
                render={(row) => [
                  row.from_status ?? "—",
                  row.to_status,
                  `${row.from_payment_status ?? "—"} → ${
                    row.to_payment_status ?? "—"
                  }`,
                  formatDate(row.created_at),
                ]}
              />
              <ActivityTable
                title="Administrative audit"
                rows={activityRows.auditLog}
                columns={["Action", "Entity", "Details", "Created"]}
                render={(row) => [
                  row.action,
                  `${row.entity_type}${
                    row.entity_id ? ` #${row.entity_id}` : ""
                  }`,
                  JSON.stringify(row.details),
                  formatDate(row.created_at),
                ]}
              />
            </div>
          </section>

          <footer className="mt-auto flex justify-end border-t border-black/10 pt-5">
            <button
              type="button"
              onClick={() => navigateToSection("Overview")}
              className="self-start border border-black/20 px-4 py-2 font-mono text-[0.65rem] uppercase tracking-wider transition-colors hover:bg-black hover:text-white sm:self-auto"
            >
              Back to top ↑
            </button>
          </footer>
        </main>
      </div>
    </div>
  )
}

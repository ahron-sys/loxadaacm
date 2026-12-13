import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react"

import { Link, useNavigate, useSearchParams } from "react-router"

import { endAdminSession } from "../admin/auth"

import {
  canSetOrderStatus,
  readAdminOrders,
  type AdminOrder,
  type OrderStatus,
} from "../admin/orders"
import {
  aggregateSalesPeriods,
  salesMetricValue,
  summarizeSalesPeriods,
  type DailySalesRecord,
  type SalesMetric,
  type SalesTimeGrain,
} from "../admin/salesAnalytics"
import SalesTrendChart from "../admin/SalesTrendChart"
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
const ACTIVITY_PAGE_SIZE = 25
const PROFILE_PAGE_SIZE = 25
const SALES_PAGE_SIZE = 31
const SALES_ANALYTICS_PAGE_SIZE = 500
const INVENTORY_HEALTH_PAGE_SIZE = 500
const OVERVIEW_PAGE_SIZE = 500
const REPORTING_START = "2024-01-01"
const REPORTING_END = "2026-12-12"

type ActivityStream = "payments" | "paymentEvents" | "shipments" | "returns" | "inventoryMovements" | "statusHistory" | "auditLog"

type ActivityPages = Record<ActivityStream, number>
type ReportingScope = "combined" | "real" | "synthetic"
function filterReportingRows<T extends { is_synthetic?: boolean }>(
  rows: T[],
  scope: ReportingScope,
) {
  if (scope === "combined") return rows
  return rows.filter((row) =>
    scope === "synthetic"
      ? row.is_synthetic === true
      : row.is_synthetic !== true,
  )
}

async function loadInventoryHealthSummary(
  client: ReturnType<typeof getSupabaseClient>,
  scope: ReportingScope = "combined",
) {
  const counts: Record<string, number> = {}
  let quantityOnHand = 0
  let virtualQuantityOnHand = 0
  let totalCount = 0

  if (scope !== "combined") {
    const variantTotals = new Map<string, { quantity: number }>()
    for (let offset = 0; ; offset += INVENTORY_HEALTH_PAGE_SIZE) {
      let query = client
        .from("inventory_lots")
        .select("product_variant_id, quantity_remaining, reserved_remaining", {
          count: "exact",
        })
        .eq("is_active", true)
        .order("product_variant_id")
        .range(offset, offset + INVENTORY_HEALTH_PAGE_SIZE - 1)

      if (scope === "real") {
        query = query.like("origin_type", "real_%")
      } else {
        query = query.like("origin_type", "synthetic_%")
      }

      const { data, count, error } = await query
      if (error) throw error
      if (count === null) {
        throw new Error("Unable to count scoped inventory lots.")
      }

      const rows = data ?? []
      for (const row of rows) {
        const id = String(row.product_variant_id)
        const quantity =
          Number(row.quantity_remaining ?? 0) -
          Number(row.reserved_remaining ?? 0)
        const current = variantTotals.get(id)
        variantTotals.set(id, {
          quantity: (current?.quantity ?? 0) + quantity,
        })
      }

      if (offset + rows.length >= count) break
      if (rows.length === 0) {
        throw new Error("Scoped inventory lot pagination stopped early.")
      }
    }

    totalCount = variantTotals.size
    for (const { quantity } of variantTotals.values()) {
      quantityOnHand += quantity
      const key =
        quantity === 0
          ? "stockout"
          : quantity <= 5
            ? "reorder"
            : quantity >= 50
              ? "excess"
              : "healthy"
      counts[key] = (counts[key] ?? 0) + 1
    }
    if (scope === "synthetic") {
      virtualQuantityOnHand = quantityOnHand
      quantityOnHand = 0
    }
    return { counts, quantityOnHand, virtualQuantityOnHand, totalCount }
  }

  for (let offset = 0; ; offset += INVENTORY_HEALTH_PAGE_SIZE) {
    const { data, count, error } = await client
      .from("admin_v_inventory_health")
      .select(
        "product_variant_id, inventory_health, quantity_on_hand, virtual_quantity_on_hand",
        { count: "exact" },
      )
      .order("product_variant_id")
      .range(offset, offset + INVENTORY_HEALTH_PAGE_SIZE - 1)

    if (error) throw error
    if (count === null) {
      throw new Error("Unable to count live inventory health records.")
    }

    totalCount = count
    const rows = data ?? []
    for (const row of rows) {
      const key = String(row.inventory_health ?? "unknown")
      counts[key] = (counts[key] ?? 0) + 1
      quantityOnHand += Number(row.quantity_on_hand ?? 0)
      virtualQuantityOnHand += Number(row.virtual_quantity_on_hand ?? 0)
    }

    if (offset + rows.length >= totalCount) break
    if (rows.length === 0) {
      throw new Error(
        "Inventory health pagination stopped before all rows loaded.",
      )
    }
  }

  return { counts, quantityOnHand, virtualQuantityOnHand, totalCount }
}

async function loadAwaitingPaymentSummary(
  client: ReturnType<typeof getSupabaseClient>,
  scope: ReportingScope,
) {
  let count = 0
  let total = 0

  for (let offset = 0; ; offset += OVERVIEW_PAGE_SIZE) {
    let query = client
      .from("orders")
      .select("id, total", { count: "exact" })
      .eq("payment_status", "pending")
      .neq("status", "cancelled")
      .order("id")
      .range(offset, offset + OVERVIEW_PAGE_SIZE - 1)

    if (scope === "real") query = query.eq("is_synthetic", false)
    if (scope === "synthetic") query = query.eq("is_synthetic", true)

    const { data, error, count: resultCount } = await query
    if (error) throw error
    if (resultCount === null) {
      throw new Error("Unable to count orders awaiting payment.")
    }

    const rows = data ?? []
    count = resultCount
    for (const row of rows) total += Number(row.total ?? 0)

    if (offset + rows.length >= resultCount) break
    if (rows.length === 0) {
      throw new Error(
        "Awaiting-payment pagination stopped before all rows loaded.",
      )
    }
  }

  return { count, total }
}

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

function dateOffset(offset: number) {
  const date = new Date()
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCDate(date.getUTCDate() - offset)
  return date.toISOString().slice(0, 10)
}

function firstDayOfCurrentMonth() {
  return `${dateOffset(0).slice(0, 7)}-01`
}

function sanitizeProfileSearch(value: string) {
  return value
    .trim()
    .replace(/[\\%_*]/g, "")
    .slice(0, 100)
}

function sanitizeOrderSearch(value: string) {
  return value.trim().replace(/[^a-zA-Z0-9@._+-]/g, "")
}

async function getEdgeFunctionErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && "context" in error) {
    const context = error.context
    if (context instanceof Response) {
      try {
        const body: unknown = await context.clone().json()
        if (
          body &&
          typeof body === "object" &&
          "error" in body &&
          typeof body.error === "string"
        ) {
          return body.error
        }
      } catch {
        return error.message || fallback
      }
    }
  }

  return error instanceof Error ? error.message : fallback
}

function RecordPagination({
  page,
  pageSize,
  totalCount,
  subject,
  disabled,
  onPageChange,
}: {
  page: number
  pageSize: number
  totalCount: number
  subject: string
  disabled: boolean
  onPageChange: (page: number) => void
}) {
  const pageCount = Math.ceil(totalCount / pageSize)
  const firstRecord = totalCount === 0 ? 0 : page * pageSize + 1
  const lastRecord = Math.min((page + 1) * pageSize, totalCount)

  return (
    <div className="flex flex-col gap-3 border-t border-black/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-mono text-[0.65rem] text-black/55" aria-live="polite">
        Showing {firstRecord}–{lastRecord} of {totalCount.toLocaleString()}{" "}
        {subject}
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={disabled || page === 0}
          onClick={() => onPageChange(page - 1)}
          className="border border-black/15 px-3 py-2 font-mono text-[0.65rem] uppercase disabled:opacity-40"
          aria-label={`Previous page of ${subject}`}
        >
          Previous
        </button>
        <span className="min-w-20 text-center font-mono text-[0.65rem] text-black/55">
          Page {pageCount === 0 ? 0 : page + 1} of {pageCount}
        </span>
        <button
          type="button"
          disabled={disabled || page + 1 >= pageCount}
          onClick={() => onPageChange(page + 1)}
          className="border border-black/15 px-3 py-2 font-mono text-[0.65rem] uppercase disabled:opacity-40"
          aria-label={`Next page of ${subject}`}
        >
          Next
        </button>
      </div>
    </div>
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
  page,
  totalCount,
  loading,
  onPageChange,
}: {
  title: string
  rows: T[]
  columns: string[]
  render: (row: T) => string[]
  page: number
  totalCount: number
  loading: boolean
  onPageChange: (page: number) => void
}) {
  return (
    <article className="border border-black/10" aria-busy={loading}>
      <div className="border-b border-black/10 px-4 py-3">
        <h3 className="font-display text-sm font-bold uppercase">
          {title} ({totalCount.toLocaleString()})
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
      <RecordPagination
        page={page}
        pageSize={ACTIVITY_PAGE_SIZE}
        totalCount={totalCount}
        subject={`${title.toLowerCase()} records`}
        disabled={loading}
        onPageChange={onPageChange}
      />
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

  const [searchParams] = useSearchParams()
  const initialSection = NAV_ITEMS.find(
    (item) => item.target === searchParams.get("section"),
  )?.label
  const [activeNav, setActiveNav] = useState(initialSection ?? "Overview")
  const [reportingScope, setReportingScope] =
    useState<ReportingScope>("combined")

  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const [toast, setToast] = useState("")

  const [operationalLoading, setOperationalLoading] = useState(true)
  const [operationalError, setOperationalError] = useState("")
  const [overviewStartInput, setOverviewStartInput] = useState(
    () => REPORTING_START,
  )
  const [overviewEndInput, setOverviewEndInput] = useState(() => REPORTING_END)
  const [overviewRange, setOverviewRange] = useState(() => ({
    from: REPORTING_START,
    to: REPORTING_END,
  }))
  const [overviewRangeError, setOverviewRangeError] = useState("")
  const [overviewMetrics, setOverviewMetrics] = useState({
    orderCount: 0,
    paidRevenue: 0,
    paidToFulfill: 0,
  })
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [overviewError, setOverviewError] = useState("")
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
  const [awaitingPaymentSummary, setAwaitingPaymentSummary] = useState({
    count: 0,
    total: 0,
  })
  const [operationalHealthCounts, setOperationalHealthCounts] =
    useState<Record<string, number>>({})
  const [operationalInventoryRows, setOperationalInventoryRows] = useState(0)
  const [availableInventoryUnits, setAvailableInventoryUnits] = useState(0)
  const [virtualInventoryUnits, setVirtualInventoryUnits] = useState(0)
  const [catalogProductCount, setCatalogProductCount] = useState(0)
  const [salesAnalysisRows, setSalesAnalysisRows] =
    useState<DailySalesRecord[]>([])
  const [salesPage, setSalesPage] = useState(0)
  const [salesCount, setSalesCount] = useState(0)
  const [salesLoading, setSalesLoading] = useState(true)
  const [salesError, setSalesError] = useState("")
  const [salesStartInput, setSalesStartInput] = useState(() => REPORTING_START)
  const [salesEndInput, setSalesEndInput] = useState(() => REPORTING_END)
  const [salesRange, setSalesRange] = useState(() => ({
    from: REPORTING_START,
    to: REPORTING_END,
  }))
  const [salesRangeError, setSalesRangeError] = useState("")
  const [salesTimeGrain, setSalesTimeGrain] = useState<SalesTimeGrain>("month")
  const [salesMetric, setSalesMetric] = useState<SalesMetric>("paid_revenue")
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
      payment_id: string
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
      product_variant_id: string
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
      actor_id: string | null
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
  const [activityPages, setActivityPages] = useState<ActivityPages>({
    payments: 0,
    paymentEvents: 0,
    shipments: 0,
    returns: 0,
    inventoryMovements: 0,
    statusHistory: 0,
    auditLog: 0,
  })
  const [activityCounts, setActivityCounts] =
    useState<Record<ActivityStream, number>>({
      payments: 0,
      paymentEvents: 0,
      shipments: 0,
      returns: 0,
      inventoryMovements: 0,
      statusHistory: 0,
      auditLog: 0,
    })
  const [activityLoading, setActivityLoading] = useState(true)
  const [activityError, setActivityError] = useState("")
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
    account_removal_pending_at: string | null
  }[]>([])
  const [profilesLoading, setProfilesLoading] = useState(true)
  const [profilesPage, setProfilesPage] = useState(0)
  const [profilesCount, setProfilesCount] = useState(0)
  const [profilesError, setProfilesError] = useState("")
  const [profilesSearch, setProfilesSearch] = useState("")
  const [appliedProfilesSearch, setAppliedProfilesSearch] = useState("")
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null)
  const [profileContactDraft, setProfileContactDraft] = useState({
    fullName: "",
    phone: "",
  })

  const ordersRequestId = useRef(0)
  const operationalRequestId = useRef(0)
  const overviewRequestId = useRef(0)
  const salesRequestId = useRef(0)
  const activityRequestId = useRef(0)
  const profilesRequestId = useRef(0)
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

      if (reportingScope === "real")
        pageQuery = pageQuery.eq("is_synthetic", false)
      if (reportingScope === "synthetic")
        pageQuery = pageQuery.eq("is_synthetic", true)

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
      if (count === null) throw new Error("Unable to count matching orders.")

      if (requestId !== ordersRequestId.current) return
      const lastPage = Math.max(0, Math.ceil(count / ORDER_PAGE_SIZE) - 1)
      if (orderPage > lastPage) {
        setOrders([])
        setMatchingOrderCount(count)
        setOrderPage(lastPage)
        return
      }
      setOrders(readAdminOrders(data))
      setMatchingOrderCount(count)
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
  }, [
    dateFrom,
    dateTo,
    orderPage,
    paymentFilter,
    query,
    reportingScope,
    statusFilter,
  ])

  useEffect(() => {
    void refreshOrders()
  }, [refreshOrders])

  useEffect(() => {
    const target = NAV_ITEMS.find((item) => item.label === activeNav)?.target
    if (!target) return

    document
      .getElementById(target)
      ?.scrollIntoView({ behavior: "instant", block: "start" })
  }, [activeNav])

  const loadOperationalReporting = useCallback(async () => {
    const requestId = operationalRequestId.current + 1
    operationalRequestId.current = requestId
    setOperationalLoading(true)
    setOperationalError("")
    try {
      const client = getSupabaseClient()
      const summaryView =
        reportingScope === "real"
          ? "admin_v_operational_summary_real"
          : reportingScope === "synthetic"
            ? "admin_v_operational_summary_synthetic"
            : "admin_v_operational_summary"
      const [
        summaryRes,
        healthSummary,
        awaitingPayment,
        userRes,
        productCountRes,
      ] = await Promise.all([
        client.from(summaryView).select("*").maybeSingle(),
        loadInventoryHealthSummary(client, reportingScope),
        loadAwaitingPaymentSummary(client, reportingScope),
        client.auth.getUser(),
        client
          .from("products")
          .select("id", { count: "exact", head: true })
          .eq("is_active", true),
      ])

      if (requestId !== operationalRequestId.current) return
      if (summaryRes.error) throw summaryRes.error
      if (userRes.error) throw userRes.error
      if (productCountRes.error) throw productCountRes.error
      if (productCountRes.count === null) {
        throw new Error("Unable to count active catalog products.")
      }

      const currentUser = userRes.data.user
      const currentProfileRes = currentUser
        ? await client
            .from("profiles")
            .select("role")
            .eq("id", currentUser.id)
            .maybeSingle()
        : null
      if (currentProfileRes?.error) throw currentProfileRes.error
      if (requestId !== operationalRequestId.current) return

      if (summaryRes.data) setOperationalSummary(summaryRes.data)

      setAwaitingPaymentSummary(awaitingPayment)
      setOperationalHealthCounts(healthSummary.counts)
      setOperationalInventoryRows(healthSummary.totalCount)
      setAvailableInventoryUnits(healthSummary.quantityOnHand)
      setVirtualInventoryUnits(healthSummary.virtualQuantityOnHand)
      setCatalogProductCount(productCountRes.count)

      setCurrentUserId(currentUser?.id ?? null)
      const currentRole = currentProfileRes?.data?.role
      setAccountRole(
        currentRole === "admin" || currentRole === "manager"
          ? currentRole
          : null,
      )
    } catch (error) {
      if (requestId !== operationalRequestId.current) return
      setOperationalError(
        error instanceof Error
          ? error.message
          : "Unable to load operational reporting.",
      )
    } finally {
      if (requestId === operationalRequestId.current)
        setOperationalLoading(false)
    }
  }, [reportingScope])

  const loadOverviewMetrics = useCallback(async () => {
    const requestId = overviewRequestId.current + 1
    overviewRequestId.current = requestId
    setOverviewLoading(true)
    setOverviewError("")
    try {
      const client = getSupabaseClient()
      const salesView =
        reportingScope === "real"
          ? "admin_v_sales_daily_real"
          : reportingScope === "synthetic"
            ? "admin_v_sales_daily_synthetic"
            : "admin_v_sales_daily"
      let offset = 0
      let orderCount = 0
      let paidRevenue = 0
      let paidToFulfill = 0

      for (;;) {
        let query = client
          .from(salesView)
          .select(
            "sale_date, order_count, paid_revenue, paid_to_fulfill_count",
            {
              count: "exact",
            },
          )
          .order("sale_date", { ascending: false })
          .range(offset, offset + OVERVIEW_PAGE_SIZE - 1)
        if (overviewRange.from)
          query = query.gte("sale_date", overviewRange.from)
        if (overviewRange.to) query = query.lte("sale_date", overviewRange.to)

        const { data, error, count } = await query
        if (error) throw error
        if (requestId !== overviewRequestId.current) return
        if (count === null) {
          throw new Error("Unable to count overview sales records.")
        }

        const rows = data ?? []
        for (const row of rows) {
          orderCount += Number(row.order_count ?? 0)
          paidRevenue += Number(row.paid_revenue ?? 0)
          paidToFulfill += Number(row.paid_to_fulfill_count ?? 0)
        }

        if (offset + rows.length >= count) break
        if (rows.length === 0) {
          throw new Error("Overview pagination stopped before all rows loaded.")
        }
        offset += rows.length
      }

      if (requestId !== overviewRequestId.current) return
      setOverviewMetrics({ orderCount, paidRevenue, paidToFulfill })
    } catch (error) {
      if (requestId !== overviewRequestId.current) return
      setOverviewMetrics({ orderCount: 0, paidRevenue: 0, paidToFulfill: 0 })
      setOverviewError(
        error instanceof Error
          ? error.message
          : "Unable to load date-range overview metrics.",
      )
    } finally {
      if (requestId === overviewRequestId.current) setOverviewLoading(false)
    }
  }, [overviewRange, reportingScope])

  const loadSalesHistory = useCallback(async () => {
    const requestId = salesRequestId.current + 1
    salesRequestId.current = requestId
    setSalesLoading(true)
    setSalesError("")
    try {
      const client = getSupabaseClient()
      const salesView =
        reportingScope === "real"
          ? "admin_v_sales_daily_real"
          : reportingScope === "synthetic"
            ? "admin_v_sales_daily_synthetic"
            : "admin_v_sales_daily"
      const allRows: DailySalesRecord[] = []
      let offset = 0
      let count: number | null = null
      for (;;) {
        let query = client
          .from(salesView)
          .select("sale_date, order_count, paid_order_count, paid_revenue", {
            count: "exact",
          })
          .order("sale_date", { ascending: false })
          .range(offset, offset + SALES_ANALYTICS_PAGE_SIZE - 1)
        if (salesRange.from) query = query.gte("sale_date", salesRange.from)
        if (salesRange.to) query = query.lte("sale_date", salesRange.to)

        const { data, error, count: resultCount } = await query
        if (error) throw error
        if (requestId !== salesRequestId.current) return
        if (resultCount === null) {
          throw new Error("Unable to count daily sales records.")
        }

        count = resultCount
        const rows = data ?? []
        allRows.push(...rows)
        if (offset + rows.length >= resultCount) break
        if (rows.length === 0) {
          throw new Error(
            "Sales history pagination stopped before all rows loaded.",
          )
        }
        offset += rows.length
      }

      if (requestId !== salesRequestId.current) return
      setSalesCount(count ?? 0)
      setSalesAnalysisRows(allRows)
    } catch (error) {
      if (requestId !== salesRequestId.current) return
      setSalesAnalysisRows([])
      setSalesCount(0)
      setSalesError(
        error instanceof Error
          ? error.message
          : "Unable to load sales history.",
      )
    } finally {
      if (requestId === salesRequestId.current) setSalesLoading(false)
    }
  }, [salesRange, reportingScope])

  const loadActivityHistory = useCallback(async () => {
    const requestId = activityRequestId.current + 1
    activityRequestId.current = requestId
    setActivityLoading(true)
    setActivityError("")
    try {
      const client = getSupabaseClient()
      const [
        paymentsRes,
        paymentEventsRes,
        shipmentsRes,
        returnsRes,
        inventoryMovementsRes,
        statusHistoryRes,
        auditLogRes,
      ] = await Promise.all([
        (() => {
          let query = client
            .from("payments")
            .select(
              "id, order_id, provider, status, amount, currency, created_at, is_synthetic",
              { count: "exact" },
            )
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .range(
              activityPages.payments * ACTIVITY_PAGE_SIZE,
              (activityPages.payments + 1) * ACTIVITY_PAGE_SIZE - 1,
            )
          if (reportingScope === "real") query = query.eq("is_synthetic", false)
          if (reportingScope === "synthetic")
            query = query.eq("is_synthetic", true)
          return query
        })(),
        (() => {
          let query = client
            .from("payment_events")
            .select(
              "id, payment_id, provider_event_id, event_type, processed_at, is_synthetic",
              { count: "exact" },
            )
            .order("processed_at", { ascending: false })
            .order("id", { ascending: false })
            .range(
              activityPages.paymentEvents * ACTIVITY_PAGE_SIZE,
              (activityPages.paymentEvents + 1) * ACTIVITY_PAGE_SIZE - 1,
            )
          if (reportingScope === "real") query = query.eq("is_synthetic", false)
          if (reportingScope === "synthetic")
            query = query.eq("is_synthetic", true)
          return query
        })(),
        (() => {
          let query = client
            .from("shipments")
            .select(
              "id, order_id, carrier, tracking_number, status, shipped_at, is_synthetic",
              { count: "exact" },
            )
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .range(
              activityPages.shipments * ACTIVITY_PAGE_SIZE,
              (activityPages.shipments + 1) * ACTIVITY_PAGE_SIZE - 1,
            )
          if (reportingScope === "real") query = query.eq("is_synthetic", false)
          if (reportingScope === "synthetic")
            query = query.eq("is_synthetic", true)
          return query
        })(),
        (() => {
          let query = client
            .from("returns")
            .select(
              "id, order_id, reason, status, restock, created_at, is_synthetic",
              { count: "exact" },
            )
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .range(
              activityPages.returns * ACTIVITY_PAGE_SIZE,
              (activityPages.returns + 1) * ACTIVITY_PAGE_SIZE - 1,
            )
          if (reportingScope === "real") query = query.eq("is_synthetic", false)
          if (reportingScope === "synthetic")
            query = query.eq("is_synthetic", true)
          return query
        })(),
        (() => {
          let query = client
            .from("inventory_movements")
            .select(
              "id, product_variant_id, movement_type, quantity_change, reference_type, reference_id, reason, created_at, is_synthetic",
              { count: "exact" },
            )
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .range(
              activityPages.inventoryMovements * ACTIVITY_PAGE_SIZE,
              (activityPages.inventoryMovements + 1) * ACTIVITY_PAGE_SIZE - 1,
            )
          if (reportingScope === "real") query = query.eq("is_synthetic", false)
          if (reportingScope === "synthetic")
            query = query.eq("is_synthetic", true)
          return query
        })(),
        (() => {
          let query = client
            .from("order_status_history")
            .select(
              "id, order_id, from_status, to_status, from_payment_status, to_payment_status, reason, created_at, is_synthetic",
              { count: "exact" },
            )
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .range(
              activityPages.statusHistory * ACTIVITY_PAGE_SIZE,
              (activityPages.statusHistory + 1) * ACTIVITY_PAGE_SIZE - 1,
            )
          if (reportingScope === "real") query = query.eq("is_synthetic", false)
          if (reportingScope === "synthetic")
            query = query.eq("is_synthetic", true)
          return query
        })(),
        (() => {
          let query = client
            .from("admin_audit_log")
            .select(
              "id, actor_id, action, entity_type, entity_id, details, created_at, is_synthetic",
              { count: "exact" },
            )
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .range(
              activityPages.auditLog * ACTIVITY_PAGE_SIZE,
              (activityPages.auditLog + 1) * ACTIVITY_PAGE_SIZE - 1,
            )
          if (reportingScope === "real") query = query.eq("is_synthetic", false)
          if (reportingScope === "synthetic")
            query = query.eq("is_synthetic", true)
          return query
        })(),
      ])

      if (requestId !== activityRequestId.current) return
      if (paymentsRes.error) throw paymentsRes.error
      if (paymentEventsRes.error) throw paymentEventsRes.error
      if (shipmentsRes.error) throw shipmentsRes.error
      if (returnsRes.error) throw returnsRes.error
      if (inventoryMovementsRes.error) throw inventoryMovementsRes.error
      if (statusHistoryRes.error) throw statusHistoryRes.error
      if (auditLogRes.error) throw auditLogRes.error
      if (
        paymentsRes.count === null ||
        paymentEventsRes.count === null ||
        shipmentsRes.count === null ||
        returnsRes.count === null ||
        inventoryMovementsRes.count === null ||
        statusHistoryRes.count === null ||
        auditLogRes.count === null
      ) {
        throw new Error("Unable to count all operational history records.")
      }

      const counts: Record<ActivityStream, number> = {
        payments: paymentsRes.count,
        paymentEvents: paymentEventsRes.count,
        shipments: shipmentsRes.count,
        returns: returnsRes.count,
        inventoryMovements: inventoryMovementsRes.count,
        statusHistory: statusHistoryRes.count,
        auditLog: auditLogRes.count,
      }
      setActivityCounts(counts)
      const lastPages: ActivityPages = {
        payments: Math.max(
          0,
          Math.ceil(counts.payments / ACTIVITY_PAGE_SIZE) - 1,
        ),
        paymentEvents: Math.max(
          0,
          Math.ceil(counts.paymentEvents / ACTIVITY_PAGE_SIZE) - 1,
        ),
        shipments: Math.max(
          0,
          Math.ceil(counts.shipments / ACTIVITY_PAGE_SIZE) - 1,
        ),
        returns: Math.max(
          0,
          Math.ceil(counts.returns / ACTIVITY_PAGE_SIZE) - 1,
        ),
        inventoryMovements: Math.max(
          0,
          Math.ceil(counts.inventoryMovements / ACTIVITY_PAGE_SIZE) - 1,
        ),
        statusHistory: Math.max(
          0,
          Math.ceil(counts.statusHistory / ACTIVITY_PAGE_SIZE) - 1,
        ),
        auditLog: Math.max(
          0,
          Math.ceil(counts.auditLog / ACTIVITY_PAGE_SIZE) - 1,
        ),
      }
      if (
        activityPages.payments > lastPages.payments ||
        activityPages.paymentEvents > lastPages.paymentEvents ||
        activityPages.shipments > lastPages.shipments ||
        activityPages.returns > lastPages.returns ||
        activityPages.inventoryMovements > lastPages.inventoryMovements ||
        activityPages.statusHistory > lastPages.statusHistory ||
        activityPages.auditLog > lastPages.auditLog
      ) {
        setActivityPages((current) => ({
          payments: Math.min(current.payments, lastPages.payments),
          paymentEvents: Math.min(
            current.paymentEvents,
            lastPages.paymentEvents,
          ),
          shipments: Math.min(current.shipments, lastPages.shipments),
          returns: Math.min(current.returns, lastPages.returns),
          inventoryMovements: Math.min(
            current.inventoryMovements,
            lastPages.inventoryMovements,
          ),
          statusHistory: Math.min(
            current.statusHistory,
            lastPages.statusHistory,
          ),
          auditLog: Math.min(current.auditLog, lastPages.auditLog),
        }))
        return
      }
      setActivityRows({
        payments: filterReportingRows(paymentsRes.data ?? [], reportingScope),
        paymentEvents: filterReportingRows(
          paymentEventsRes.data ?? [],
          reportingScope,
        ),
        shipments: filterReportingRows(shipmentsRes.data ?? [], reportingScope),
        returns: filterReportingRows(returnsRes.data ?? [], reportingScope),
        inventoryMovements: filterReportingRows(
          inventoryMovementsRes.data ?? [],
          reportingScope,
        ),
        statusHistory: filterReportingRows(
          statusHistoryRes.data ?? [],
          reportingScope,
        ),
        auditLog: filterReportingRows(auditLogRes.data ?? [], reportingScope),
      })
    } catch (error) {
      if (requestId !== activityRequestId.current) return
      setActivityError(
        error instanceof Error
          ? error.message
          : "Unable to load operational history.",
      )
    } finally {
      if (requestId === activityRequestId.current) setActivityLoading(false)
    }
  }, [activityPages, reportingScope])

  const loadProfiles = useCallback(async () => {
    const requestId = profilesRequestId.current + 1
    profilesRequestId.current = requestId
    setProfilesLoading(true)
    setProfilesError("")
    try {
      const client = getSupabaseClient()
      let profilesQuery = client
        .from("profiles")
        .select(
          "id, full_name, role, phone, created_at, account_removal_pending_at",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(
          profilesPage * PROFILE_PAGE_SIZE,
          (profilesPage + 1) * PROFILE_PAGE_SIZE - 1,
        )
      if (reportingScope === "real")
        profilesQuery = profilesQuery.eq("is_synthetic", false)
      if (reportingScope === "synthetic")
        profilesQuery = profilesQuery.eq("is_synthetic", true)
      const profileSearch = sanitizeProfileSearch(appliedProfilesSearch)
      if (profileSearch) {
        profilesQuery = profilesQuery.ilike("full_name", `%${profileSearch}%`)
      }

      const { data, error, count } = await profilesQuery
      if (error) throw error
      if (count === null) throw new Error("Unable to count matching profiles.")
      if (requestId !== profilesRequestId.current) return

      setProfilesCount(count)
      const lastPage = Math.max(0, Math.ceil(count / PROFILE_PAGE_SIZE) - 1)
      if (profilesPage > lastPage) {
        setProfiles([])
        setProfilesPage(lastPage)
        return
      }
      setProfiles(data ?? [])
    } catch (error) {
      if (requestId !== profilesRequestId.current) return
      setProfilesError(
        error instanceof Error ? error.message : "Unable to load accounts.",
      )
    } finally {
      if (requestId === profilesRequestId.current) setProfilesLoading(false)
    }
  }, [appliedProfilesSearch, profilesPage, reportingScope])

  useEffect(() => {
    void loadOperationalReporting()
  }, [loadOperationalReporting])

  useEffect(() => {
    void loadOverviewMetrics()
  }, [loadOverviewMetrics])

  useEffect(() => {
    void loadSalesHistory()
  }, [loadSalesHistory])

  useEffect(() => {
    void loadActivityHistory()
  }, [loadActivityHistory])

  useEffect(() => {
    void loadProfiles()
  }, [loadProfiles])

  const refreshDashboardData = useCallback(async () => {
    await Promise.all([
      refreshOrders(),
      loadOperationalReporting(),
      loadOverviewMetrics(),
      loadSalesHistory(),
      loadActivityHistory(),
      loadProfiles(),
    ])
  }, [
    loadActivityHistory,
    loadOverviewMetrics,
    loadOperationalReporting,
    loadProfiles,
    loadSalesHistory,
    refreshOrders,
  ])

  useEffect(() => {
    if (!toast) return

    const timer = window.setTimeout(() => setToast(""), 3000)

    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    setOrderPage(0)
  }, [query, statusFilter, paymentFilter, dateFrom, dateTo])

  const now = new Date()
  const overviewDisplayMetrics = [
    {
      label: "Orders in range",
      value: overviewMetrics.orderCount.toLocaleString(),
    },
    {
      label: "Paid sales in range",
      value: formatCurrency(overviewMetrics.paidRevenue, "PHP"),
    },
    {
      label: "Paid to fulfill in range",
      value: overviewMetrics.paidToFulfill.toLocaleString(),
    },
    {
      label: "Saleable units now",
      value: availableInventoryUnits.toLocaleString(),
    },
    {
      label: "Virtual units · not saleable",
      value: virtualInventoryUnits.toLocaleString(),
    },
    {
      label: "Active catalog products",
      value: catalogProductCount.toLocaleString(),
    },
  ]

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

  const salesPeriods = useMemo(
    () =>
      aggregateSalesPeriods(
        salesAnalysisRows,
        salesTimeGrain,
        salesRange.from,
        salesRange.to,
      ),
    [salesAnalysisRows, salesRange, salesTimeGrain],
  )
  const salesInsights = useMemo(
    () => summarizeSalesPeriods(salesPeriods),
    [salesPeriods],
  )
  const salesPageCount = Math.ceil(salesCount / SALES_PAGE_SIZE)

  useEffect(() => {
    const lastPage = Math.max(0, salesPageCount - 1)
    if (salesPage > lastPage) setSalesPage(lastPage)
  }, [salesPage, salesPageCount])

  const recentDailySales = useMemo(() => {
    const pageRows = salesAnalysisRows
      .slice(salesPage * SALES_PAGE_SIZE, (salesPage + 1) * SALES_PAGE_SIZE)
      .sort((left, right) => left.sale_date.localeCompare(right.sale_date))
    return pageRows.map((row) => ({
      date: row.sale_date,
      paidOrders: Number(row.paid_order_count ?? 0),
      paidRevenue: Number(row.paid_revenue ?? 0),
    }))
  }, [salesAnalysisRows, salesPage])

  const maxSalesMetric = Math.max(
    1,

    ...salesPeriods.map((period) => salesMetricValue(period, salesMetric)),
  )
  const salesMetricLabel =
    salesMetric === "paid_revenue"
      ? "Paid revenue"
      : salesMetric === "paid_orders"
        ? "Paid orders"
        : "Order records"
  const navigateToSection = (label: string) => {
    setActiveNav(label)

    setMobileNavOpen(false)
  }
  const changeActivityPage = (stream: ActivityStream, page: number) => {
    setActivityPages((current) => ({ ...current, [stream]: page }))
  }
  const applyOverviewRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (
      overviewStartInput &&
      overviewEndInput &&
      overviewStartInput > overviewEndInput
    ) {
      setOverviewRangeError("Start date must be on or before the end date.")
      return
    }
    setOverviewRangeError("")
    setOverviewRange({ from: overviewStartInput, to: overviewEndInput })
  }
  const showAllOverviewHistory = () => {
    setOverviewStartInput("")
    setOverviewEndInput("")
    setOverviewRangeError("")
    setOverviewRange({ from: "", to: "" })
  }
  const applySalesRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (salesStartInput && salesEndInput && salesStartInput > salesEndInput) {
      setSalesRangeError("Start date must be on or before the end date.")
      return
    }
    setSalesRangeError("")
    setSalesPage(0)
    setSalesRange({ from: salesStartInput, to: salesEndInput })
  }
  const showAllSalesHistory = () => {
    setSalesStartInput("")
    setSalesEndInput("")
    setSalesRangeError("")
    setSalesPage(0)
    setSalesRange({ from: "", to: "" })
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
      void refreshDashboardData()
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
      void refreshDashboardData()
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
      void refreshDashboardData()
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
      void refreshDashboardData()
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

  const updateCustomerContact = async (profileId: string) => {
    const fullName = profileContactDraft.fullName.trim()
    const phone = profileContactDraft.phone.trim()
    if (fullName.length > 120 || phone.length > 40) {
      setToast("Customer name or phone exceeds the allowed length.")
      return
    }

    setSavingOrderId(profileId)
    try {
      const { error } = await getSupabaseClient().rpc(
        "update_customer_contact",
        {
          p_profile_id: profileId,
          p_full_name: fullName,
          p_phone: phone,
        },
      )
      if (error) throw error

      setProfiles((current) =>
        current.map((profile) =>
          profile.id === profileId
            ? { ...profile, full_name: fullName, phone }
            : profile,
        ),
      )
      setEditingProfileId(null)
      setToast("Customer contact details updated.")
      void refreshDashboardData()
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Unable to update customer contact details.",
      )
    } finally {
      setSavingOrderId(null)
    }
  }

  const removeCustomerAccount = async (profile: typeof profiles[number]) => {
    const isPending = Boolean(profile.account_removal_pending_at)
    const confirmation = isPending
      ? `Retry permanent removal for ${profile.full_name}? Sign-in is already blocked and related order details may already be redacted.`
      : `Permanently remove ${profile.full_name}'s customer account? Sign-in and the profile will be deleted. Order totals, items, payment, and fulfillment history will remain, while contact details and free-text notes are redacted. This cannot be undone.`
    if (!window.confirm(confirmation)) return

    setSavingOrderId(profile.id)
    setEditingProfileId(null)
    try {
      const { data, error } = await getSupabaseClient().functions.invoke(
        "remove-customer-account",
        { body: { profile_id: profile.id } },
      )
      if (error) {
        throw new Error(
          await getEdgeFunctionErrorMessage(
            error,
            "Unable to remove the customer account.",
          ),
        )
      }

      if (!data || typeof data !== "object") {
        throw new Error("The account-removal response was invalid.")
      }
      const result = data as {
        removed?: unknown
        pending?: unknown
        message?: unknown
        redacted_orders?: unknown
        redacted_returns?: unknown
      }

      if (result.pending === true) {
        setToast(
          typeof result.message === "string"
            ? result.message
            : "Removal is pending. Retry to finish deleting the profile.",
        )
        void loadProfiles()
        return
      }

      if (result.removed !== true) {
        throw new Error("The account could not be confirmed as removed.")
      }

      const redactedOrders =
        typeof result.redacted_orders === "number" ? result.redacted_orders : 0
      setToast(
        `Customer account removed. ${redactedOrders.toLocaleString()} order(s) retained with personal details redacted.`,
      )
      await loadProfiles()
    } catch (error) {
      setToast(
        error instanceof Error
          ? error.message
          : "Unable to remove the customer account.",
      )
      void loadProfiles()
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
      void refreshDashboardData()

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
      await Promise.all([hydrateProductCatalog(), loadOperationalReporting()])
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
      await Promise.all([hydrateProductCatalog(), loadOperationalReporting()])
      void loadActivityHistory()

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
            {accountRole === "manager"
              ? "Manager · administrator access"
              : accountRole === "admin"
                ? "Administrator session"
                : "Account session"}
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
            <label className="sr-only" htmlFor="admin-reporting-scope">
              Reporting scope
            </label>
            <select
              id="admin-reporting-scope"
              value={reportingScope}
              onChange={(event) =>
                setReportingScope(event.target.value as ReportingScope)
              }
              className="w-24 border border-black/20 bg-transparent px-2 py-2.5 font-mono text-[0.6rem] uppercase sm:w-36 sm:px-3 sm:text-[0.65rem]"
            >
              <option value="combined">Combined</option>
              <option value="real">Real</option>
              <option value="synthetic">Synthetic</option>
            </select>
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
              onClick={() => void refreshDashboardData()}
              disabled={
                refreshing ||
                operationalLoading ||
                overviewLoading ||
                salesLoading ||
                activityLoading ||
                profilesLoading
              }
              className="border border-black/20 px-4 py-2.5 font-mono text-xs uppercase tracking-wider hover:bg-black hover:text-white disabled:opacity-50"
            >
              {refreshing ||
              operationalLoading ||
              overviewLoading ||
              salesLoading ||
              activityLoading ||
              profilesLoading
                ? "Refreshing…"
                : "Refresh all data"}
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
              Order totals and paid revenue use the selected order-date range.
              Saleable and virtual inventory are shown separately using the
              current database state. Virtual supplier units are excluded from
              customer checkout.
            </p>
            <form
              className="mt-5 flex flex-wrap items-end gap-3"
              onSubmit={applyOverviewRange}
            >
              <label className="space-y-2">
                <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                  From
                </span>
                <input
                  type="date"
                  max={overviewEndInput || undefined}
                  value={overviewStartInput}
                  onChange={(event) =>
                    setOverviewStartInput(event.target.value)
                  }
                  className="border border-black/20 bg-transparent px-3 py-2.5 font-mono text-xs"
                />
              </label>
              <label className="space-y-2">
                <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                  To
                </span>
                <input
                  type="date"
                  min={overviewStartInput || undefined}
                  value={overviewEndInput}
                  onChange={(event) => setOverviewEndInput(event.target.value)}
                  className="border border-black/20 bg-transparent px-3 py-2.5 font-mono text-xs"
                />
              </label>
              <button
                type="submit"
                disabled={overviewLoading}
                className="border border-black/20 px-4 py-2.5 font-mono text-xs uppercase hover:bg-black hover:text-white disabled:opacity-50"
              >
                Apply range
              </button>
              <button
                type="button"
                disabled={overviewLoading}
                onClick={showAllOverviewHistory}
                className="px-3 py-2.5 font-mono text-xs uppercase text-black/55 underline underline-offset-4 hover:text-black disabled:opacity-50"
              >
                All history
              </button>
            </form>
            {overviewRangeError && (
              <p role="alert" className="mt-3 font-mono text-xs text-red-800">
                {overviewRangeError}
              </p>
            )}
            {overviewError && (
              <p role="alert" className="mt-3 font-mono text-xs text-red-800">
                {overviewError}
              </p>
            )}
            <p className="mt-3 font-mono text-[0.65rem] text-black/50">
              {overviewRange.from || overviewRange.to
                ? `Order dates: ${overviewRange.from || "any time"} through ${overviewRange.to || "today"}`
                : "Showing all recorded order history."}
            </p>
            {overviewRange.to === REPORTING_END && (
              <p className="mt-2 font-mono text-[0.65rem] text-amber-800">
                December 2026 is partial through December 12.
              </p>
            )}
            <div className="mt-7 grid border-l border-t border-black/15 sm:grid-cols-2 xl:grid-cols-6">
              {overviewDisplayMetrics.map((metric) => (
                <article
                  key={metric.label}
                  className="border-b border-r border-black/15 bg-white/45 p-5 sm:p-6"
                >
                  <p className="font-mono text-[0.65rem] uppercase tracking-wider text-black/50">
                    {metric.label}
                  </p>
                  <p
                    className="mt-5 font-display text-3xl font-black"
                    aria-live="polite"
                  >
                    {overviewLoading
                      ? "Loading…"
                      : overviewError
                        ? "Unavailable"
                        : metric.value}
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
                            Payment required before confirmation or shipping.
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
                      Live catalog · Supabase
                    </p>
                    <h3 className="mt-1 font-display text-xl font-black uppercase">
                      {PRODUCTS.length} catalog products
                    </h3>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-black/55">
                      Products and series below are read from the live catalog.
                      Add or edit product details and images here; adjust stock
                      using the inventory controls.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(accountRole === "admin" || accountRole === "manager") && (
                      <button
                        type="button"
                        onClick={() => navigate("/admin/products/new")}
                        className="border border-black bg-black px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-white transition-colors hover:bg-black/80"
                      >
                        Add product
                      </button>
                    )}
                    <Link
                      to="/series"
                      className="border border-black/20 px-4 py-2.5 font-mono text-xs uppercase tracking-wider transition-colors hover:bg-black hover:text-white"
                    >
                      View collections
                    </Link>
                  </div>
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
                        {count}
                      </p>
                      <p className="font-mono text-[0.55rem] uppercase text-black/40">
                        products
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
                                  {(accountRole === "admin" ||
                                    accountRole === "manager") && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        navigate(
                                          `/admin/products/${product.id}/edit`,
                                        )
                                      }
                                      className="mt-2 border border-black/25 px-2.5 py-1 font-mono text-[0.6rem] uppercase hover:bg-black hover:text-white"
                                    >
                                      Edit details &amp; images
                                    </button>
                                  )}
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
            <SupplierProcurement
              reportingScope={reportingScope}
              canManageSimulation={
                accountRole === "admin" || accountRole === "manager"
              }
            />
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
                <div className="flex items-center gap-3">
                  <p className="font-mono text-[0.65rem] text-black/50">
                    {profilesCount.toLocaleString()} matching profiles
                  </p>
                  <button
                    type="button"
                    disabled={profilesLoading}
                    onClick={() => void loadProfiles()}
                    className="border border-black/20 px-3 py-2 font-mono text-[0.6rem] uppercase hover:bg-black hover:text-white disabled:opacity-50"
                  >
                    {profilesLoading ? "Loading…" : "Refresh"}
                  </button>
                </div>
              </div>
              <p className="mt-3 font-mono text-[0.65rem] leading-5 text-black/50">
                Managers and administrators can search accounts, edit customer
                contact details, and permanently remove customer accounts.
                Removal blocks sign-in, deletes the profile, and redacts order
                contact details and free-text notes while retaining order,
                payment, and fulfillment history. Incomplete removals remain
                blocked and can be retried. Manager and admin accounts cannot be
                removed here.
              </p>
              <form
                className="mt-5 flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  setProfilesPage(0)
                  setAppliedProfilesSearch(profilesSearch)
                }}
              >
                <label className="flex-1 space-y-2 sm:max-w-sm">
                  <span className="block font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                    Search account names
                  </span>
                  <input
                    type="search"
                    value={profilesSearch}
                    onChange={(event) => setProfilesSearch(event.target.value)}
                    maxLength={100}
                    placeholder="Enter a name"
                    className="w-full border border-black/20 bg-transparent px-3 py-2.5 font-mono text-xs outline-none focus:border-black"
                  />
                </label>
                <button
                  type="submit"
                  className="border border-black/20 px-4 py-2.5 font-mono text-xs uppercase hover:bg-black hover:text-white"
                >
                  Search
                </button>
                {appliedProfilesSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfilesSearch("")
                      setProfilesPage(0)
                      setAppliedProfilesSearch("")
                    }}
                    className="px-3 py-2.5 font-mono text-xs uppercase text-black/55 underline underline-offset-4 hover:text-black"
                  >
                    Clear search
                  </button>
                )}
              </form>
              {profilesError && (
                <p
                  role="alert"
                  className="mt-4 border-l-2 border-red-700 px-4 py-3 font-mono text-xs text-red-800"
                >
                  {profilesError}
                </p>
              )}
              {profilesLoading ? (
                <p className="mt-5 font-mono text-xs text-black/55">
                  Loading accounts…
                </p>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[60rem] text-left">
                    <thead>
                      <tr className="border-b border-black/10 font-mono text-[0.6rem] uppercase text-black/50">
                        <th className="px-3 py-3 font-normal">Name</th>
                        <th className="px-3 py-3 font-normal">Phone</th>
                        <th className="px-3 py-3 font-normal">Role</th>
                        <th className="px-3 py-3 font-normal">Created</th>
                        <th className="px-3 py-3 font-normal">
                          Account status
                        </th>
                        <th className="px-3 py-3 font-normal">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profiles.map((profile) => (
                        <tr
                          key={profile.id}
                          className="border-b border-black/10 text-sm last:border-0"
                        >
                          <td className="px-3 py-3">
                            {editingProfileId === profile.id ? (
                              <input
                                aria-label={`Customer name for ${profile.full_name}`}
                                value={profileContactDraft.fullName}
                                maxLength={120}
                                onChange={(event) =>
                                  setProfileContactDraft((current) => ({
                                    ...current,
                                    fullName: event.target.value,
                                  }))
                                }
                                className="w-full min-w-40 border border-black/20 bg-transparent px-2 py-1 font-mono text-xs"
                              />
                            ) : (
                              profile.full_name
                            )}
                          </td>
                          <td className="px-3 py-3 font-mono text-xs">
                            {editingProfileId === profile.id ? (
                              <input
                                aria-label={`Customer phone for ${profile.full_name}`}
                                value={profileContactDraft.phone}
                                maxLength={40}
                                onChange={(event) =>
                                  setProfileContactDraft((current) => ({
                                    ...current,
                                    phone: event.target.value,
                                  }))
                                }
                                className="w-full min-w-32 border border-black/20 bg-transparent px-2 py-1 font-mono text-xs"
                              />
                            ) : (
                              profile.phone || "—"
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {(accountRole === "admin" ||
                              accountRole === "manager") &&
                            profile.role !== "customer" ? (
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
                          <td className="px-3 py-3">
                            {profile.account_removal_pending_at ? (
                              <span className="font-mono text-[0.6rem] uppercase text-red-700">
                                Removal pending
                              </span>
                            ) : (
                              <span className="font-mono text-[0.6rem] uppercase text-black/55">
                                Active
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {(accountRole === "admin" ||
                              accountRole === "manager") &&
                              profile.role === "customer" &&
                              (editingProfileId === profile.id ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={savingOrderId === profile.id}
                                    onClick={() =>
                                      void updateCustomerContact(profile.id)
                                    }
                                    className="border border-black/20 px-2 py-1 font-mono text-[0.6rem] uppercase hover:bg-black hover:text-white disabled:opacity-50"
                                  >
                                    {savingOrderId === profile.id
                                      ? "Saving…"
                                      : "Save"}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingOrderId === profile.id}
                                    onClick={() => setEditingProfileId(null)}
                                    className="font-mono text-[0.6rem] uppercase text-black/55 underline underline-offset-2"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                  {!profile.account_removal_pending_at && (
                                    <button
                                      type="button"
                                      disabled={savingOrderId === profile.id}
                                      onClick={() => {
                                        setEditingProfileId(profile.id)
                                        setProfileContactDraft({
                                          fullName: profile.full_name,
                                          phone: profile.phone,
                                        })
                                      }}
                                      className="border border-black/20 px-2 py-1 font-mono text-[0.6rem] uppercase hover:bg-black hover:text-white disabled:opacity-50"
                                    >
                                      Edit contact
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={savingOrderId === profile.id}
                                    onClick={() =>
                                      void removeCustomerAccount(profile)
                                    }
                                    className="border border-red-700/50 px-2 py-1 font-mono text-[0.6rem] uppercase text-red-700 hover:bg-red-700 hover:text-white disabled:opacity-50"
                                  >
                                    {savingOrderId === profile.id
                                      ? "Removing…"
                                      : profile.account_removal_pending_at
                                        ? "Retry removal"
                                        : "Remove account"}
                                  </button>
                                </div>
                              ))}
                          </td>
                        </tr>
                      ))}
                      {profiles.length === 0 && !profilesError && (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-3 py-8 text-center font-mono text-xs text-black/55"
                          >
                            No matching profiles.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              <RecordPagination
                page={profilesPage}
                pageSize={PROFILE_PAGE_SIZE}
                totalCount={profilesCount}
                subject="profiles"
                disabled={profilesLoading}
                onPageChange={setProfilesPage}
              />
            </section>
          </div>

          <section
            id="sales"
            className={`${
              activeNav === "Sales" ? "" : "hidden"
            } scroll-mt-24 border border-black/15 bg-white/45 p-5 sm:p-6`}
          >
            <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
              Database-backed historical sales ·{" "}
              {reportingScope === "combined"
                ? "combined real + synthetic"
                : `${reportingScope} only`}{" "}
              · interactive time roll-up and trend
            </p>
            <h2 className="mt-1 font-display text-2xl font-black uppercase">
              Sales analytics
            </h2>
            <form
              className="mt-5 flex flex-wrap items-end gap-3"
              onSubmit={applySalesRange}
            >
              <label className="space-y-2">
                <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                  From
                </span>
                <input
                  type="date"
                  value={salesStartInput}
                  onChange={(event) => setSalesStartInput(event.target.value)}
                  className="border border-black/20 bg-transparent px-3 py-2.5 font-mono text-xs"
                />
              </label>
              <label className="space-y-2">
                <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                  To
                </span>
                <input
                  type="date"
                  value={salesEndInput}
                  onChange={(event) => setSalesEndInput(event.target.value)}
                  className="border border-black/20 bg-transparent px-3 py-2.5 font-mono text-xs"
                />
              </label>
              <button
                type="submit"
                disabled={salesLoading}
                className="border border-black/20 px-4 py-2.5 font-mono text-xs uppercase hover:bg-black hover:text-white disabled:opacity-50"
              >
                Apply range
              </button>
              <button
                type="button"
                disabled={salesLoading}
                onClick={showAllSalesHistory}
                className="px-3 py-2.5 font-mono text-xs uppercase text-black/55 underline underline-offset-4 hover:text-black disabled:opacity-50"
              >
                All history
              </button>
            </form>
            <div className="mt-4 flex flex-wrap items-end gap-3 border-y border-black/10 py-3">
              <label className="space-y-2">
                <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                  Roll up by
                </span>
                <select
                  value={salesTimeGrain}
                  onChange={(event) =>
                    setSalesTimeGrain(event.target.value as SalesTimeGrain)
                  }
                  className="border border-black/20 bg-transparent px-3 py-2.5 font-mono text-xs uppercase"
                >
                  <option value="day">Day</option>
                  <option value="month">Month</option>
                  <option value="quarter">Quarter</option>
                  <option value="year">Year</option>
                </select>
              </label>
              <label className="space-y-2">
                <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                  Chart measure
                </span>
                <select
                  value={salesMetric}
                  onChange={(event) =>
                    setSalesMetric(event.target.value as SalesMetric)
                  }
                  className="border border-black/20 bg-transparent px-3 py-2.5 font-mono text-xs uppercase"
                >
                  <option value="paid_revenue">Paid revenue</option>
                  <option value="paid_orders">Paid orders</option>
                  <option value="all_orders">Order records</option>
                </select>
              </label>
              <p className="font-mono text-[0.65rem] text-black/45">
                Slice: reporting scope · time: {salesTimeGrain} · measure:{" "}
                {salesMetricLabel.toLowerCase()}
              </p>
            </div>
            {salesRangeError && (
              <p role="alert" className="mt-3 font-mono text-xs text-red-800">
                {salesRangeError}
              </p>
            )}
            {salesError && (
              <p role="alert" className="mt-3 font-mono text-xs text-red-800">
                {salesError}
              </p>
            )}
            <p className="mt-4 font-mono text-xs text-black/55">
              Showing {recentDailySales[0]?.date ?? "no recorded date"} through{" "}
              {recentDailySales[recentDailySales.length - 1]?.date ??
                "no recorded date"}{" "}
              on this daily-record page. {salesCount.toLocaleString()} dates
              with order records match this range. Paid revenue is shown in PHP.
            </p>
            <p className="mt-2 font-mono text-[0.65rem] leading-5 text-black/50">
              Checkout orders count as order records while payment is pending.
              They are not paid revenue until payment is verified; cancelled
              records remain visible in order volume.
            </p>
            {salesRange.to === REPORTING_END && (
              <p className="mt-2 font-mono text-[0.65rem] text-amber-800">
                December 2026 is partial through December 12.
              </p>
            )}
            {salesLoading ? (
              <p className="mt-5 border border-black/10 px-4 py-6 font-mono text-xs text-black/55">
                Loading sales history…
              </p>
            ) : salesError ? (
              <p className="mt-5 border border-black/10 px-4 py-6 font-mono text-xs text-red-800">
                Historical sales analytics are unavailable because the data
                request failed.
              </p>
            ) : salesPeriods.length > 0 ? (
              <>
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <article className="border border-black/10 p-4">
                    <p className="font-mono text-[0.6rem] uppercase text-black/50">
                      Paid revenue
                    </p>
                    <p className="mt-2 font-display text-xl font-black">
                      {formatCurrency(salesInsights.totalPaidRevenue, "PHP")}
                    </p>
                  </article>
                  <article className="border border-black/10 p-4">
                    <p className="font-mono text-[0.6rem] uppercase text-black/50">
                      Paid orders
                    </p>
                    <p className="mt-2 font-display text-xl font-black">
                      {salesInsights.totalPaidOrders.toLocaleString()}
                    </p>
                  </article>
                  <article className="border border-black/10 p-4">
                    <p className="font-mono text-[0.6rem] uppercase text-black/50">
                      Average paid order
                    </p>
                    <p className="mt-2 font-display text-xl font-black">
                      {formatCurrency(salesInsights.averageOrderValue, "PHP")}
                    </p>
                  </article>
                  <article className="border border-black/10 p-4">
                    <p className="font-mono text-[0.6rem] uppercase text-black/50">
                      Strongest {salesTimeGrain}
                    </p>
                    <p className="mt-2 font-display text-xl font-black">
                      {salesInsights.strongestPeriod
                        ? salesInsights.strongestPeriod.label
                        : "—"}
                    </p>
                    <p className="mt-1 font-mono text-[0.65rem] text-black/55">
                      {salesInsights.strongestPeriod
                        ? `${formatCurrency(salesInsights.strongestPeriod.paidRevenue, "PHP")} · ${(salesInsights.strongestPeriodRevenueShare * 100).toFixed(1)}% of period revenue`
                        : "No paid revenue recorded"}
                    </p>
                  </article>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <article className="border border-black/10 p-4">
                    <p className="font-mono text-[0.6rem] uppercase text-black/50">
                      Paid-order share
                    </p>
                    <p className="mt-2 font-display text-xl font-black">
                      {(salesInsights.paidOrderShare * 100).toFixed(1)}%
                    </p>
                    <p className="mt-1 font-mono text-[0.65rem] text-black/55">
                      {salesInsights.totalPaidOrders.toLocaleString()} paid of{" "}
                      {salesInsights.totalOrders.toLocaleString()} recorded
                      orders; not a checkout conversion rate.
                    </p>
                  </article>
                  <article className="border border-black/10 p-4">
                    <p className="font-mono text-[0.6rem] uppercase text-black/50">
                      Latest {salesTimeGrain} vs previous
                    </p>
                    <p className="mt-2 font-display text-xl font-black">
                      {salesInsights.revenueChange === null
                        ? "Not available"
                        : `${
                            salesInsights.revenueChange >= 0 ? "+" : "−"
                          }${formatCurrency(Math.abs(salesInsights.revenueChange), "PHP")}`}
                    </p>
                    <p className="mt-1 font-mono text-[0.65rem] text-black/55">
                      {salesInsights.latestPeriod &&
                      salesInsights.previousPeriod
                        ? `${salesInsights.latestPeriod.label} vs ${salesInsights.previousPeriod.label}${
                            salesInsights.revenueChangePercent === null
                              ? " · percentage change unavailable from a zero baseline"
                              : ` · ${(salesInsights.revenueChangePercent * 100).toFixed(1)}%`
                          }`
                        : "Choose at least two periods for comparison."}
                    </p>
                  </article>
                </div>
                <section
                  className="mt-5 border border-black/10 p-4"
                  aria-label="Historical sales interpretation"
                >
                  <h3 className="font-display text-sm font-bold uppercase">
                    Historical interpretation
                  </h3>
                  {salesInsights.totalPaidOrders > 0 ? (
                    <p className="mt-2 font-mono text-xs leading-6 text-black/65">
                      {salesInsights.totalPaidOrders.toLocaleString()} paid
                      orders generated{" "}
                      {formatCurrency(salesInsights.totalPaidRevenue, "PHP")} in
                      the selected period, averaging{" "}
                      {formatCurrency(salesInsights.averageOrderValue, "PHP")}{" "}
                      per paid order. Paid orders represent{" "}
                      {(salesInsights.paidOrderShare * 100).toFixed(1)}% of
                      recorded orders (not a checkout conversion rate).{" "}
                      {salesInsights.strongestPeriod
                        ? `${salesInsights.strongestPeriod.label} was the strongest ${salesTimeGrain} at ${formatCurrency(salesInsights.strongestPeriod.paidRevenue, "PHP")} (${(salesInsights.strongestPeriodRevenueShare * 100).toFixed(1)}% of period revenue).`
                        : ""}
                      {salesInsights.revenueChange !== null &&
                      salesInsights.latestPeriod &&
                      salesInsights.previousPeriod
                        ? ` Latest period revenue ${
                            salesInsights.revenueChange >= 0
                              ? "increased"
                              : "decreased"
                          } by ${formatCurrency(Math.abs(salesInsights.revenueChange), "PHP")} versus ${salesInsights.previousPeriod.label}.`
                        : ""}
                    </p>
                  ) : (
                    <p className="mt-2 font-mono text-xs leading-6 text-black/65">
                      No paid orders or paid revenue were recorded in the
                      selected period. This summarizes stored paid-sales data;
                      it does not infer demand from unpaid or cancelled orders.
                    </p>
                  )}
                  <p className="mt-2 font-mono text-[0.65rem] leading-5 text-black/45">
                    Based on the selected date range. This uses{" "}
                    {reportingScope === "combined"
                      ? "real and synthetic records"
                      : reportingScope === "synthetic"
                        ? "synthetic records only"
                        : "real records only"}
                    ; it is descriptive, not a forecast.
                  </p>
                </section>
                <SalesTrendChart
                  periods={salesPeriods}
                  metric={salesMetric}
                  metricLabel={salesMetricLabel}
                />
                <div className="mt-5 overflow-x-auto border border-black/10 p-3">
                  <div
                    className="grid h-44 items-end gap-1 border-b border-black/20"
                    style={{
                      gridTemplateColumns: `repeat(${salesPeriods.length}, minmax(0, 1fr))`,
                      minWidth: `${Math.max(salesPeriods.length, 1) * 18}px`,
                    }}
                    role="img"
                    aria-label={`${salesTimeGrain} ${salesMetricLabel.toLowerCase()} from ${salesPeriods[0].label} through ${salesPeriods[salesPeriods.length - 1].label}`}
                  >
                    {salesPeriods.map((period, index) => {
                      const value = salesMetricValue(period, salesMetric)
                      const showLabel =
                        index === 0 ||
                        index === salesPeriods.length - 1 ||
                        (salesTimeGrain === "day" &&
                          period.key.slice(8, 10) === "01") ||
                        (salesTimeGrain === "month" &&
                          period.key.endsWith("-01")) ||
                        (salesTimeGrain === "quarter" &&
                          period.key.endsWith("Q1")) ||
                        salesTimeGrain === "year"

                      return (
                        <div
                          key={period.key}
                          className="group relative flex h-full flex-col items-center justify-end"
                          title={`${period.label}: ${
                            salesMetric === "paid_revenue"
                              ? formatCurrency(value, "PHP")
                              : value.toLocaleString()
                          } ${salesMetricLabel.toLowerCase()} · ${period.paidOrders} paid / ${period.orderCount} total orders`}
                        >
                          <div
                            className="w-full bg-black/30 transition-colors group-hover:bg-black"
                            style={{
                              height: `${
                                value
                                  ? Math.max(4, (value / maxSalesMetric) * 100)
                                  : 1
                              }%`,
                            }}
                          />
                          {showLabel && (
                            <span className="absolute -bottom-5 whitespace-nowrap font-mono text-[0.55rem] text-black/50">
                              {period.label}
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
                <p className="mt-7 font-mono text-[0.65rem] text-black/45">
                  Bars show {salesMetricLabel.toLowerCase()} grouped by{" "}
                  {salesTimeGrain}. Hover a bar for its values. Empty periods
                  are shown as zero; the daily table below lists only dates
                  returned by the database view.
                </p>
                <div className="mt-8 max-h-80 overflow-auto border border-black/10">
                  <p className="border-b border-black/10 px-3 py-2 font-mono text-[0.6rem] uppercase text-black/50">
                    Daily paid sales · {salesPage + 1} of{" "}
                    {Math.max(salesPageCount, 1)} pages
                  </p>
                  <table className="w-full text-left font-mono text-xs">
                    <thead className="sticky top-0 bg-[#f2f1ed]">
                      <tr className="border-b border-black/10 text-[0.6rem] uppercase text-black/50">
                        <th className="px-3 py-2 font-normal">Date</th>
                        <th className="px-3 py-2 font-normal">Paid orders</th>
                        <th className="px-3 py-2 font-normal">Paid revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentDailySales.map((day) => (
                        <tr
                          key={day.date}
                          className="border-b border-black/10 last:border-0"
                        >
                          <td className="px-3 py-2">{day.date}</td>
                          <td className="px-3 py-2">
                            {day.paidOrders.toLocaleString()}
                          </td>
                          <td className="px-3 py-2">
                            {formatCurrency(day.paidRevenue, "PHP")}
                          </td>
                        </tr>
                      ))}
                      {recentDailySales.length === 0 && (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-3 py-6 text-center text-black/50"
                          >
                            No daily sales records match this range.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="mt-5 border border-black/10 px-4 py-6 font-mono text-xs text-black/55">
                No daily sales records match this date range and reporting
                scope.
              </p>
            )}
            <RecordPagination
              page={salesPage}
              pageSize={SALES_PAGE_SIZE}
              totalCount={salesCount}
              subject="daily sales records"
              disabled={salesLoading}
              onPageChange={setSalesPage}
            />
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
                  Paid revenue
                </p>
                <p className="mt-3 font-display text-2xl font-black">
                  {formatCurrency(operationalSummary.paid_revenue, "PHP")}
                </p>
                <p className="mt-2 font-mono text-[0.65rem] leading-5 text-black/50">
                  {operationalSummary.paid_orders.toLocaleString()} paid orders
                  · verified payments only
                </p>
              </article>
              <article className="border-b border-r border-black/15 p-4">
                <p className="font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                  Awaiting payment · not revenue
                </p>
                <p className="mt-3 font-display text-2xl font-black">
                  {formatCurrency(awaitingPaymentSummary.total, "PHP")}
                </p>
                <p className="mt-2 font-mono text-[0.65rem] leading-5 text-black/50">
                  {awaitingPaymentSummary.count.toLocaleString()} non-cancelled
                  order(s) awaiting confirmation
                </p>
              </article>
              <article className="border-b border-r border-black/15 p-4">
                <p className="font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                  Total order records
                </p>
                <p className="mt-3 font-display text-2xl font-black">
                  {operationalSummary.total_orders.toLocaleString()}
                </p>
                <p className="mt-2 font-mono text-[0.65rem] leading-5 text-black/50">
                  Includes unpaid and cancelled records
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
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
                    Full available history · 25 records per page
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-black uppercase">
                    Activity &amp; Audit
                  </h2>
                  <p className="mt-2 max-w-3xl text-sm leading-6 text-black/55">
                    Payment, fulfillment, inventory, lifecycle, and
                    administrative records are paginated directly from the
                    production database. Results follow your account’s database
                    permissions.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={activityLoading}
                  onClick={() => void loadActivityHistory()}
                  className="self-start border border-black/20 px-4 py-2 font-mono text-xs uppercase tracking-wider hover:bg-black hover:text-white disabled:opacity-50"
                >
                  {activityLoading ? "Loading…" : "Refresh history"}
                </button>
              </div>
            </div>

            {activityError && (
              <p
                role="alert"
                className="border-l-2 border-red-700 px-4 py-3 font-mono text-xs text-red-800"
              >
                {activityError}
              </p>
            )}

            <div className="grid gap-6 xl:grid-cols-2">
              <ActivityTable
                title="Payments"
                rows={activityRows.payments}
                columns={[
                  "Order ID",
                  "Provider",
                  "Status",
                  "Amount",
                  "Created",
                ]}
                page={activityPages.payments}
                totalCount={activityCounts.payments}
                loading={activityLoading}
                onPageChange={(page) => changeActivityPage("payments", page)}
                render={(row) => [
                  row.order_id,
                  row.provider,
                  row.status,
                  formatCurrency(Number(row.amount), row.currency),
                  formatDate(row.created_at),
                ]}
              />
              <ActivityTable
                title="Payment events"
                rows={activityRows.paymentEvents}
                columns={["Payment ID", "Event", "Provider event", "Processed"]}
                page={activityPages.paymentEvents}
                totalCount={activityCounts.paymentEvents}
                loading={activityLoading}
                onPageChange={(page) =>
                  changeActivityPage("paymentEvents", page)
                }
                render={(row) => [
                  row.payment_id,
                  row.event_type,
                  row.provider_event_id,
                  formatDate(row.processed_at),
                ]}
              />
              <ActivityTable
                title="Shipments"
                rows={activityRows.shipments}
                columns={[
                  "Order ID",
                  "Carrier",
                  "Tracking",
                  "Status",
                  "Shipped",
                ]}
                page={activityPages.shipments}
                totalCount={activityCounts.shipments}
                loading={activityLoading}
                onPageChange={(page) => changeActivityPage("shipments", page)}
                render={(row) => [
                  row.order_id,
                  row.carrier ?? "—",
                  row.tracking_number ?? "—",
                  row.status,
                  row.shipped_at ? formatDate(row.shipped_at) : "—",
                ]}
              />
              <ActivityTable
                title="Returns"
                rows={activityRows.returns}
                columns={["Order ID", "Reason", "Status", "Restock", "Created"]}
                page={activityPages.returns}
                totalCount={activityCounts.returns}
                loading={activityLoading}
                onPageChange={(page) => changeActivityPage("returns", page)}
                render={(row) => [
                  row.order_id,
                  row.reason,
                  row.status,
                  row.restock ? "Yes" : "No",
                  formatDate(row.created_at),
                ]}
              />
              <ActivityTable
                title="Inventory movements"
                rows={activityRows.inventoryMovements}
                columns={[
                  "Variant ID",
                  "Movement",
                  "Quantity",
                  "Reference",
                  "Reason",
                  "Created",
                ]}
                page={activityPages.inventoryMovements}
                totalCount={activityCounts.inventoryMovements}
                loading={activityLoading}
                onPageChange={(page) =>
                  changeActivityPage("inventoryMovements", page)
                }
                render={(row) => [
                  row.product_variant_id,
                  row.movement_type,
                  row.quantity_change.toLocaleString(),
                  `${row.reference_type}${
                    row.reference_id ? ` / ${row.reference_id}` : ""
                  }`,
                  row.reason ?? "—",
                  formatDate(row.created_at),
                ]}
              />
              <ActivityTable
                title="Order lifecycle"
                rows={activityRows.statusHistory}
                columns={[
                  "Order ID",
                  "From",
                  "To",
                  "Payment",
                  "Reason",
                  "Created",
                ]}
                page={activityPages.statusHistory}
                totalCount={activityCounts.statusHistory}
                loading={activityLoading}
                onPageChange={(page) =>
                  changeActivityPage("statusHistory", page)
                }
                render={(row) => [
                  row.order_id,
                  row.from_status ?? "—",
                  row.to_status,
                  `${row.from_payment_status ?? "—"} → ${
                    row.to_payment_status ?? "—"
                  }`,
                  row.reason ?? "—",
                  formatDate(row.created_at),
                ]}
              />
              <ActivityTable
                title="Administrative audit"
                rows={activityRows.auditLog}
                columns={["Actor ID", "Action", "Entity", "Details", "Created"]}
                page={activityPages.auditLog}
                totalCount={activityCounts.auditLog}
                loading={activityLoading}
                onPageChange={(page) => changeActivityPage("auditLog", page)}
                render={(row) => [
                  row.actor_id ?? "System",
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

import { useCallback, useEffect, useMemo, useState } from "react"

import type { FormEvent } from "react"

import { PRODUCTS } from "../data/products"

import { getSupabaseClient } from "../lib/supabase"

import { summarizeSupplierPerformance } from "./supplierAnalytics"

type SupplierStatus = "pending_verification" | "active" | "inactive"

type SourceStatus = "pending_verification" | "approved" | "inactive"

type SourcingMethod = "wholesale" | "custom_manufacturing" | "print_on_demand"

type PurchaseOrderStatus = "draft" | "ordered" | "partially_received" | "received" | "cancelled"

type ReportingScope = "combined" | "real" | "synthetic"

const HISTORY_PAGE_SIZE = 25

const QUERY_PAGE_SIZE = 500

interface SimulationBatch {
  id: string

  name: string

  status: "running"
}

interface SupplierPerformance {
  supplierId: string

  orderCount: number

  orderedUnits: number

  receivedUnits: number

  completedOrders: number

  onTimeOrders: number

  datedDeliveryCount: number
}

interface PerformanceOrder {
  id: string

  supplier_id: string

  expected_on: string | null

  status: PurchaseOrderStatus
}

interface PerformanceLine {
  purchase_order_id: string

  quantity_ordered: number

  quantity_received: number
}

interface PerformanceReceipt {
  purchase_order_id: string

  received_at: string
}

interface Supplier {
  id: string

  supplier_code: string

  legal_name: string

  country: string

  contact_name: string | null

  contact_email: string | null

  contact_phone: string | null

  lead_time_days: number

  verification_status: SupplierStatus

  is_synthetic: boolean

  simulation_batch_id: string | null
}

interface SupplierSource {
  id: string

  supplier_id: string

  product_id: number

  supplier_sku: string | null

  authorization_reference: string | null

  sourcing_method: SourcingMethod

  quoted_unit_cost_php: number | null

  minimum_order_quantity: number | null

  lead_time_days: number | null

  source_status: SourceStatus

  is_synthetic: boolean

  simulation_batch_id: string | null
}

interface PurchaseOrder {
  id: string

  purchase_order_number: string

  supplier_id: string

  status: PurchaseOrderStatus

  ordered_at: string

  expected_on: string | null

  is_synthetic: boolean

  simulation_batch_id: string | null
}

interface PurchaseOrderLine {
  id: string

  purchase_order_id: string

  source_id: string

  product_variant_id: string

  quantity_ordered: number

  quantity_received: number

  unit_cost_php: number
}

interface ProductVariant {
  id: string

  product_id: number

  size: string

  stock: number

  reserved_stock: number

  virtual_stock: number

  virtual_reserved_stock: number
}

interface VirtualInventoryBalance {
  product_variant_id: string

  virtual_stock: number

  virtual_reserved_stock: number
}

interface SupplierReceipt {
  id: string

  receipt_number: string

  purchase_order_id: string

  delivery_reference: string | null

  received_at: string

  is_synthetic: boolean

  simulation_batch_id: string | null
}

interface PurchaseOrderReference {
  id: string

  purchase_order_number: string
}

interface SupplierReceiptLine {
  receipt_id: string

  purchase_order_line_id: string

  quantity_received: number
}

interface SourcingMethodOption {
  value: SourcingMethod

  label: string
}

const SOURCING_METHODS: SourcingMethodOption[] = [
  { value: "wholesale", label: "Wholesale / finished goods" },

  { value: "custom_manufacturing", label: "Custom manufacturing" },

  { value: "print_on_demand", label: "Print-on-demand" },
]

const SUPPLIER_STATUSES = new Set<SupplierStatus>([
  "pending_verification",

  "active",

  "inactive",
])

const SOURCE_STATUSES = new Set<SourceStatus>([
  "pending_verification",

  "approved",

  "inactive",
])

const ORDER_STATUSES = new Set<PurchaseOrderStatus>([
  "draft",

  "ordered",

  "partially_received",

  "received",

  "cancelled",
])

const SOURCING_METHOD_VALUES = new Set<SourcingMethod>(
  SOURCING_METHODS.map(({ value }) => value),
)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string"
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value))
}

function isSupplier(value: unknown): value is Supplier {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.supplier_code === "string" &&
    typeof value.legal_name === "string" &&
    typeof value.country === "string" &&
    isNullableString(value.contact_name) &&
    isNullableString(value.contact_email) &&
    isNullableString(value.contact_phone) &&
    typeof value.lead_time_days === "number" &&
    Number.isInteger(value.lead_time_days) &&
    typeof value.verification_status === "string" &&
    SUPPLIER_STATUSES.has(value.verification_status as SupplierStatus) &&
    typeof value.is_synthetic === "boolean" &&
    isNullableString(value.simulation_batch_id)
  )
}

function isSimulationBatch(value: unknown): value is SimulationBatch {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    value.status === "running"
  )
}

function isPerformanceOrder(value: unknown): value is PerformanceOrder {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.supplier_id === "string" &&
    isNullableString(value.expected_on) &&
    typeof value.status === "string" &&
    ORDER_STATUSES.has(value.status as PurchaseOrderStatus)
  )
}

function isPerformanceLine(value: unknown): value is PerformanceLine {
  return (
    isRecord(value) &&
    typeof value.purchase_order_id === "string" &&
    typeof value.quantity_ordered === "number" &&
    Number.isInteger(value.quantity_ordered) &&
    typeof value.quantity_received === "number" &&
    Number.isInteger(value.quantity_received)
  )
}

function isPerformanceReceipt(value: unknown): value is PerformanceReceipt {
  return (
    isRecord(value) &&
    typeof value.purchase_order_id === "string" &&
    typeof value.received_at === "string"
  )
}

function isSupplierSource(value: unknown): value is SupplierSource {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.supplier_id === "string" &&
    typeof value.product_id === "number" &&
    Number.isInteger(value.product_id) &&
    isNullableString(value.supplier_sku) &&
    isNullableString(value.authorization_reference) &&
    typeof value.sourcing_method === "string" &&
    SOURCING_METHOD_VALUES.has(value.sourcing_method as SourcingMethod) &&
    isNullableNumber(value.quoted_unit_cost_php) &&
    isNullableNumber(value.minimum_order_quantity) &&
    isNullableNumber(value.lead_time_days) &&
    typeof value.source_status === "string" &&
    SOURCE_STATUSES.has(value.source_status as SourceStatus) &&
    typeof value.is_synthetic === "boolean" &&
    isNullableString(value.simulation_batch_id)
  )
}

function isPurchaseOrder(value: unknown): value is PurchaseOrder {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.purchase_order_number === "string" &&
    typeof value.supplier_id === "string" &&
    typeof value.status === "string" &&
    ORDER_STATUSES.has(value.status as PurchaseOrderStatus) &&
    typeof value.ordered_at === "string" &&
    isNullableString(value.expected_on) &&
    typeof value.is_synthetic === "boolean" &&
    isNullableString(value.simulation_batch_id)
  )
}

function isPurchaseOrderLine(value: unknown): value is PurchaseOrderLine {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.purchase_order_id === "string" &&
    typeof value.source_id === "string" &&
    typeof value.product_variant_id === "string" &&
    typeof value.quantity_ordered === "number" &&
    Number.isInteger(value.quantity_ordered) &&
    typeof value.quantity_received === "number" &&
    Number.isInteger(value.quantity_received) &&
    typeof value.unit_cost_php === "number" &&
    Number.isFinite(value.unit_cost_php)
  )
}

function isVirtualInventoryBalance(
  value: unknown,
): value is VirtualInventoryBalance {
  return (
    isRecord(value) &&
    typeof value.product_variant_id === "string" &&
    typeof value.virtual_stock === "number" &&
    Number.isInteger(value.virtual_stock) &&
    typeof value.virtual_reserved_stock === "number" &&
    Number.isInteger(value.virtual_reserved_stock)
  )
}

function isSupplierReceipt(value: unknown): value is SupplierReceipt {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.receipt_number === "string" &&
    typeof value.purchase_order_id === "string" &&
    isNullableString(value.delivery_reference) &&
    typeof value.received_at === "string" &&
    typeof value.is_synthetic === "boolean" &&
    isNullableString(value.simulation_batch_id)
  )
}

function isPurchaseOrderReference(
  value: unknown,
): value is PurchaseOrderReference {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.purchase_order_number === "string"
  )
}

function isSupplierReceiptLine(value: unknown): value is SupplierReceiptLine {
  return (
    isRecord(value) &&
    typeof value.receipt_id === "string" &&
    typeof value.purchase_order_line_id === "string" &&
    typeof value.quantity_received === "number" &&
    Number.isInteger(value.quantity_received)
  )
}

function readRows<T>(
  value: unknown,

  isRow: (item: unknown) => item is T,

  label: string,
): T[] {
  if (!Array.isArray(value) || !value.every(isRow)) {
    throw new Error(`Supabase returned invalid ${label} data.`)
  }

  return value
}

async function readAllPages<T>(
  readPage: (
    start: number,

    end: number,
  ) => Promise<{
    data: T[] | null

    count: number | null

    error: { message: string } | null
  }>,
): Promise<T[]> {
  const rows: T[] = []

  for (let offset = 0; ; offset += QUERY_PAGE_SIZE) {
    const page = await readPage(offset, offset + QUERY_PAGE_SIZE - 1)

    if (page.error) throw page.error

    if (page.count === null)
      throw new Error("Unable to count procurement records.")

    const pageRows = page.data ?? []

    rows.push(...pageRows)

    if (offset + pageRows.length >= page.count) return rows

    if (pageRows.length === 0) {
      throw new Error("Procurement pagination stopped before all rows loaded.")
    }
  }
}

function showError(error: unknown): string {
  return error instanceof Error ? error.message : "Supplier operation failed."
}

async function invokeSimulationAdmin(body: Record<string, unknown>) {
  const { data, error } = await getSupabaseClient().functions.invoke(
    "simulation-admin",

    { body },
  )

  if (error) {
    const context = isRecord(error) && "context" in error ? error.context : null

    if (context instanceof Response) {
      try {
        const detail: unknown = await context.json()

        if (isRecord(detail) && typeof detail.error === "string") {
          throw new Error(detail.error)
        }
      } catch (parseError) {
        if (
          parseError instanceof Error &&
          parseError.message !== "Unexpected end of JSON input"
        ) {
          throw parseError
        }
      }
    }

    throw error
  }

  if (!isRecord(data)) {
    throw new Error("The simulation operation returned an invalid response.")
  }

  return data
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",

    currency: "PHP",
  }).format(value)
}

function labelSourcingMethod(method: SourcingMethod) {
  return SOURCING_METHODS.find(({ value }) => value === method)?.label ?? method
}

function HistoryPagination({
  page,

  pageSize,

  totalCount,

  label,

  loading,

  onPageChange,
}: {
  page: number

  pageSize: number

  totalCount: number

  label: string

  loading: boolean

  onPageChange: (page: number) => void
}) {
  const pageCount = Math.ceil(totalCount / pageSize)

  const firstRecord = totalCount === 0 ? 0 : page * pageSize + 1

  const lastRecord = Math.min((page + 1) * pageSize, totalCount)

  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-black/10 pt-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-mono text-[0.65rem] text-black/55" aria-live="polite">
        Showing {firstRecord}–{lastRecord} of {totalCount.toLocaleString()}{" "}
        {label}
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={loading || page === 0}
          onClick={() => onPageChange(page - 1)}
          className="border border-black/15 px-3 py-2 font-mono text-[0.65rem] uppercase disabled:opacity-40"
        >
          Previous
        </button>
        <span className="min-w-20 text-center font-mono text-[0.65rem] text-black/55">
          Page {pageCount === 0 ? 0 : page + 1} of {pageCount}
        </span>
        <button
          type="button"
          disabled={loading || page + 1 >= pageCount}
          onClick={() => onPageChange(page + 1)}
          className="border border-black/15 px-3 py-2 font-mono text-[0.65rem] uppercase disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  )
}

export default function SupplierProcurement({
  reportingScope = "combined",

  canManageSimulation = false,
}: {
  reportingScope?: ReportingScope

  canManageSimulation?: boolean
}) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])

  const [sources, setSources] = useState<SupplierSource[]>([])

  const [simulationBatches, setSimulationBatches] = useState<SimulationBatch[]>(
    [],
  )

  const [activeSimulationBatchId, setActiveSimulationBatchId] = useState("")

  const [supplierPerformance, setSupplierPerformance] =
    useState<SupplierPerformance[]>([])

  const [orders, setOrders] = useState<PurchaseOrder[]>([])

  const [ordersPage, setOrdersPage] = useState(0)

  const [ordersCount, setOrdersCount] = useState(0)

  const [orderLines, setOrderLines] = useState<PurchaseOrderLine[]>([])

  const [variants, setVariants] = useState<ProductVariant[]>([])

  const [receipts, setReceipts] = useState<SupplierReceipt[]>([])

  const [receiptsPage, setReceiptsPage] = useState(0)

  const [receiptsCount, setReceiptsCount] = useState(0)

  const [receiptOrderNumbers, setReceiptOrderNumbers] =
    useState<Record<string, string>>({})

  const [receiptLines, setReceiptLines] = useState<SupplierReceiptLine[]>([])

  const [loading, setLoading] = useState(true)

  const [busy, setBusy] = useState(false)

  const [error, setError] = useState("")

  const [notice, setNotice] = useState("")

  const [supplierForm, setSupplierForm] = useState({
    supplierCode: "",

    legalName: "",

    country: "",

    contactName: "",

    contactEmail: "",

    contactPhone: "",

    leadTimeDays: "14",
  })

  const [sourceForm, setSourceForm] = useState({
    supplierId: "",

    productId: "",

    sourcingMethod: "wholesale" as SourcingMethod,

    supplierSku: "",

    authorizationReference: "",

    unitCost: "",

    minimumOrderQuantity: "",

    leadTimeDays: "",
  })

  const [orderForm, setOrderForm] = useState({
    sourceId: "",

    variantId: "",

    quantity: "1",

    unitCost: "",

    expectedOn: "",
  })

  const [receiptForm, setReceiptForm] = useState<Record<string, {
    quantity: string

    reference: string

    idempotencyKey: string
  }>>({})

  const load = useCallback(async () => {
    setLoading(true)

    setError("")

    try {
      const client = getSupabaseClient()

      const [
        supplierData,

        sourceData,

        orderResult,

        variantData,

        receiptResult,
      ] = await Promise.all([
        readAllPages(async (start, end) =>
          (() => {
            let query = client

              .from("supplier_registry")

              .select("*", { count: "exact" })

              .order("legal_name")

              .order("id")

              .range(start, end)

            if (reportingScope === "real")
              query = query.eq("is_synthetic", false)

            if (reportingScope === "synthetic")
              query = query.eq("is_synthetic", true)

            return query
          })(),
        ),

        readAllPages(async (start, end) =>
          (() => {
            let query = client

              .from("product_supplier_sources")

              .select("*", { count: "exact" })

              .order("created_at", { ascending: false })

              .order("id", { ascending: false })

              .range(start, end)

            if (reportingScope === "real")
              query = query.eq("is_synthetic", false)

            if (reportingScope === "synthetic")
              query = query.eq("is_synthetic", true)

            return query
          })(),
        ),

        (() => {
          let query = client

            .from("supplier_purchase_orders")

            .select("*", { count: "exact" })

            .order("ordered_at", { ascending: false })

            .order("id", { ascending: false })

            .range(
              ordersPage * HISTORY_PAGE_SIZE,

              (ordersPage + 1) * HISTORY_PAGE_SIZE - 1,
            )

          if (reportingScope === "real") query = query.eq("is_synthetic", false)

          if (reportingScope === "synthetic")
            query = query.eq("is_synthetic", true)

          return query
        })(),

        readAllPages(async (start, end) =>
          client

            .from("product_variants")

            .select("id, product_id, size, stock, reserved_stock", {
              count: "exact",
            })

            .order("product_id")

            .order("id")

            .range(start, end),
        ),

        (() => {
          let query = client

            .from("supplier_receipts")

            .select("*", { count: "exact" })

            .order("received_at", { ascending: false })

            .order("id", { ascending: false })

            .range(
              receiptsPage * HISTORY_PAGE_SIZE,

              (receiptsPage + 1) * HISTORY_PAGE_SIZE - 1,
            )

          if (reportingScope === "real") query = query.eq("is_synthetic", false)

          if (reportingScope === "synthetic")
            query = query.eq("is_synthetic", true)

          return query
        })(),
      ])

      if (orderResult.error) throw orderResult.error

      if (receiptResult.error) throw receiptResult.error

      if (canManageSimulation) {
        const { data, error: batchError } = await client

          .from("simulation_batches")

          .select("id, name, status")

          .eq("status", "running")

          .order("started_at", { ascending: false })

        if (batchError) throw batchError

        const batches = readRows(
          data,
          isSimulationBatch,
          "running simulation batches",
        )

        setSimulationBatches(batches)

        setActiveSimulationBatchId((current) =>
          batches.some((batch) => batch.id === current)
            ? current
            : (batches[0]?.id ?? ""),
        )
      } else {
        setSimulationBatches([])

        setActiveSimulationBatchId("")
      }

      const orderRows = readRows(
        orderResult.data,

        isPurchaseOrder,

        "purchase orders",
      )

      const receiptRows = readRows(
        receiptResult.data,

        isSupplierReceipt,

        "receipts",
      )

      const variantRows = readRows(
        variantData,
        (
          value,
        ): value is Omit<ProductVariant, "virtual_stock" | "virtual_reserved_stock"> =>
          isRecord(value) &&
          typeof value.id === "string" &&
          typeof value.product_id === "number" &&
          Number.isInteger(value.product_id) &&
          typeof value.size === "string" &&
          typeof value.stock === "number" &&
          Number.isInteger(value.stock) &&
          typeof value.reserved_stock === "number" &&
          Number.isInteger(value.reserved_stock),
        "product variants",
      )
      let virtualBalances: VirtualInventoryBalance[] = []
      if (canManageSimulation) {
        const { data, error: balanceError } = await client
          .from("virtual_inventory_balances")
          .select("product_variant_id, virtual_stock, virtual_reserved_stock")
        if (balanceError) throw balanceError
        virtualBalances = readRows(
          data,
          isVirtualInventoryBalance,
          "virtual inventory balances",
        )
      }
      const virtualBalancesByVariant = new Map(
        virtualBalances.map((balance) => [balance.product_variant_id, balance]),
      )

      const performanceOrders = await readAllPages(async (start, end) => {
        let query = client

          .from("supplier_purchase_orders")

          .select("id, supplier_id, expected_on, status", { count: "exact" })

          .order("ordered_at", { ascending: false })

          .range(start, end)

        if (reportingScope === "real") query = query.eq("is_synthetic", false)

        if (reportingScope === "synthetic")
          query = query.eq("is_synthetic", true)

        return query
      }).then((rows) =>
        readRows(rows, isPerformanceOrder, "supplier performance orders"),
      )

      const performanceLines = await readAllPages(async (start, end) => {
        let query = client

          .from("supplier_purchase_order_lines")

          .select(
            "purchase_order_id, quantity_ordered, quantity_received",

            { count: "exact" },
          )

          .order("purchase_order_id")

          .range(start, end)

        if (reportingScope === "real") query = query.eq("is_synthetic", false)

        if (reportingScope === "synthetic")
          query = query.eq("is_synthetic", true)

        return query
      }).then((rows) =>
        readRows(rows, isPerformanceLine, "supplier performance lines"),
      )

      const performanceReceipts = await readAllPages(async (start, end) => {
        let query = client

          .from("supplier_receipts")

          .select("purchase_order_id, received_at", { count: "exact" })

          .order("received_at")

          .range(start, end)

        if (reportingScope === "real") query = query.eq("is_synthetic", false)

        if (reportingScope === "synthetic")
          query = query.eq("is_synthetic", true)

        return query
      }).then((rows) =>
        readRows(rows, isPerformanceReceipt, "supplier delivery receipts"),
      )

      setSupplierPerformance(
        summarizeSupplierPerformance(
          performanceOrders.map((order) => ({
            id: order.id,

            supplierId: order.supplier_id,

            expectedOn: order.expected_on,

            status: order.status,
          })),

          performanceLines.map((line) => ({
            purchaseOrderId: line.purchase_order_id,

            quantityOrdered: line.quantity_ordered,

            quantityReceived: line.quantity_received,
          })),

          performanceReceipts.map((receipt) => ({
            purchaseOrderId: receipt.purchase_order_id,

            receivedAt: receipt.received_at,
          })),
        ),
      )

      if (orderResult.count === null || receiptResult.count === null) {
        throw new Error("Unable to count procurement history.")
      }

      setOrdersCount(orderResult.count)

      setReceiptsCount(receiptResult.count)

      const lastOrdersPage = Math.max(
        0,

        Math.ceil(orderResult.count / HISTORY_PAGE_SIZE) - 1,
      )

      const lastReceiptsPage = Math.max(
        0,

        Math.ceil(receiptResult.count / HISTORY_PAGE_SIZE) - 1,
      )

      if (ordersPage > lastOrdersPage || receiptsPage > lastReceiptsPage) {
        setOrders([])

        setOrderLines([])

        setReceipts([])

        setReceiptLines([])

        setOrdersPage(Math.min(ordersPage, lastOrdersPage))

        setReceiptsPage(Math.min(receiptsPage, lastReceiptsPage))

        return
      }

      const orderLineData = orderRows.length
        ? await readAllPages(async (start, end) =>
            client

              .from("supplier_purchase_order_lines")

              .select("*", { count: "exact" })

              .in(
                "purchase_order_id",

                orderRows.map((order) => order.id),
              )

              .order("created_at", { ascending: false })

              .order("id", { ascending: false })

              .range(start, end),
          )
        : []

      const receiptLineData = receiptRows.length
        ? await readAllPages(async (start, end) =>
            client

              .from("supplier_receipt_lines")

              .select("receipt_id, purchase_order_line_id, quantity_received", {
                count: "exact",
              })

              .in(
                "receipt_id",

                receiptRows.map((receipt) => receipt.id),
              )

              .order("receipt_id")

              .order("purchase_order_line_id")

              .range(start, end),
          )
        : []

      const knownOrderNumbers = new Map(
        orderRows.map((order) => [order.id, order.purchase_order_number]),
      )

      const missingOrderIds = [
        ...new Set(
          receiptRows

            .map((receipt) => receipt.purchase_order_id)

            .filter((id) => !knownOrderNumbers.has(id)),
        ),
      ]

      let linkedOrderNumbers = new Map(knownOrderNumbers)

      if (missingOrderIds.length) {
        const { data, error: linkedOrdersError } = await client

          .from("supplier_purchase_orders")

          .select("id, purchase_order_number")

          .in("id", missingOrderIds)

        if (linkedOrdersError) throw linkedOrdersError

        for (const order of readRows(
          data,

          isPurchaseOrderReference,

          "receipt purchase-order references",
        )) {
          linkedOrderNumbers.set(order.id, order.purchase_order_number)
        }
      }

      setSuppliers(readRows(supplierData, isSupplier, "suppliers"))

      setSources(readRows(sourceData, isSupplierSource, "supplier sources"))

      setOrders(orderRows)

      setOrderLines(
        readRows(orderLineData, isPurchaseOrderLine, "purchase-order lines"),
      )

      setVariants(
        variantRows.map((variant) => {
          const balance = virtualBalancesByVariant.get(variant.id)
          if (canManageSimulation && !balance) {
            throw new Error(
              `Virtual inventory is missing for variant ${variant.id}.`,
            )
          }
          return {
            ...variant,
            virtual_stock: balance?.virtual_stock ?? 0,
            virtual_reserved_stock: balance?.virtual_reserved_stock ?? 0,
          }
        }),
      )

      setReceipts(receiptRows)

      setReceiptOrderNumbers(Object.fromEntries(linkedOrderNumbers))

      setReceiptLines(
        readRows(
          receiptLineData,

          isSupplierReceiptLine,

          "receipt lines",
        ),
      )
    } finally {
      setLoading(false)
    }
  }, [canManageSimulation, ordersPage, receiptsPage, reportingScope])

  useEffect(() => {
    void load().catch((loadError: unknown) => setError(showError(loadError)))
  }, [load])

  const suppliersById = useMemo(
    () => new Map(suppliers.map((supplier) => [supplier.id, supplier])),

    [suppliers],
  )

  const sourcesById = useMemo(
    () => new Map(sources.map((source) => [source.id, source])),

    [sources],
  )

  const ordersById = useMemo(
    () => new Map(orders.map((order) => [order.id, order])),

    [orders],
  )

  const variantsById = useMemo(
    () => new Map(variants.map((variant) => [variant.id, variant])),

    [variants],
  )

  const sourcedProductCount = useMemo(() => {
    const activeSupplierIds = new Set(
      suppliers

        .filter(
          (supplier) =>
            !supplier.is_synthetic && supplier.verification_status === "active",
        )

        .map((supplier) => supplier.id),
    )

    return new Set(
      sources

        .filter(
          (source) =>
            source.source_status === "approved" &&
            !source.is_synthetic &&
            activeSupplierIds.has(source.supplier_id),
        )

        .map((source) => source.product_id),
    ).size
  }, [sources, suppliers])

  const selectedSource = sources.find(
    (source) => source.id === orderForm.sourceId,
  )

  const realSuppliers = suppliers.filter((supplier) => !supplier.is_synthetic)

  const syntheticSuppliers = suppliers.filter(
    (supplier) => supplier.is_synthetic,
  )

  const availableVariants = selectedSource
    ? variants.filter(
        (variant) => variant.product_id === selectedSource.product_id,
      )
    : []

  async function runAction(action: () => Promise<void>) {
    setBusy(true)

    setError("")

    setNotice("")

    try {
      await action()

      await load()
    } catch (actionError) {
      setError(showError(actionError))
    } finally {
      setBusy(false)
    }
  }

  async function createSimulationBatch() {
    await runAction(async () => {
      if (!canManageSimulation) {
        throw new Error(
          "Administrator access is required for virtual supplier operations.",
        )
      }

      const seed = crypto.randomUUID()

      const name = `LOXADA Virtual Supplier Batch ${new Date().toISOString()}`

      const result = await invokeSimulationAdmin({
        action: "create_batch",

        seed,

        batch_name: name,
      })

      if (typeof result.batch_id !== "string") {
        throw new Error("The virtual-supplier batch was not created.")
      }

      setActiveSimulationBatchId(result.batch_id)

      setNotice(
        "An isolated virtual-supplier batch is ready; supplier records have not been generated yet.",
      )
    })
  }

  async function seedSimulationSuppliers() {
    await runAction(async () => {
      if (!canManageSimulation) {
        throw new Error(
          "Administrator access is required for virtual supplier operations.",
        )
      }

      if (!activeSimulationBatchId) {
        throw new Error(
          "Create or select a running virtual-supplier batch first.",
        )
      }

      const result = await invokeSimulationAdmin({
        action: "suppliers",

        batch_id: activeSimulationBatchId,
      })

      if (result.supplier_count !== 6) {
        throw new Error(
          "The virtual supplier operation did not return six supplier profiles.",
        )
      }

      const productCount =
        typeof result.sourced_product_count === "number"
          ? result.sourced_product_count
          : 0

      setNotice(
        `Created or refreshed six virtual supplier profiles and sourcing for ${productCount} active products.`,
      )
    })
  }

  async function createSupplier(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    await runAction(async () => {
      const leadTimeDays = Number(supplierForm.leadTimeDays)

      if (!Number.isInteger(leadTimeDays) || leadTimeDays < 1) {
        throw new Error("Lead time must be a positive number of days.")
      }

      const { error: insertError } = await getSupabaseClient()

        .from("supplier_registry")

        .insert({
          supplier_code: supplierForm.supplierCode.trim().toUpperCase(),

          legal_name: supplierForm.legalName.trim(),

          country: supplierForm.country.trim(),

          contact_name: supplierForm.contactName.trim() || null,

          contact_email: supplierForm.contactEmail.trim() || null,

          contact_phone: supplierForm.contactPhone.trim() || null,

          lead_time_days: leadTimeDays,
        })

      if (insertError) throw insertError

      setSupplierForm({
        supplierCode: "",

        legalName: "",

        country: "",

        contactName: "",

        contactEmail: "",

        contactPhone: "",

        leadTimeDays: "14",
      })

      setNotice("Supplier saved for verification.")
    })
  }

  async function updateSupplierStatus(
    supplier: Supplier,

    verificationStatus: SupplierStatus,
  ) {
    await runAction(async () => {
      const { error: updateError } = await getSupabaseClient()

        .from("supplier_registry")

        .update({ verification_status: verificationStatus })

        .eq("id", supplier.id)

      if (updateError) throw updateError

      setNotice(`Supplier status updated to ${verificationStatus}.`)
    })
  }

  async function createSource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    await runAction(async () => {
      const productId = Number(sourceForm.productId)

      if (
        !Number.isInteger(productId) ||
        !PRODUCTS.some((p) => p.id === productId)
      ) {
        throw new Error("Choose a catalog product.")
      }

      const optionalNumber = (raw: string, label: string, integer: boolean) => {
        if (!raw.trim()) return null

        const value = Number(raw)

        if (
          !Number.isFinite(value) ||
          value < 0 ||
          (integer && (!Number.isInteger(value) || value === 0))
        ) {
          throw new Error(`${label} is invalid.`)
        }

        return value
      }

      const unitCost = optionalNumber(sourceForm.unitCost, "Unit cost", false)

      const minimumOrderQuantity = optionalNumber(
        sourceForm.minimumOrderQuantity,

        "Minimum order quantity",

        true,
      )

      const leadTimeDays = optionalNumber(
        sourceForm.leadTimeDays,

        "Lead time",

        true,
      )

      const { error: insertError } = await getSupabaseClient()

        .from("product_supplier_sources")

        .insert({
          supplier_id: sourceForm.supplierId,

          product_id: productId,

          supplier_sku: sourceForm.supplierSku.trim() || null,

          authorization_reference:
            sourceForm.authorizationReference.trim() || null,

          sourcing_method: sourceForm.sourcingMethod,

          quoted_unit_cost_php: unitCost,

          minimum_order_quantity: minimumOrderQuantity,

          lead_time_days: leadTimeDays,
        })

      if (insertError) throw insertError

      setSourceForm((current) => ({
        ...current,

        supplierSku: "",

        authorizationReference: "",

        unitCost: "",

        minimumOrderQuantity: "",

        leadTimeDays: "",
      }))

      setNotice("Product source saved for verification.")
    })
  }

  async function updateSourceStatus(
    source: SupplierSource,

    sourceStatus: SourceStatus,
  ) {
    await runAction(async () => {
      const { error: updateError } = await getSupabaseClient()

        .from("product_supplier_sources")

        .update({ source_status: sourceStatus })

        .eq("id", source.id)

      if (updateError) throw updateError

      setNotice(`Product source status updated to ${sourceStatus}.`)
    })
  }

  async function createPurchaseOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    await runAction(async () => {
      const quantity = Number(orderForm.quantity)

      const unitCost = Number(orderForm.unitCost)

      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Order quantity must be a positive whole number.")
      }

      if (!Number.isFinite(unitCost) || unitCost < 0) {
        throw new Error("Enter a valid quoted unit cost in PHP.")
      }

      if (!selectedSource) {
        throw new Error("Choose an approved product source.")
      }

      if (
        selectedSource.is_synthetic &&
        selectedSource.simulation_batch_id !== activeSimulationBatchId
      ) {
        throw new Error(
          "Choose a supplier source from the active virtual-supplier batch.",
        )
      }

      const { error: createError } = await getSupabaseClient().rpc(
        "create_supplier_purchase_order",

        {
          p_source_id: orderForm.sourceId,

          p_product_variant_id: orderForm.variantId,

          p_quantity: quantity,

          p_unit_cost_php: unitCost,

          p_expected_on: orderForm.expectedOn || null,

          p_simulation_batch_id: selectedSource.is_synthetic
            ? selectedSource.simulation_batch_id
            : null,
        },
      )

      if (createError) throw createError

      setOrdersPage(0)

      setOrderForm({
        sourceId: "",

        variantId: "",

        quantity: "1",

        unitCost: "",

        expectedOn: "",
      })

      setNotice("Purchase order placed. Stock will change only when received.")
    })
  }

  async function receivePurchaseOrderLine(
    line: PurchaseOrderLine,

    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    const form = receiptForm[line.id] ?? {
      quantity: "",

      reference: "",

      idempotencyKey: "",
    }

    if (
      ordersById.get(line.purchase_order_id)?.is_synthetic &&
      !window.confirm(
        "Record a virtual receipt? The received units will stay out of customer-saleable stock and remain linked to this batch.",
      )
    ) {
      return
    }

    await runAction(async () => {
      const quantity = Number(form.quantity)

      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Received quantity must be a positive whole number.")
      }

      const { error: receiveError } = await getSupabaseClient().rpc(
        "receive_supplier_purchase_order_line",

        {
          p_purchase_order_line_id: line.id,

          p_quantity: quantity,

          p_delivery_reference: form.reference.trim() || null,

          p_idempotency_key: form.idempotencyKey || crypto.randomUUID(),
        },
      )

      if (receiveError) throw receiveError

      setReceiptsPage(0)

      setReceiptForm((current) => ({
        ...current,

        [line.id]: { quantity: "", reference: "", idempotencyKey: "" },
      }))

      setNotice(
        ordersById.get(line.purchase_order_id)?.is_synthetic
          ? "Virtual receipt recorded; units are isolated from customer-saleable stock and remain batch-traceable."
          : "Goods receipt recorded and variant stock updated.",
      )
    })
  }

  const panelClass = "border border-black/15 bg-white/45 p-5 sm:p-6"

  const inputClass =
    "w-full border border-black/20 bg-white px-3 py-2 text-sm outline-none focus:border-black"

  const buttonClass =
    "border border-black/25 px-3 py-2 font-mono text-[0.65rem] uppercase tracking-wider transition-colors hover:bg-black hover:text-white disabled:cursor-not-allowed disabled:opacity-40"

  return (
    <section id="suppliers" className="scroll-mt-24 space-y-6">
      <div>
        <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
          Supplier sourcing · procurement · inventory
        </p>
        <h2 className="mt-1 font-display text-3xl font-black uppercase">
          Suppliers &amp; receiving
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-black/60">
          Register and verify vendors, approve product sources, then receive
          purchase orders into inventory. A purchase order does not change
          stock; recording its goods receipt updates the selected product
          variant and adds an inventory movement.
        </p>
      </div>

      <article className="border border-black/15 bg-white/45 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <p className="font-mono text-[0.6rem] uppercase tracking-[0.18em] text-black/45">
              Inventory connection
            </p>
            <h3 className="mt-1 font-display text-xl font-black uppercase">
              From supplier to variant stock
            </h3>
          </div>
          {reportingScope !== "synthetic" && (
            <nav
              aria-label="Supplier workflow shortcuts"
              className="flex flex-wrap gap-2"
            >
              <a href="#register-supplier" className={buttonClass}>
                Register supplier
              </a>
              <a href="#assign-product-source" className={buttonClass}>
                Assign product source
              </a>
              <a href="#supplier-procurement" className={buttonClass}>
                Purchase / receive
              </a>
            </nav>
          )}
        </div>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <li className="border border-black/10 bg-white/60 p-3">
            <strong className="font-mono text-xs uppercase">1. Register</strong>
            <p className="mt-1 text-xs leading-5 text-black/60">
              Save the vendor's actual business and contact details. The
              supplier remains pending until reviewed.
            </p>
          </li>
          <li className="border border-black/10 bg-white/60 p-3">
            <strong className="font-mono text-xs uppercase">
              2. Approve source
            </strong>
            <p className="mt-1 text-xs leading-5 text-black/60">
              Link a product, verify authorization and terms, and activate the
              supplier and product source.
            </p>
          </li>
          <li className="border border-black/10 bg-white/60 p-3">
            <strong className="font-mono text-xs uppercase">
              3. Place order
            </strong>
            <p className="mt-1 text-xs leading-5 text-black/60">
              Create a purchase order for a specific product variant. Stock is
              unchanged at this stage.
            </p>
          </li>
          <li className="border border-black/10 bg-white/60 p-3">
            <strong className="font-mono text-xs uppercase">
              4. Receive goods
            </strong>
            <p className="mt-1 text-xs leading-5 text-black/60">
              Record delivered units against the order line. A real receipt adds
              saleable units. Virtual supplier receipts add isolated,
              non-saleable units. Both retain an inventory movement.
            </p>
          </li>
        </ol>
      </article>

      {error && (
        <p
          className="border border-red-800/25 bg-red-50 p-3 text-sm text-red-900"
          role="alert"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          className="border border-emerald-800/20 bg-emerald-50 p-3 text-sm text-emerald-900"
          role="status"
        >
          {notice}
        </p>
      )}
      {canManageSimulation && (
        <article className="border border-violet-900/20 bg-violet-50/70 p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-mono text-[0.6rem] uppercase tracking-[0.18em] text-violet-950/60">
                Administrator-only · no real vendor contact or payment
              </p>
              <h3 className="mt-1 font-display text-xl font-black uppercase">
                Virtual supplier operations
              </h3>
              <p className="mt-2 max-w-3xl text-xs leading-5 text-violet-950/75">
                Creates batch-tagged virtual supplier profiles and sourcing
                relationships. Purchase orders and receipts stay in their batch;
                received units remain separate from customer-saleable inventory.
              </p>
            </div>
            <span className="w-fit border border-violet-900/25 px-2 py-1 font-mono text-[0.6rem] uppercase text-violet-950">
              VIRTUAL · INTERNAL ONLY
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="min-w-64 flex-1 space-y-1 text-xs">
              <span>Active virtual-supplier batch</span>
              <select
                value={activeSimulationBatchId}
                onChange={(event) =>
                  setActiveSimulationBatchId(event.target.value)
                }
                className={inputClass}
                disabled={busy || simulationBatches.length === 0}
              >
                <option value="">No active batch</option>
                {simulationBatches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => void createSimulationBatch()}
              disabled={busy}
              className={buttonClass}
            >
              Create virtual supplier batch
            </button>
            <button
              type="button"
              onClick={() => void seedSimulationSuppliers()}
              disabled={busy || !activeSimulationBatchId}
              className={buttonClass}
            >
              Create / refresh six virtual suppliers
            </button>
          </div>
          {simulationBatches.length > 0 && (
            <p className="mt-3 font-mono text-[0.6rem] text-violet-950/60">
              Re-running supplier setup is safe: supplier and source identities
              are upserted by their stable unique keys.
            </p>
          )}
        </article>
      )}
      {reportingScope === "real" && (
        <p
          className="border border-violet-900/20 bg-violet-50 p-3 text-sm text-violet-950"
          role="status"
        >
          Real scope hides virtual suppliers. Switch to Combined or Simulation
          to view them.
        </p>
      )}
      {reportingScope !== "real" && syntheticSuppliers.length > 0 && (
        <article className="border border-violet-900/20 bg-violet-50/70 p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-xl font-black uppercase">
              Virtual suppliers
            </h3>
            <span className="font-mono text-[0.6rem] uppercase tracking-wider text-violet-950/65">
              {syntheticSuppliers.length} virtual
            </span>
          </div>
          <p className="mb-4 mt-1 text-xs text-violet-950/70">
            These batch-tagged profiles are virtual and do not represent real
            vendors.
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {syntheticSuppliers.map((supplier) => (
              <div
                key={supplier.id}
                className="border border-violet-900/15 bg-white/70 p-3"
              >
                <p className="font-display text-sm font-bold">
                  {supplier.legal_name}
                </p>
                <p className="mt-1 font-mono text-[0.6rem] text-violet-950/65">
                  {supplier.lead_time_days} day lead · {supplier.supplier_code}
                </p>
              </div>
            ))}
          </div>
        </article>
      )}
      {reportingScope !== "synthetic" && (
        <p className="border border-amber-900/20 bg-amber-50 p-3 text-sm text-amber-950">
          Operational supplier coverage: {sourcedProductCount} of{" "}
          {PRODUCTS.length} products have an approved source from an active
          supplier. Simulation-only records are excluded; existing stock does
          not prove verified sourcing.
        </p>
      )}
      {loading && (
        <p className="font-mono text-xs text-black/55" role="status">
          Loading supplier records…
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        {reportingScope !== "synthetic" && (
          <article id="register-supplier" className={panelClass}>
            <h3 className="font-display text-xl font-black uppercase">
              Register a supplier
            </h3>
            <p className="mb-4 mt-1 text-xs leading-5 text-black/55">
              New vendors start pending. Verify contact details and commercial
              terms before activating them.
            </p>
            <form
              onSubmit={(event) => void createSupplier(event)}
              className="space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span>Supplier code</span>
                  <input
                    required
                    value={supplierForm.supplierCode}
                    onChange={(event) =>
                      setSupplierForm((current) => ({
                        ...current,

                        supplierCode: event.target.value,
                      }))
                    }
                    className={inputClass}
                    maxLength={32}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span>Legal / trading name</span>
                  <input
                    required
                    value={supplierForm.legalName}
                    onChange={(event) =>
                      setSupplierForm((current) => ({
                        ...current,

                        legalName: event.target.value,
                      }))
                    }
                    className={inputClass}
                    maxLength={160}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span>Country</span>
                  <input
                    required
                    value={supplierForm.country}
                    onChange={(event) =>
                      setSupplierForm((current) => ({
                        ...current,

                        country: event.target.value,
                      }))
                    }
                    className={inputClass}
                    maxLength={80}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span>Lead time (days)</span>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={supplierForm.leadTimeDays}
                    onChange={(event) =>
                      setSupplierForm((current) => ({
                        ...current,

                        leadTimeDays: event.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span>Contact name</span>
                  <input
                    value={supplierForm.contactName}
                    onChange={(event) =>
                      setSupplierForm((current) => ({
                        ...current,

                        contactName: event.target.value,
                      }))
                    }
                    className={inputClass}
                    maxLength={120}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span>Contact email</span>
                  <input
                    type="email"
                    value={supplierForm.contactEmail}
                    onChange={(event) =>
                      setSupplierForm((current) => ({
                        ...current,

                        contactEmail: event.target.value,
                      }))
                    }
                    className={inputClass}
                    maxLength={254}
                  />
                </label>
                <label className="space-y-1 text-xs sm:col-span-2">
                  <span>Contact phone</span>
                  <input
                    type="tel"
                    value={supplierForm.contactPhone}
                    onChange={(event) =>
                      setSupplierForm((current) => ({
                        ...current,

                        contactPhone: event.target.value,
                      }))
                    }
                    className={inputClass}
                    maxLength={40}
                  />
                </label>
              </div>
              <button type="submit" disabled={busy} className={buttonClass}>
                Save supplier
              </button>
            </form>

            <div className="mt-5 space-y-2 border-t border-black/10 pt-4">
              <h4 className="font-mono text-[0.65rem] uppercase tracking-wider text-black/55">
                Registered suppliers ({realSuppliers.length})
              </h4>
              {realSuppliers.map((supplier) => (
                <div
                  key={supplier.id}
                  className="flex flex-col gap-2 border-b border-black/10 py-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold">
                      {supplier.legal_name}
                    </p>
                    <p className="font-mono text-[0.65rem] text-black/50">
                      {supplier.supplier_code} · {supplier.country} ·{" "}
                      {supplier.lead_time_days}d lead
                      {supplier.contact_email
                        ? ` · ${supplier.contact_email}`
                        : ""}
                    </p>
                  </div>
                  <span className="font-mono text-[0.6rem] uppercase">
                    {supplier.verification_status.replace(/_/g, " ")}
                  </span>
                  {supplier.verification_status !== "active" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void updateSupplierStatus(supplier, "active")
                      }
                      className={buttonClass}
                    >
                      {supplier.verification_status === "inactive"
                        ? "Reactivate after review"
                        : "Mark verified"}
                    </button>
                  )}
                  {supplier.verification_status === "active" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void updateSupplierStatus(supplier, "inactive")
                      }
                      className={buttonClass}
                    >
                      Deactivate
                    </button>
                  )}
                </div>
              ))}
              {!realSuppliers.length && !loading && (
                <p className="py-2 text-xs text-black/55">
                  No operational suppliers are registered.
                </p>
              )}
            </div>
          </article>
        )}

        {reportingScope !== "synthetic" && (
          <article id="assign-product-source" className={panelClass}>
            <h3 className="font-display text-xl font-black uppercase">
              Assign a product source
            </h3>
            <p className="mb-4 mt-1 text-xs leading-5 text-black/55">
              Set sourcing method per product. Assignments require verification
              before they can be used for procurement.
            </p>
            <p className="mb-4 border-l-2 border-black/25 pl-3 text-xs leading-5 text-black/60">
              Mixed-model starting guide: apparel can be custom-made or
              print-on-demand; figures and collectibles should come from an
              authorized wholesaler or rights-cleared manufacturer; prints can
              use a print shop or print-on-demand. These are suggestions, not
              existing supplier agreements.
            </p>
            <form
              onSubmit={(event) => void createSource(event)}
              className="space-y-3"
            >
              <label className="block space-y-1 text-xs">
                <span>Supplier</span>
                <select
                  required
                  value={sourceForm.supplierId}
                  onChange={(event) =>
                    setSourceForm((current) => ({
                      ...current,

                      supplierId: event.target.value,
                    }))
                  }
                  className={inputClass}
                >
                  <option value="">Select a supplier</option>
                  {suppliers
                    .filter((supplier) => !supplier.is_synthetic)
                    .map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.supplier_code} — {supplier.legal_name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="block space-y-1 text-xs">
                <span>Product</span>
                <select
                  required
                  value={sourceForm.productId}
                  onChange={(event) =>
                    setSourceForm((current) => ({
                      ...current,

                      productId: event.target.value,
                    }))
                  }
                  className={inputClass}
                >
                  <option value="">Select a catalog product</option>
                  {PRODUCTS.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} · {product.series}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span>Sourcing method</span>
                  <select
                    value={sourceForm.sourcingMethod}
                    onChange={(event) =>
                      setSourceForm((current) => ({
                        ...current,

                        sourcingMethod: event.target.value as SourcingMethod,
                      }))
                    }
                    className={inputClass}
                  >
                    {SOURCING_METHODS.map((method) => (
                      <option key={method.value} value={method.value}>
                        {method.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span>Supplier SKU (optional)</span>
                  <input
                    value={sourceForm.supplierSku}
                    onChange={(event) =>
                      setSourceForm((current) => ({
                        ...current,

                        supplierSku: event.target.value,
                      }))
                    }
                    className={inputClass}
                    maxLength={80}
                  />
                </label>
                <label className="space-y-1 text-xs sm:col-span-2">
                  <span>IP / manufacturing authorization reference</span>
                  <input
                    required
                    value={sourceForm.authorizationReference}
                    onChange={(event) =>
                      setSourceForm((current) => ({
                        ...current,

                        authorizationReference: event.target.value,
                      }))
                    }
                    className={inputClass}
                    maxLength={240}
                    placeholder="Internal reference to reviewed licensing/authorization evidence"
                  />
                  <span className="block text-[0.65rem] leading-4 text-black/50">
                    Store the document securely elsewhere; enter its reference
                    here. The source cannot be approved without it.
                  </span>
                </label>
                <label className="space-y-1 text-xs">
                  <span>Quoted unit cost PHP (optional)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={sourceForm.unitCost}
                    onChange={(event) =>
                      setSourceForm((current) => ({
                        ...current,

                        unitCost: event.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span>Minimum order quantity</span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={sourceForm.minimumOrderQuantity}
                    onChange={(event) =>
                      setSourceForm((current) => ({
                        ...current,

                        minimumOrderQuantity: event.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span>Source lead time (days)</span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={sourceForm.leadTimeDays}
                    onChange={(event) =>
                      setSourceForm((current) => ({
                        ...current,

                        leadTimeDays: event.target.value,
                      }))
                    }
                    className={inputClass}
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={busy || suppliers.length === 0}
                className={buttonClass}
              >
                Save source for review
              </button>
            </form>

            <div className="mt-5 space-y-2 border-t border-black/10 pt-4">
              <h4 className="font-mono text-[0.65rem] uppercase tracking-wider text-black/55">
                Product-source assignments ({sources.length})
              </h4>
              {sources.map((source) => {
                const product = PRODUCTS.find(
                  (item) => item.id === source.product_id,
                )

                const supplier = suppliersById.get(source.supplier_id)

                return (
                  <div
                    key={source.id}
                    className="flex flex-col gap-2 border-b border-black/10 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold">
                        {product?.name ?? `Product #${source.product_id}`}
                      </p>
                      <p className="font-mono text-[0.65rem] text-black/50">
                        {supplier?.supplier_code ?? "Unknown supplier"} ·{" "}
                        {labelSourcingMethod(source.sourcing_method)}
                        {source.quoted_unit_cost_php !== null
                          ? ` · ${formatCurrency(source.quoted_unit_cost_php)}`
                          : ""}
                        {source.authorization_reference
                          ? " · authorization referenced"
                          : " · authorization missing"}
                      </p>
                    </div>
                    <span className="font-mono text-[0.6rem] uppercase">
                      {source.source_status.replace(/_/g, " ")}
                    </span>
                    {source.source_status !== "approved" && (
                      <button
                        type="button"
                        disabled={
                          busy ||
                          !supplier ||
                          supplier.verification_status !== "active" ||
                          !source.authorization_reference?.trim()
                        }
                        onClick={() =>
                          void updateSourceStatus(source, "approved")
                        }
                        className={buttonClass}
                      >
                        {source.source_status === "inactive"
                          ? "Reactivate source"
                          : "Approve source"}
                      </button>
                    )}
                    {source.source_status !== "inactive" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void updateSourceStatus(source, "inactive")
                        }
                        className={buttonClass}
                      >
                        Deactivate
                      </button>
                    )}
                  </div>
                )
              })}
              {!sources.length && !loading && (
                <p className="py-2 text-xs text-black/55">
                  Products remain unsourced until a real supplier is entered and
                  verified.
                </p>
              )}
            </div>
          </article>
        )}
      </div>

      <article id="supplier-procurement" className={panelClass}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[0.6rem] uppercase tracking-[0.16em] text-black/45">
              Calculated from stored purchase orders and goods receipts
            </p>
            <h3 className="mt-1 font-display text-xl font-black uppercase">
              Supplier delivery performance
            </h3>
          </div>
          <p className="font-mono text-[0.6rem] text-black/50">
            {reportingScope === "combined"
              ? "Combined scope"
              : reportingScope === "synthetic"
                ? "Simulation scope"
                : "Real scope"}
          </p>
        </div>
        {supplierPerformance.length ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[...supplierPerformance]

              .sort(
                (left, right) =>
                  right.receivedUnits - left.receivedUnits ||
                  right.orderCount - left.orderCount,
              )

              .map((performance) => {
                const supplier = suppliersById.get(performance.supplierId)

                if (!supplier) return null

                const receivedShare =
                  performance.orderedUnits > 0
                    ? Math.min(
                        100,

                        (performance.receivedUnits / performance.orderedUnits) *
                          100,
                      )
                    : 0

                const onTimeShare =
                  performance.datedDeliveryCount > 0
                    ? (performance.onTimeOrders /
                        performance.datedDeliveryCount) *
                      100
                    : null

                return (
                  <div
                    key={performance.supplierId}
                    className="border border-black/10 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-display font-bold">
                        {supplier.legal_name}
                      </p>
                      {supplier.is_synthetic && (
                        <span className="shrink-0 border border-violet-800/25 px-1.5 py-0.5 font-mono text-[0.55rem] uppercase text-violet-900">
                          Virtual
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex justify-between font-mono text-[0.6rem] text-black/55">
                      <span>
                        Received {performance.receivedUnits.toLocaleString()} /{" "}
                        {performance.orderedUnits.toLocaleString()} units
                      </span>
                      <span>{receivedShare.toFixed(0)}%</span>
                    </div>
                    <div
                      className="mt-1 h-2 bg-black/10"
                      role="img"
                      aria-label={`${supplier.legal_name}: ${performance.receivedUnits} received of ${performance.orderedUnits} ordered units`}
                    >
                      <div
                        className="h-full bg-black transition-[width] duration-500"
                        style={{ width: `${receivedShare}%` }}
                      />
                    </div>
                    <p className="mt-3 font-mono text-[0.6rem] leading-5 text-black/55">
                      {performance.orderCount} PO(s) ·{" "}
                      {performance.completedOrders} fully received · on time{" "}
                      {onTimeShare === null
                        ? "not measurable (no due dates)"
                        : `${onTimeShare.toFixed(0)}% of ${performance.datedDeliveryCount} due-dated completed PO(s)`}
                    </p>
                  </div>
                )
              })}
          </div>
        ) : (
          <p className="mt-4 border border-dashed border-black/15 p-4 font-mono text-xs text-black/55">
            No procurement records in this reporting scope yet. Delivery
            performance will appear only after stored orders and receipts exist.
          </p>
        )}
      </article>

      <article className={panelClass}>
        <h3 className="font-display text-xl font-black uppercase">
          Purchase and receive
        </h3>
        <p className="mb-4 mt-1 text-xs leading-5 text-black/55">
          Orders can use only approved suppliers and product sources with
          reviewed authorization evidence. Print-on-demand suppliers are
          recorded as sources, but they do not create stocked purchase orders.
          Virtual sources are available only in the selected running batch.
        </p>
        <form
          onSubmit={(event) => void createPurchaseOrder(event)}
          className="grid gap-3 md:grid-cols-2 xl:grid-cols-5"
        >
          <label className="space-y-1 text-xs">
            <span>Approved product source</span>
            <select
              required
              value={orderForm.sourceId}
              onChange={(event) =>
                setOrderForm((current) => ({
                  ...current,

                  sourceId: event.target.value,

                  variantId: "",

                  unitCost:
                    sources

                      .find((source) => source.id === event.target.value)

                      ?.quoted_unit_cost_php?.toString() ?? "",
                }))
              }
              className={inputClass}
            >
              <option value="">Select a source</option>
              {sources

                .filter(
                  (source) =>
                    source.source_status === "approved" &&
                    source.sourcing_method !== "print_on_demand" &&
                    (reportingScope === "synthetic"
                      ? source.is_synthetic &&
                        source.simulation_batch_id === activeSimulationBatchId
                      : reportingScope === "real"
                        ? !source.is_synthetic
                        : !source.is_synthetic ||
                          source.simulation_batch_id ===
                            activeSimulationBatchId) &&
                    suppliersById.get(source.supplier_id)
                      ?.verification_status === "active",
                )

                .map((source) => (
                  <option key={source.id} value={source.id}>
                    {PRODUCTS.find((p) => p.id === source.product_id)?.name ??
                      `Product #${source.product_id}`}{" "}
                    · {suppliersById.get(source.supplier_id)?.supplier_code}
                    {source.is_synthetic ? " · VIRTUAL / NON-SALEABLE" : ""}
                  </option>
                ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span>Variant</span>
            <select
              required
              value={orderForm.variantId}
              onChange={(event) =>
                setOrderForm((current) => ({
                  ...current,

                  variantId: event.target.value,
                }))
              }
              className={inputClass}
              disabled={!selectedSource}
            >
              <option value="">Select a variant</option>
              {availableVariants.map((variant) => (
                <option key={variant.id} value={variant.id}>
                  {variant.size} ·{" "}
                  {selectedSource?.is_synthetic
                    ? `virtual available ${Math.max(
                        0,
                        variant.virtual_stock - variant.virtual_reserved_stock,
                      )}`
                    : `saleable available ${Math.max(
                        0,
                        variant.stock - variant.reserved_stock,
                      )}`}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span>Order quantity</span>
            <input
              required
              type="number"
              min="1"
              step="1"
              value={orderForm.quantity}
              onChange={(event) =>
                setOrderForm((current) => ({
                  ...current,

                  quantity: event.target.value,
                }))
              }
              className={inputClass}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Unit cost PHP</span>
            <input
              required
              type="number"
              min="0"
              step="0.01"
              value={orderForm.unitCost}
              onChange={(event) =>
                setOrderForm((current) => ({
                  ...current,

                  unitCost: event.target.value,
                }))
              }
              className={inputClass}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span>Expected delivery</span>
            <input
              type="date"
              min={new Date().toISOString().slice(0, 10)}
              value={orderForm.expectedOn}
              onChange={(event) =>
                setOrderForm((current) => ({
                  ...current,

                  expectedOn: event.target.value,
                }))
              }
              className={inputClass}
            />
          </label>
          <div className="md:col-span-2 xl:col-span-5">
            <button
              type="submit"
              disabled={
                busy ||
                !orderForm.sourceId ||
                !orderForm.variantId ||
                !orderForm.unitCost
              }
              className={buttonClass}
            >
              Place purchase order
            </button>
          </div>
        </form>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead>
              <tr className="border-y border-black/10 font-mono text-[0.6rem] uppercase tracking-wider text-black/50">
                <th className="px-3 py-3 font-normal">
                  PO / supplier / product
                </th>
                <th className="px-3 py-3 font-normal">Ordered / received</th>
                <th className="px-3 py-3 font-normal">Status</th>
                <th className="px-3 py-3 font-normal">Goods receipt</th>
              </tr>
            </thead>
            <tbody>
              {orders.flatMap((order) => {
                const lines = orderLines.filter(
                  (line) => line.purchase_order_id === order.id,
                )

                return lines.map((line) => {
                  const source = sourcesById.get(line.source_id)

                  const variant = variantsById.get(line.product_variant_id)

                  const product = source
                    ? PRODUCTS.find((item) => item.id === source.product_id)
                    : undefined

                  const supplier = suppliersById.get(order.supplier_id)

                  const outstanding =
                    line.quantity_ordered - line.quantity_received

                  const form = receiptForm[line.id] ?? {
                    quantity: "",

                    reference: "",

                    idempotencyKey: "",
                  }

                  return (
                    <tr
                      key={line.id}
                      className="border-b border-black/10 align-top"
                    >
                      <td className="px-3 py-3">
                        <p className="font-display font-bold">
                          {order.purchase_order_number}
                          {order.is_synthetic && (
                            <span className="ml-2 inline-flex border border-violet-800/25 px-1.5 py-0.5 align-middle font-mono text-[0.55rem] uppercase text-violet-900">
                              Virtual
                            </span>
                          )}
                        </p>
                        <p className="font-mono text-[0.65rem] text-black/55">
                          {supplier?.legal_name ?? "Unknown supplier"} ·{" "}
                          {product?.name ?? "Unknown product"} ·{" "}
                          {variant?.size ?? "Unknown variant"}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs">
                        {line.quantity_ordered} / {line.quantity_received}
                        <p className="mt-1 text-black/50">
                          {formatCurrency(line.unit_cost_php)} each
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono text-[0.65rem] uppercase">
                        {order.status.replace(/_/g, " ")}
                        {order.expected_on && (
                          <p className="mt-1 normal-case text-black/50">
                            Due {order.expected_on}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {outstanding > 0 &&
                        (order.status === "ordered" ||
                          order.status === "partially_received") &&
                        (!order.is_synthetic ||
                          (canManageSimulation &&
                            order.simulation_batch_id ===
                              activeSimulationBatchId &&
                            simulationBatches.some(
                              (batch) => batch.id === order.simulation_batch_id,
                            ))) ? (
                          <form
                            onSubmit={(event) =>
                              void receivePurchaseOrderLine(line, event)
                            }
                            className="flex min-w-64 flex-wrap gap-2"
                          >
                            <label
                              className="sr-only"
                              htmlFor={`receive-${line.id}`}
                            >
                              Quantity received, maximum {outstanding}
                            </label>
                            <input
                              id={`receive-${line.id}`}
                              type="number"
                              min="1"
                              max={outstanding}
                              step="1"
                              required
                              value={form.quantity}
                              onChange={(event) =>
                                setReceiptForm((current) => ({
                                  ...current,

                                  [line.id]: {
                                    ...form,

                                    quantity: event.target.value,

                                    idempotencyKey: crypto.randomUUID(),
                                  },
                                }))
                              }
                              className="w-24 border border-black/20 px-2 py-1 font-mono text-xs"
                            />
                            <label
                              className="sr-only"
                              htmlFor={`delivery-${line.id}`}
                            >
                              Supplier delivery reference
                            </label>
                            <input
                              id={`delivery-${line.id}`}
                              value={form.reference}
                              onChange={(event) =>
                                setReceiptForm((current) => ({
                                  ...current,

                                  [line.id]: {
                                    ...form,

                                    reference: event.target.value,

                                    idempotencyKey: crypto.randomUUID(),
                                  },
                                }))
                              }
                              placeholder="Delivery ref"
                              maxLength={120}
                              className="w-32 border border-black/20 px-2 py-1 text-xs"
                            />
                            <button
                              type="submit"
                              disabled={busy}
                              className={buttonClass}
                            >
                              Receive
                            </button>
                          </form>
                        ) : (
                          <span className="font-mono text-xs text-black/50">
                            {outstanding === 0
                              ? "Fully received"
                              : "No receiving action"}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })
              })}
              {!orders.length && !loading && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-8 text-center font-mono text-xs text-black/55"
                  >
                    No operational purchase orders yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <HistoryPagination
          page={ordersPage}
          pageSize={HISTORY_PAGE_SIZE}
          totalCount={ordersCount}
          label="purchase orders"
          loading={loading || busy}
          onPageChange={setOrdersPage}
        />
      </article>

      <article className={panelClass}>
        <h3 className="font-display text-lg font-black uppercase">
          Goods receipts ({receiptsCount.toLocaleString()})
        </h3>
        <p className="mb-3 mt-1 text-xs text-black/55">
          All recorded receipts are available, newest first.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {receipts.map((receipt) => {
            const totalReceived = receiptLines

              .filter((line) => line.receipt_id === receipt.id)

              .reduce((sum, line) => sum + line.quantity_received, 0)

            return (
              <div key={receipt.id} className="border border-black/10 p-3">
                <p className="font-display font-bold">
                  {receipt.receipt_number}
                  {receipt.is_synthetic && (
                    <span className="ml-2 inline-flex border border-violet-800/25 px-1.5 py-0.5 align-middle font-mono text-[0.55rem] uppercase text-violet-900">
                      Virtual
                    </span>
                  )}
                </p>
                <p className="font-mono text-[0.65rem] text-black/55">
                  {receiptOrderNumbers[receipt.purchase_order_id] ??
                    "Purchase order"}{" "}
                  · {totalReceived} units ·{" "}
                  {new Date(receipt.received_at).toLocaleDateString()}
                </p>
                {receipt.delivery_reference && (
                  <p className="mt-1 text-xs">
                    Delivery ref: {receipt.delivery_reference}
                  </p>
                )}
              </div>
            )
          })}
          {!receipts.length && !loading && (
            <p className="text-xs text-black/55">
              No goods receipts recorded yet.
            </p>
          )}
        </div>
        <HistoryPagination
          page={receiptsPage}
          pageSize={HISTORY_PAGE_SIZE}
          totalCount={receiptsCount}
          label="goods receipts"
          loading={loading || busy}
          onPageChange={setReceiptsPage}
        />
      </article>
    </section>
  )
}

export interface SupplierPerformanceOrder {
  id: string

  supplierId: string

  expectedOn: string | null

  status: string
}

export interface SupplierPerformanceLine {
  purchaseOrderId: string

  quantityOrdered: number

  quantityReceived: number
}

export interface SupplierPerformanceReceipt {
  purchaseOrderId: string

  receivedAt: string
}

export interface SupplierPerformanceSummary {
  supplierId: string

  orderCount: number

  orderedUnits: number

  receivedUnits: number

  completedOrders: number

  onTimeOrders: number

  datedDeliveryCount: number
}

function manilaDate(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ""
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? ""
  return `${part("year")}-${part("month")}-${part("day")}`
}

export function summarizeSupplierPerformance(
  orders: SupplierPerformanceOrder[],

  lines: SupplierPerformanceLine[],

  receipts: SupplierPerformanceReceipt[],
): SupplierPerformanceSummary[] {
  const performanceByOrder = new Map(
    orders
      .filter(
        (order) => order.status !== "draft" && order.status !== "cancelled",
      )
      .map((order) => [order.id, { order, orderedUnits: 0, receivedUnits: 0 }]),
  )

  for (const line of lines) {
    const item = performanceByOrder.get(line.purchaseOrderId)

    if (!item) continue

    item.orderedUnits += line.quantityOrdered

    item.receivedUnits += line.quantityReceived
  }

  const lastReceiptByOrder = new Map<string, string>()

  for (const receipt of receipts) {
    const current = lastReceiptByOrder.get(receipt.purchaseOrderId)

    if (!current || receipt.receivedAt > current) {
      lastReceiptByOrder.set(receipt.purchaseOrderId, receipt.receivedAt)
    }
  }

  const performanceBySupplier = new Map<string, SupplierPerformanceSummary>()

  for (const {
    order,
    orderedUnits,
    receivedUnits,
  } of performanceByOrder.values()) {
    const summary = performanceBySupplier.get(order.supplierId) ?? {
      supplierId: order.supplierId,

      orderCount: 0,

      orderedUnits: 0,

      receivedUnits: 0,

      completedOrders: 0,

      onTimeOrders: 0,

      datedDeliveryCount: 0,
    }

    summary.orderCount += 1

    summary.orderedUnits += orderedUnits

    summary.receivedUnits += receivedUnits

    const lastReceipt = lastReceiptByOrder.get(order.id)

    if (order.status === "received" && lastReceipt) {
      summary.completedOrders += 1

      if (order.expectedOn) {
        summary.datedDeliveryCount += 1
        const receivedOn = manilaDate(lastReceipt)
        if (receivedOn && receivedOn <= order.expectedOn) {
          summary.onTimeOrders += 1
        }
      }
    }

    performanceBySupplier.set(order.supplierId, summary)
  }

  return [...performanceBySupplier.values()]
}

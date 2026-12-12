export type OrderStatus = "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled"

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded"
export type PaymentMethod = "card" | "gcash" | "cod"

export interface AdminOrderItem {
  id: string

  productName: string
  quantity: number
}

export interface AdminOrder {
  id: string

  orderNumber: string

  email: string

  status: OrderStatus

  paymentStatus: PaymentStatus

  paymentMethod: PaymentMethod

  paymentReference: string | null

  shippingAddress: Record<string, string>

  currency: string

  total: number

  createdAt: string

  items: AdminOrderItem[]
}

export function canSetOrderStatus(
  order: Pick<AdminOrder, "status" | "paymentStatus" | "paymentMethod">,
  status: OrderStatus,
): boolean {
  if (status === order.status) return true

  if (
    status !== "confirmed" &&
    status !== "processing" &&
    status !== "shipped" &&
    status !== "delivered"
  ) {
    return true
  }

  return (
    order.paymentStatus === "paid" ||
    (order.paymentMethod === "cod" && order.paymentStatus === "pending")
  )
}

const ORDER_STATUSES = new Set<OrderStatus>([
  "pending",

  "confirmed",

  "processing",

  "shipped",

  "delivered",

  "cancelled",
])

const PAYMENT_STATUSES = new Set<PaymentStatus>([
  "pending",

  "paid",

  "failed",

  "refunded",
])

const PAYMENT_METHODS = new Set<PaymentMethod>(["card", "gcash", "cod"])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function readShippingAddress(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    throw new Error("Supabase returned invalid order shipping data.")
  }

  const address: Record<string, string> = {}
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string" || typeof entry === "number") {
      address[key] = String(entry)
      continue
    }

    if (!isRecord(entry)) continue
    for (const [nestedKey, nestedValue] of Object.entries(entry)) {
      if (typeof nestedValue === "string" || typeof nestedValue === "number") {
        address[`${key}.${nestedKey}`] = String(nestedValue)
      }
    }
  }

  return address
}

function readOrder(value: unknown): AdminOrder {
  if (!isRecord(value)) {
    throw new Error("Supabase returned an invalid order.")
  }

  const total =
    typeof value.total === "number"
      ? value.total
      : typeof value.total === "string"
        ? Number(value.total)
        : Number.NaN

  const createdAt = typeof value.created_at === "string" ? value.created_at : ""

  if (
    value.payment_reference !== undefined &&
    value.payment_reference !== null &&
    typeof value.payment_reference !== "string"
  ) {
    throw new Error("Supabase returned invalid order payment data.")
  }

  if (
    typeof value.id !== "string" ||
    typeof value.order_number !== "string" ||
    typeof value.email !== "string" ||
    typeof value.status !== "string" ||
    !ORDER_STATUSES.has(value.status as OrderStatus) ||
    typeof value.payment_status !== "string" ||
    !PAYMENT_STATUSES.has(value.payment_status as PaymentStatus) ||
    typeof value.payment_method !== "string" ||
    !PAYMENT_METHODS.has(value.payment_method as PaymentMethod) ||
    typeof value.currency !== "string" ||
    !/^[A-Z]{3}$/.test(value.currency) ||
    !Number.isFinite(total) ||
    total < 0 ||
    !createdAt ||
    !Number.isFinite(Date.parse(createdAt)) ||
    !Array.isArray(value.order_items)
  ) {
    throw new Error("Supabase returned an invalid order.")
  }

  const items = value.order_items.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      typeof item.product_name !== "string" ||
      !Number.isInteger(item.quantity) ||
      Number(item.quantity) < 1
    ) {
      throw new Error("Supabase returned invalid order item data.")
    }

    return {
      id: item.id,

      productName: item.product_name,

      quantity: Number(item.quantity),
    }
  })

  return {
    id: value.id,

    orderNumber: value.order_number,

    email: value.email,

    status: value.status as OrderStatus,

    paymentStatus: value.payment_status as PaymentStatus,

    paymentMethod: value.payment_method as PaymentMethod,

    paymentReference:
      typeof value.payment_reference === "string"
        ? value.payment_reference
        : null,

    shippingAddress: readShippingAddress(value.shipping_address),

    currency: value.currency,

    total,

    createdAt,

    items,
  }
}

export function readAdminOrders(value: unknown): AdminOrder[] {
  if (!Array.isArray(value)) {
    throw new Error("Supabase returned invalid orders data.")
  }

  return value.map(readOrder)
}

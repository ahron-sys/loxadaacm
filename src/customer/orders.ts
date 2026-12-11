export type CustomerOrderStatus = "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled"

export type CustomerPaymentStatus = "pending" | "paid" | "failed" | "refunded"

export type CustomerPaymentMethod = "card" | "gcash" | "cod"

export interface CustomerOrderItem {
  productName: string

  quantity: number

  selectedSize: string

  selectedColor: string

  unitPrice: number
}

export interface CustomerOrder {
  id: string

  orderNumber: string

  status: CustomerOrderStatus

  paymentStatus: CustomerPaymentStatus

  paymentMethod: CustomerPaymentMethod

  paymentReference: string | null

  currency: string

  subtotal: number

  discount: number

  shippingCost: number

  total: number

  deliveryMethod: "standard" | "express"

  shippingAddress: Record<string, string>

  createdAt: string

  items: CustomerOrderItem[]
}

const ORDER_STATUSES = new Set<CustomerOrderStatus>([
  "pending",

  "confirmed",

  "processing",

  "shipped",

  "delivered",

  "cancelled",
])

const PAYMENT_STATUSES = new Set<CustomerPaymentStatus>([
  "pending",

  "paid",

  "failed",

  "refunded",
])

const PAYMENT_METHODS = new Set<CustomerPaymentMethod>(["card", "gcash", "cod"])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function readNumber(value: unknown): number {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN

  if (!Number.isFinite(number) || number < 0) {
    throw new Error("Supabase returned invalid order totals.")
  }

  return number
}

function readAddress(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    throw new Error("Supabase returned invalid shipping details.")
  }

  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]) =>
      typeof entry === "string" || typeof entry === "number"
        ? [[key, String(entry)]]
        : [],
    ),
  )
}

function readOrder(value: unknown): CustomerOrder {
  if (!isRecord(value)) throw new Error("Supabase returned an invalid order.")

  const createdAt = typeof value.created_at === "string" ? value.created_at : ""

  if (
    typeof value.id !== "string" ||
    typeof value.order_number !== "string" ||
    typeof value.status !== "string" ||
    !ORDER_STATUSES.has(value.status as CustomerOrderStatus) ||
    typeof value.payment_status !== "string" ||
    !PAYMENT_STATUSES.has(value.payment_status as CustomerPaymentStatus) ||
    typeof value.payment_method !== "string" ||
    !PAYMENT_METHODS.has(value.payment_method as CustomerPaymentMethod) ||
    typeof value.currency !== "string" ||
    !/^[A-Z]{3}$/.test(value.currency) ||
    typeof value.delivery_method !== "string" ||
    !["standard", "express"].includes(value.delivery_method) ||
    !createdAt ||
    !Number.isFinite(Date.parse(createdAt)) ||
    !Array.isArray(value.order_items)
  ) {
    throw new Error("Supabase returned invalid order details.")
  }

  const items = value.order_items.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.product_name !== "string" ||
      !Number.isInteger(item.quantity) ||
      Number(item.quantity) < 1 ||
      typeof item.selected_size !== "string" ||
      typeof item.selected_color !== "string"
    ) {
      throw new Error("Supabase returned invalid order items.")
    }

    return {
      productName: item.product_name,

      quantity: Number(item.quantity),

      selectedSize: item.selected_size,

      selectedColor: item.selected_color,

      unitPrice: readNumber(item.unit_price),
    }
  })

  if (
    value.payment_reference !== undefined &&
    value.payment_reference !== null &&
    typeof value.payment_reference !== "string"
  ) {
    throw new Error("Supabase returned invalid payment details.")
  }

  return {
    id: value.id,

    orderNumber: value.order_number,

    status: value.status as CustomerOrderStatus,

    paymentStatus: value.payment_status as CustomerPaymentStatus,

    paymentMethod: value.payment_method as CustomerPaymentMethod,

    paymentReference:
      typeof value.payment_reference === "string"
        ? value.payment_reference
        : null,

    currency: value.currency,

    subtotal: readNumber(value.subtotal),

    discount: readNumber(value.discount),

    shippingCost: readNumber(value.shipping_cost),

    total: readNumber(value.total),

    deliveryMethod: value.delivery_method as "standard" | "express",

    shippingAddress: readAddress(value.shipping_address),

    createdAt,

    items,
  }
}

export function readCustomerOrders(value: unknown): CustomerOrder[] {
  if (!Array.isArray(value)) {
    throw new Error("Supabase returned invalid purchase history.")
  }

  return value.map(readOrder)
}

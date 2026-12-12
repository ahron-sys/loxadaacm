import { describe, expect, it } from "vitest"

import { canSetOrderStatus, readAdminOrders } from "./orders"

const validOrder = {
  id: "order-id",

  order_number: "LX-2048",

  email: "customer@example.com",

  status: "confirmed",

  payment_status: "paid",

  payment_method: "card",

  payment_reference: "PAY-LX-2048",

  shipping_address: {
    firstName: "Test",
    lastName: "Customer",
    address: "100 Test Lane",
    city: "Tokyo",
    country: "Japan",
  },

  currency: "USD",

  total: "178.00",

  created_at: "2026-11-25T10:00:00Z",

  order_items: [{ id: "item-id", product_name: "Archive Hoodie", quantity: 2 }],
}

describe("readAdminOrders", () => {
  it("parses database numeric values and nested order items", () => {
    expect(readAdminOrders([validOrder])).toEqual([
      {
        id: "order-id",

        orderNumber: "LX-2048",

        email: "customer@example.com",

        status: "confirmed",

        paymentStatus: "paid",

        paymentMethod: "card",

        paymentReference: "PAY-LX-2048",

        shippingAddress: {
          firstName: "Test",
          lastName: "Customer",
          address: "100 Test Lane",
          city: "Tokyo",
          country: "Japan",
        },

        currency: "USD",

        total: 178,

        createdAt: "2026-11-25T10:00:00Z",

        items: [{ id: "item-id", productName: "Archive Hoodie", quantity: 2 }],
      },
    ])
  })

  it("allows older orders without a payment reference", () => {
    const [order] = readAdminOrders([
      { ...validOrder, payment_reference: null },
    ])

    expect(order.paymentReference).toBeNull()
  })

  it("rejects malformed or unexpected database values", () => {
    expect(() => readAdminOrders({})).toThrow("invalid orders data")

    expect(() =>
      readAdminOrders([{ ...validOrder, status: "settled" }]),
    ).toThrow("invalid order")

    expect(() =>
      readAdminOrders([{ ...validOrder, payment_method: "wire" }]),
    ).toThrow("invalid order")

    expect(() =>
      readAdminOrders([{ ...validOrder, payment_reference: 2048 }]),
    ).toThrow("invalid order payment data")

    expect(() =>
      readAdminOrders([{ ...validOrder, shipping_address: null }]),
    ).toThrow("invalid order shipping data")

    expect(() =>
      readAdminOrders([
        {
          ...validOrder,

          order_items: [{ product_name: "Archive Hoodie", quantity: 0 }],
        },
      ]),
    ).toThrow("invalid order item")
  })
})

describe("canSetOrderStatus", () => {
  it("blocks unpaid non-COD orders from confirmation and fulfillment", () => {
    const [order] = readAdminOrders([
      {
        ...validOrder,
        status: "pending",
        payment_status: "pending",
        payment_method: "gcash",
      },
    ])

    expect(canSetOrderStatus(order, "confirmed")).toBe(false)
    expect(canSetOrderStatus(order, "processing")).toBe(false)
    expect(canSetOrderStatus(order, "shipped")).toBe(false)
    expect(canSetOrderStatus(order, "delivered")).toBe(false)
    expect(canSetOrderStatus(order, "cancelled")).toBe(true)
  })

  it("preserves COD progression while payment is collected on delivery", () => {
    const [order] = readAdminOrders([
      {
        ...validOrder,
        status: "pending",
        payment_status: "pending",
        payment_method: "cod",
      },
    ])

    expect(canSetOrderStatus(order, "confirmed")).toBe(true)
    expect(canSetOrderStatus(order, "shipped")).toBe(true)
  })

  it("blocks COD orders with a failed payment", () => {
    const [order] = readAdminOrders([
      {
        ...validOrder,
        status: "pending",
        payment_status: "failed",
        payment_method: "cod",
      },
    ])

    expect(canSetOrderStatus(order, "confirmed")).toBe(false)
  })

  it("allows paid non-COD orders to progress", () => {
    const [order] = readAdminOrders([
      {
        ...validOrder,
        status: "pending",
        payment_status: "paid",
        payment_method: "card",
      },
    ])

    expect(canSetOrderStatus(order, "confirmed")).toBe(true)
    expect(canSetOrderStatus(order, "shipped")).toBe(true)
  })
})

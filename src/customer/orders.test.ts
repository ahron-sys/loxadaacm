import { describe, expect, it } from "vitest"

import { readCustomerOrders } from "./orders"

describe("customer order history", () => {
  it("reads order and receipt details", () => {
    const [order] = readCustomerOrders([
      {
        id: "order-1",

        order_number: "LX-ABC123",

        status: "pending",

        payment_status: "pending",

        payment_method: "gcash",

        payment_reference: "DEMO-LX-ABC123",

        currency: "PHP",

        subtotal: "2499",

        discount: "0",

        shipping_cost: "150",

        total: "2649",

        delivery_method: "standard",

        shipping_address: {
          firstName: "Ahron",

          lastName: "Member",

          address: "Sample Street",

          city: "Manila",
        },

        created_at: "2026-12-10T10:00:00Z",

        order_items: [
          {
            product_name: "Kanto Field Heavyweight Crest Hoodie",

            quantity: 1,

            selected_size: "M",

            selected_color: "Ink Black",

            unit_price: "2499",
          },
        ],
      },
    ])

    expect(order.orderNumber).toBe("LX-ABC123")

    expect(order.items[0].selectedSize).toBe("M")

    expect(order.total).toBe(2649)
  })

  it("rejects malformed purchase history", () => {
    expect(() =>
      readCustomerOrders([{ id: "order-1", order_items: "invalid" }]),
    ).toThrow("invalid order details")
  })
})

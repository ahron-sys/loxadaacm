import { describe, expect, it } from "vitest"

import { summarizeSupplierPerformance } from "./supplierAnalytics"

describe("summarizeSupplierPerformance", () => {
  it("counts partial receipts without misclassifying them as completed deliveries", () => {
    expect(
      summarizeSupplierPerformance(
        [
          {
            id: "po-1",
            supplierId: "supplier-1",
            expectedOn: "2026-10-10",
            status: "partially_received",
          },
          {
            id: "cancelled",
            supplierId: "supplier-1",
            expectedOn: "2026-10-10",
            status: "cancelled",
          },
        ],

        [
          {
            purchaseOrderId: "po-1",
            quantityOrdered: 20,
            quantityReceived: 8,
          },
          {
            purchaseOrderId: "cancelled",
            quantityOrdered: 50,
            quantityReceived: 0,
          },
        ],

        [
          {
            purchaseOrderId: "po-1",

            receivedAt: "2026-10-09T10:00:00Z",
          },
        ],
      ),
    ).toEqual([
      {
        supplierId: "supplier-1",

        orderCount: 1,

        orderedUnits: 20,

        receivedUnits: 8,

        completedOrders: 0,

        onTimeOrders: 0,

        datedDeliveryCount: 0,
      },
    ])
  })

  it("uses the final receipt date for due-dated completed orders", () => {
    const [summary] = summarizeSupplierPerformance(
      [
        {
          id: "on-time",

          supplierId: "supplier-1",

          expectedOn: "2026-10-10",

          status: "received",
        },

        {
          id: "late",

          supplierId: "supplier-1",

          expectedOn: "2026-10-10",

          status: "received",
        },

        {
          id: "no-due-date",

          supplierId: "supplier-1",

          expectedOn: null,

          status: "received",
        },
      ],

      [
        {
          purchaseOrderId: "on-time",

          quantityOrdered: 5,

          quantityReceived: 5,
        },

        {
          purchaseOrderId: "late",

          quantityOrdered: 5,

          quantityReceived: 5,
        },
      ],

      [
        {
          purchaseOrderId: "on-time",

          receivedAt: "2026-10-09T10:00:00Z",
        },

        {
          purchaseOrderId: "late",

          receivedAt: "2026-10-10T10:00:00Z",
        },

        {
          purchaseOrderId: "late",
          receivedAt: "2026-10-10T18:00:00Z",
        },

        {
          purchaseOrderId: "no-due-date",

          receivedAt: "2026-10-08T10:00:00Z",
        },
      ],
    )

    expect(summary).toEqual({
      supplierId: "supplier-1",

      orderCount: 3,

      orderedUnits: 10,

      receivedUnits: 10,

      completedOrders: 3,

      onTimeOrders: 1,

      datedDeliveryCount: 2,
    })
  })
})

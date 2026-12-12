import { describe, expect, it } from "vitest"

import { aggregateMonthlySales, summarizeMonthlySales } from "./salesAnalytics"

describe("aggregateMonthlySales", () => {
  it("groups recorded dates by month and fills months without sales", () => {
    expect(
      aggregateMonthlySales(
        [
          {
            sale_date: "2024-01-03",

            paid_order_count: 2,

            paid_revenue: 1200,
          },

          {
            sale_date: "2024-01-26",

            paid_order_count: 1,

            paid_revenue: 800,
          },

          {
            sale_date: "2024-03-05",

            paid_order_count: 1,

            paid_revenue: 500,
          },
        ],

        "2024-01-01",

        "2024-03-31",
      ),
    ).toEqual([
      { month: "2024-01", paidOrders: 3, paidRevenue: 2000 },

      { month: "2024-02", paidOrders: 0, paidRevenue: 0 },

      { month: "2024-03", paidOrders: 1, paidRevenue: 500 },
    ])
  })

  it("returns no months for empty data without explicit range bounds", () => {
    expect(aggregateMonthlySales([])).toEqual([])
  })
})

describe("summarizeMonthlySales", () => {
  it("reports totals, average paid order value, and the strongest month", () => {
    expect(
      summarizeMonthlySales([
        { month: "2024-01", paidOrders: 2, paidRevenue: 1000 },

        { month: "2024-02", paidOrders: 1, paidRevenue: 900 },
      ]),
    ).toEqual({
      totalPaidOrders: 3,

      totalPaidRevenue: 1900,

      averageOrderValue: 1900 / 3,

      strongestMonth: {
        month: "2024-01",

        paidOrders: 2,

        paidRevenue: 1000,
      },

      strongestMonthRevenueShare: 1000 / 1900,
    })
  })

  it("handles periods with no paid sales", () => {
    expect(
      summarizeMonthlySales([
        { month: "2024-01", paidOrders: 0, paidRevenue: 0 },
      ]),
    ).toEqual({
      totalPaidOrders: 0,

      totalPaidRevenue: 0,

      averageOrderValue: 0,

      strongestMonth: null,

      strongestMonthRevenueShare: 0,
    })
  })
})

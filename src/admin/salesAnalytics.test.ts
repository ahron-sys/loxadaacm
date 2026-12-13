import { describe, expect, it } from "vitest"

import {
  aggregateSalesPeriods,
  salesMetricValue,
  summarizeSalesPeriods,
  type DailySalesRecord,
} from "./salesAnalytics"

const dailySales: DailySalesRecord[] = [
  {
    sale_date: "2024-01-03",

    order_count: 3,

    paid_order_count: 2,

    paid_revenue: 1200,
  },

  {
    sale_date: "2024-01-26",

    order_count: 2,

    paid_order_count: 1,

    paid_revenue: 800,
  },

  {
    sale_date: "2024-03-05",

    order_count: 1,

    paid_order_count: 1,

    paid_revenue: 500,
  },
]

describe("aggregateSalesPeriods", () => {
  it("rolls recorded daily rows into months and fills empty months", () => {
    expect(
      aggregateSalesPeriods(dailySales, "month", "2024-01-01", "2024-03-31"),
    ).toEqual([
      {
        key: "2024-01",

        label: "Jan 2024",

        orderCount: 5,

        paidOrders: 3,

        paidRevenue: 2000,
      },

      {
        key: "2024-02",

        label: "Feb 2024",

        orderCount: 0,

        paidOrders: 0,

        paidRevenue: 0,
      },

      {
        key: "2024-03",

        label: "Mar 2024",

        orderCount: 1,

        paidOrders: 1,

        paidRevenue: 500,
      },
    ])
  })

  it("supports quarter and year roll-ups", () => {
    expect(
      aggregateSalesPeriods(dailySales, "quarter", "2024-01-01", "2024-12-31"),
    ).toEqual([
      {
        key: "2024-Q1",

        label: "Q1 2024",

        orderCount: 6,

        paidOrders: 4,

        paidRevenue: 2500,
      },

      {
        key: "2024-Q2",

        label: "Q2 2024",

        orderCount: 0,

        paidOrders: 0,

        paidRevenue: 0,
      },

      {
        key: "2024-Q3",

        label: "Q3 2024",

        orderCount: 0,

        paidOrders: 0,

        paidRevenue: 0,
      },

      {
        key: "2024-Q4",

        label: "Q4 2024",

        orderCount: 0,

        paidOrders: 0,

        paidRevenue: 0,
      },
    ])

    expect(
      aggregateSalesPeriods(dailySales, "year", "2024-01-01", "2025-12-31"),
    ).toHaveLength(2)
  })

  it("returns no periods for invalid or reversed date ranges", () => {
    expect(aggregateSalesPeriods([], "month")).toEqual([])

    expect(
      aggregateSalesPeriods(dailySales, "day", "2024-03-01", "2024-01-01"),
    ).toEqual([])

    expect(
      aggregateSalesPeriods(dailySales, "day", "2024-02-31", "2024-03-01"),
    ).toEqual([])
  })

  it("provides dimensions for selectable order and revenue measures", () => {
    const [period] = aggregateSalesPeriods(
      dailySales,

      "month",

      "2024-01-01",

      "2024-01-31",
    )

    expect(salesMetricValue(period, "paid_revenue")).toBe(2000)

    expect(salesMetricValue(period, "paid_orders")).toBe(3)

    expect(salesMetricValue(period, "all_orders")).toBe(5)
  })
})

describe("summarizeSalesPeriods", () => {
  it("returns paid-sales KPIs and latest-period comparison", () => {
    const periods = aggregateSalesPeriods(
      dailySales,

      "month",

      "2024-01-01",

      "2024-03-31",
    )

    expect(summarizeSalesPeriods(periods)).toEqual({
      totalOrders: 6,

      totalPaidOrders: 4,

      totalPaidRevenue: 2500,

      paidOrderShare: 4 / 6,

      averageOrderValue: 625,

      strongestPeriod: {
        key: "2024-01",

        label: "Jan 2024",

        orderCount: 5,

        paidOrders: 3,

        paidRevenue: 2000,
      },

      strongestPeriodRevenueShare: 0.8,

      latestPeriod: {
        key: "2024-03",

        label: "Mar 2024",

        orderCount: 1,

        paidOrders: 1,

        paidRevenue: 500,
      },

      previousPeriod: {
        key: "2024-02",

        label: "Feb 2024",

        orderCount: 0,

        paidOrders: 0,

        paidRevenue: 0,
      },

      revenueChange: 500,

      revenueChangePercent: null,
    })
  })

  it("does not claim a percentage change from a zero-revenue baseline", () => {
    const periods = aggregateSalesPeriods(
      [
        {
          sale_date: "2024-01-15",

          order_count: 0,

          paid_order_count: 0,

          paid_revenue: 0,
        },

        {
          sale_date: "2024-02-15",

          order_count: 1,

          paid_order_count: 1,

          paid_revenue: 300,
        },
      ],

      "month",

      "2024-01-01",

      "2024-02-29",
    )

    expect(summarizeSalesPeriods(periods).revenueChange).toBe(300)

    expect(summarizeSalesPeriods(periods).revenueChangePercent).toBeNull()
  })
})

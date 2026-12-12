export type DailySalesRecord = {
  sale_date: string

  paid_order_count: number

  paid_revenue: number
}

export type MonthlySalesRecord = {
  month: string

  paidOrders: number

  paidRevenue: number
}

export function aggregateMonthlySales(
  rows: DailySalesRecord[],

  from = "",

  to = "",
): MonthlySalesRecord[] {
  const sortedMonths = rows

    .map((row) => row.sale_date.slice(0, 7))

    .filter((month) => /^\d{4}-\d{2}$/.test(month))

    .sort()

  const firstMonth = (from || sortedMonths[0])?.slice(0, 7)

  const lastMonth = (to || sortedMonths[sortedMonths.length - 1])?.slice(0, 7)

  if (
    !firstMonth ||
    !lastMonth ||
    !/^\d{4}-\d{2}$/.test(firstMonth) ||
    !/^\d{4}-\d{2}$/.test(lastMonth) ||
    firstMonth > lastMonth
  ) {
    return []
  }

  const totals = new Map<string, MonthlySalesRecord>()

  const [startYear, startMonth] = firstMonth.split("-").map(Number)

  const [endYear, endMonth] = lastMonth.split("-").map(Number)

  const cursor = new Date(Date.UTC(startYear, startMonth - 1, 1))

  const end = new Date(Date.UTC(endYear, endMonth - 1, 1))

  while (cursor <= end) {
    const month = cursor.toISOString().slice(0, 7)

    totals.set(month, { month, paidOrders: 0, paidRevenue: 0 })

    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }

  for (const row of rows) {
    const month = row.sale_date.slice(0, 7)

    const total = totals.get(month)

    if (!total) continue

    total.paidOrders += Number(row.paid_order_count ?? 0)

    total.paidRevenue += Number(row.paid_revenue ?? 0)
  }

  return [...totals.values()]
}

export function summarizeMonthlySales(months: MonthlySalesRecord[]) {
  const totalPaidOrders = months.reduce(
    (total, month) => total + month.paidOrders,

    0,
  )

  const totalPaidRevenue = months.reduce(
    (total, month) => total + month.paidRevenue,

    0,
  )

  const strongestMonth = months.reduce<MonthlySalesRecord | null>(
    (strongest, month) =>
      month.paidRevenue > (strongest?.paidRevenue ?? 0) ? month : strongest,

    null,
  )

  return {
    totalPaidOrders,

    totalPaidRevenue,

    averageOrderValue:
      totalPaidOrders > 0 ? totalPaidRevenue / totalPaidOrders : 0,

    strongestMonth:
      strongestMonth && strongestMonth.paidRevenue > 0 ? strongestMonth : null,

    strongestMonthRevenueShare:
      strongestMonth && totalPaidRevenue > 0
        ? strongestMonth.paidRevenue / totalPaidRevenue
        : 0,
  }
}

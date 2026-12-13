export type DailySalesRecord = {
  sale_date: string
  order_count: number
  paid_order_count: number
  paid_revenue: number
}

export type SalesTimeGrain = "day" | "month" | "quarter" | "year"
export type SalesMetric = "paid_revenue" | "paid_orders" | "all_orders"

export type SalesPeriodRecord = {
  key: string
  label: string
  orderCount: number
  paidOrders: number
  paidRevenue: number
}

function periodKey(date: string, grain: SalesTimeGrain) {
  const [yearText, monthText, dayText] = date.split("-")
  const year = Number(yearText)
  const month = Number(monthText)
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    return null
  }

  if (grain === "year") return String(year)
  if (grain === "quarter") return `${year}-Q${Math.ceil(month / 3)}`
  if (grain === "month") return `${yearText}-${monthText}`
  if (
    !Number.isInteger(Number(dayText)) ||
    Number(dayText) < 1 ||
    Number(dayText) > 31
  ) {
    return null
  }
  return date
}

function periodLabel(key: string, grain: SalesTimeGrain) {
  if (grain === "year") return key
  if (grain === "quarter") {
    const [year, quarter] = key.split("-")
    return `${quarter} ${year}`
  }
  const [yearText, monthText] = key.split("-")
  const year = Number(yearText)
  const month = Number(monthText)
  if (grain === "day") {
    return new Date(`${key}T00:00:00.000Z`).toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    })
  }
  return `${new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-PH", {
    month: "short",
    timeZone: "UTC",
  })} ${year}`
}

function enumeratePeriods(
  from: string,
  to: string,
  grain: SalesTimeGrain,
): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return []
  }
  const cursor = new Date(`${from}T00:00:00.000Z`)
  const end = new Date(`${to}T00:00:00.000Z`)
  if (
    !Number.isFinite(cursor.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    cursor.toISOString().slice(0, 10) !== from ||
    end.toISOString().slice(0, 10) !== to ||
    cursor > end
  ) {
    return []
  }

  if (grain !== "day") cursor.setUTCDate(1)
  if (grain === "quarter") {
    cursor.setUTCMonth(Math.floor(cursor.getUTCMonth() / 3) * 3)
  } else if (grain === "year") {
    cursor.setUTCMonth(0)
  }

  const periods: string[] = []
  const seen = new Set<string>()
  while (cursor <= end) {
    const date = cursor.toISOString().slice(0, 10)
    const key = periodKey(date, grain)
    if (key && !seen.has(key)) {
      periods.push(key)
      seen.add(key)
    }

    if (grain === "day") cursor.setUTCDate(cursor.getUTCDate() + 1)
    else if (grain === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    else if (grain === "quarter") cursor.setUTCMonth(cursor.getUTCMonth() + 3)
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1)
  }
  return periods
}

export function aggregateSalesPeriods(
  rows: DailySalesRecord[],
  grain: SalesTimeGrain,
  from = "",
  to = "",
): SalesPeriodRecord[] {
  const datedRows = rows
    .map((row) => ({ row, key: periodKey(row.sale_date, grain) }))
    .filter(
      (entry): entry is { row: DailySalesRecord; key: string } =>
        entry.key !== null,
    )
    .sort((left, right) =>
      left.row.sale_date.localeCompare(right.row.sale_date),
    )

  const firstDate = from || datedRows[0]?.row.sale_date || ""
  const lastDate = to || datedRows[datedRows.length - 1]?.row.sale_date || ""
  const totals = new Map<string, SalesPeriodRecord>()
  for (const key of enumeratePeriods(firstDate, lastDate, grain)) {
    totals.set(key, {
      key,
      label: periodLabel(key, grain),
      orderCount: 0,
      paidOrders: 0,
      paidRevenue: 0,
    })
  }

  for (const row of rows) {
    const key = periodKey(row.sale_date, grain)
    if (!key) continue
    const total = totals.get(key)
    if (!total) continue
    total.orderCount += Number(row.order_count ?? 0)
    total.paidOrders += Number(row.paid_order_count ?? 0)
    total.paidRevenue += Number(row.paid_revenue ?? 0)
  }

  return [...totals.values()]
}

export function summarizeSalesPeriods(periods: SalesPeriodRecord[]) {
  const totalOrders = periods.reduce(
    (total, period) => total + period.orderCount,
    0,
  )
  const totalPaidOrders = periods.reduce(
    (total, period) => total + period.paidOrders,
    0,
  )
  const totalPaidRevenue = periods.reduce(
    (total, period) => total + period.paidRevenue,
    0,
  )
  const strongestPeriod = periods.reduce<SalesPeriodRecord | null>(
    (strongest, period) =>
      period.paidRevenue > (strongest?.paidRevenue ?? 0) ? period : strongest,
    null,
  )
  const latestPeriod = periods.at(-1) ?? null
  const previousPeriod = periods.at(-2) ?? null
  const revenueChange =
    latestPeriod && previousPeriod
      ? latestPeriod.paidRevenue - previousPeriod.paidRevenue
      : null

  return {
    totalOrders,
    totalPaidOrders,
    totalPaidRevenue,
    paidOrderShare: totalOrders > 0 ? totalPaidOrders / totalOrders : 0,
    averageOrderValue:
      totalPaidOrders > 0 ? totalPaidRevenue / totalPaidOrders : 0,
    strongestPeriod:
      strongestPeriod && strongestPeriod.paidRevenue > 0
        ? strongestPeriod
        : null,
    strongestPeriodRevenueShare:
      strongestPeriod && totalPaidRevenue > 0
        ? strongestPeriod.paidRevenue / totalPaidRevenue
        : 0,
    latestPeriod,
    previousPeriod,
    revenueChange,
    revenueChangePercent:
      revenueChange !== null && previousPeriod && previousPeriod.paidRevenue > 0
        ? revenueChange / previousPeriod.paidRevenue
        : null,
  }
}

export function salesMetricValue(
  period: SalesPeriodRecord,
  metric: SalesMetric,
) {
  if (metric === "paid_orders") return period.paidOrders
  if (metric === "all_orders") return period.orderCount
  return period.paidRevenue
}

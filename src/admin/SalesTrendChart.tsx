import { useEffect, useMemo, useState } from "react"

import type { PointerEvent } from "react"

import {
  salesMetricValue,
  type SalesMetric,
  type SalesPeriodRecord,
} from "./salesAnalytics"

const WIDTH = 1000

const HEIGHT = 300

const LEFT = 76

const RIGHT = 980

const TOP = 18

const BOTTOM = 242

function formatValue(value: number, metric: SalesMetric) {
  if (metric === "paid_revenue") {
    return new Intl.NumberFormat(undefined, {
      style: "currency",

      currency: "PHP",

      maximumFractionDigits: 0,
    }).format(value)
  }

  return value.toLocaleString()
}

function formatAxisValue(value: number, metric: SalesMetric) {
  if (metric !== "paid_revenue") return Math.round(value).toLocaleString()

  return new Intl.NumberFormat(undefined, {
    style: "currency",

    currency: "PHP",

    notation: "compact",

    maximumFractionDigits: 1,
  }).format(value)
}

export default function SalesTrendChart({
  periods,

  metric,

  metricLabel,
}: {
  periods: SalesPeriodRecord[]

  metric: SalesMetric

  metricLabel: string
}) {
  const [selectedIndex, setSelectedIndex] = useState(0)

  const values = useMemo(
    () => periods.map((period) => salesMetricValue(period, metric)),

    [periods, metric],
  )

  const maxValue = Math.max(1, ...values)

  const points = useMemo(
    () =>
      values.map((value, index) => ({
        x:
          LEFT +
          (periods.length < 2
            ? 0
            : (index / (periods.length - 1)) * (RIGHT - LEFT)),

        y: BOTTOM - (value / maxValue) * (BOTTOM - TOP),
      })),

    [maxValue, periods.length, values],
  )

  const selectedPeriod = periods[selectedIndex]

  const selectedPoint = points[selectedIndex]

  useEffect(() => {
    setSelectedIndex((index) =>
      Math.min(index, Math.max(0, periods.length - 1)),
    )
  }, [periods.length])

  if (!periods.length) return null

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()

    if (!bounds.width || periods.length < 2) return

    const chartX = ((event.clientX - bounds.left) / bounds.width) * WIDTH

    const position = (chartX - LEFT) / (RIGHT - LEFT)

    setSelectedIndex(
      Math.round(Math.max(0, Math.min(1, position)) * (periods.length - 1)),
    )
  }

  const line = points.map(({ x, y }) => `${x},${y}`).join(" ")

  const labelIndexes = new Set(
    Array.from({ length: Math.min(6, periods.length) }, (_, index) =>
      Math.round(
        (index / Math.max(1, Math.min(6, periods.length) - 1)) *
          (periods.length - 1),
      ),
    ),
  )

  return (
    <div className="mt-5 border border-black/10 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-bold uppercase">
            {metricLabel} over time
          </h3>
          <p className="mt-1 font-mono text-[0.65rem] text-black/50">
            Hover the plot or use the period selector for exact values.
          </p>
        </div>
        <div className="text-right">
          <p className="font-mono text-[0.6rem] uppercase text-black/45">
            Selected period
          </p>
          <p className="font-display text-lg font-bold">
            {selectedPeriod.label}
          </p>
        </div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`${metricLabel} trend from ${periods[0].label} through ${periods[periods.length - 1].label}`}
          className="h-64 min-w-[700px] w-full touch-pan-x"
          preserveAspectRatio="none"
          onPointerMove={handlePointerMove}
        >
          {[0, 1, 2, 3].map((step) => {
            const ratio = step / 3

            const y = BOTTOM - ratio * (BOTTOM - TOP)

            const value = maxValue * ratio

            return (
              <g key={step}>
                <line
                  x1={LEFT}
                  x2={RIGHT}
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity="0.13"
                />
                <text
                  x={LEFT - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="currentColor"
                  fillOpacity="0.56"
                  fontSize="12"
                  fontFamily="monospace"
                >
                  {formatAxisValue(value, metric)}
                </text>
              </g>
            )
          })}
          <polyline
            points={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          {selectedPoint && (
            <g pointerEvents="none">
              <line
                x1={selectedPoint.x}
                x2={selectedPoint.x}
                y1={TOP}
                y2={BOTTOM}
                stroke="currentColor"
                strokeDasharray="4 4"
                strokeOpacity="0.45"
              />
              <circle
                cx={selectedPoint.x}
                cy={selectedPoint.y}
                r="7"
                fill="white"
                stroke="currentColor"
                strokeWidth="3"
              />
            </g>
          )}
          {[...labelIndexes].map((index) => (
            <text
              key={periods[index].key}
              x={points[index].x}
              y={HEIGHT - 14}
              textAnchor={
                index === 0
                  ? "start"
                  : index === periods.length - 1
                    ? "end"
                    : "middle"
              }
              fill="currentColor"
              fillOpacity="0.56"
              fontSize="12"
              fontFamily="monospace"
            >
              {periods[index].label}
            </text>
          ))}
          <rect
            x={LEFT}
            y={TOP}
            width={RIGHT - LEFT}
            height={BOTTOM - TOP}
            fill="transparent"
            pointerEvents="all"
          />
        </svg>
      </div>

      <input
        type="range"
        min={0}
        max={periods.length - 1}
        value={selectedIndex}
        onChange={(event) => setSelectedIndex(Number(event.target.value))}
        aria-label="Select a historical reporting period"
        className="mt-2 w-full accent-black"
      />

      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-black/10 pt-3 sm:grid-cols-4">
        <p className="font-mono text-xs">
          <span className="block text-[0.6rem] uppercase text-black/45">
            {metricLabel}
          </span>
          <strong className="mt-1 block">
            {formatValue(values[selectedIndex], metric)}
          </strong>
        </p>
        <p className="font-mono text-xs">
          <span className="block text-[0.6rem] uppercase text-black/45">
            All orders
          </span>
          <strong className="mt-1 block">
            {selectedPeriod.orderCount.toLocaleString()}
          </strong>
        </p>
        <p className="font-mono text-xs">
          <span className="block text-[0.6rem] uppercase text-black/45">
            Paid orders
          </span>
          <strong className="mt-1 block">
            {selectedPeriod.paidOrders.toLocaleString()}
          </strong>
        </p>
        <p className="font-mono text-xs">
          <span className="block text-[0.6rem] uppercase text-black/45">
            Paid revenue
          </span>
          <strong className="mt-1 block">
            {formatValue(selectedPeriod.paidRevenue, "paid_revenue")}
          </strong>
        </p>
      </div>
      <p className="sr-only" aria-live="polite">
        {selectedPeriod.label}: {metricLabel}{" "}
        {formatValue(values[selectedIndex], metric)},
        {` ${selectedPeriod.paidOrders} paid orders and ${formatValue(selectedPeriod.paidRevenue, "paid_revenue")} paid revenue.`}
      </p>
    </div>
  )
}

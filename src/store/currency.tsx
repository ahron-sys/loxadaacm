import { createContext, useContext, useState, type ReactNode } from "react"
import { readStorage, writeStorage } from "../utils/storage"

export type Currency = "PHP" | "USD" | "JPY" | "EUR" | "GBP"

const RATES: Record<Currency, number> = {
  PHP: 58,
  USD: 1,
  JPY: 148,
  EUR: 0.92,
  GBP: 0.79,
}
const SYMBOLS: Record<Currency, string> = {
  PHP: "₱",
  USD: "$",
  JPY: "¥",
  EUR: "€",
  GBP: "£",
}

export function formatCurrencyAmount(usd: number, currency: Currency): string {
  const value = usd * RATES[currency]
  if (currency === "JPY" || currency === "PHP") {
    return `${SYMBOLS[currency]}${Math.round(value).toLocaleString("en-PH")}`
  }
  return `${SYMBOLS[currency]}${value.toFixed(2)}`
}

interface CurrencyContextValue {
  currency: Currency
  setCurrency: (c: Currency) => void
  format: (usd: number) => string
  symbol: string
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null)

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<Currency>(() => {
    const savedCurrency = readStorage("kw_currency")
    return savedCurrency && savedCurrency in RATES
      ? savedCurrency as Currency
      : "PHP"
  })

  const setCurrency = (c: Currency) => {
    setCurrencyState(c)
    writeStorage("kw_currency", c)
  }

  const format = (usd: number) => formatCurrencyAmount(usd, currency)

  return (
    <CurrencyContext.Provider
      value={{ currency, setCurrency, format, symbol: SYMBOLS[currency] }}
    >
      {children}
    </CurrencyContext.Provider>
  )
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext)
  if (!ctx) throw new Error("useCurrency must be inside CurrencyProvider")
  return ctx
}

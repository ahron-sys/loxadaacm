import { createContext, useContext, type ReactNode } from "react"

export function formatCurrencyAmount(amountInPhp: number): string {
  return `₱${Math.round(amountInPhp).toLocaleString("en-PH")}`
}

interface CurrencyContextValue {
  format: (amountInPhp: number) => string
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null)

const CURRENCY_CONTEXT_VALUE: CurrencyContextValue = {
  format: formatCurrencyAmount,
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  return (
    <CurrencyContext.Provider value={CURRENCY_CONTEXT_VALUE}>
      {children}
    </CurrencyContext.Provider>
  )
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext)
  if (!ctx) throw new Error("useCurrency must be inside CurrencyProvider")
  return ctx
}

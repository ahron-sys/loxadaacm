import {
  createContext,
  useContext,
  useCallback,
  useState,
  useEffect,
  type ReactNode,
} from "react"
import { readStorage, writeStorage } from "../utils/storage"

export type Theme = "light" | "dark"

interface ThemeContextValue {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggle: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function applyThemeClass(theme: Theme) {
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", theme === "dark")
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    const storedTheme = readStorage("kw_theme")
    const initialTheme = storedTheme === "dark" ? "dark" : "light"
    applyThemeClass(initialTheme)
    return initialTheme
  })

  const setTheme = useCallback((nextTheme: Theme) => {
    applyThemeClass(nextTheme)
    setThemeState(nextTheme)
  }, [])

  useEffect(() => {
    writeStorage("kw_theme", theme)
  }, [theme])

  const toggle = useCallback(() => {
    setTheme(theme === "light" ? "dark" : "light")
  }, [setTheme, theme])

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggle }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error("useTheme must be inside ThemeProvider")
  return ctx
}

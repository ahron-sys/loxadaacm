import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"

import type { User } from "@supabase/supabase-js"

import CustomerAuthModal from "../components/CustomerAuthModal"

import {
  readProfile,
  type ProfileCurrency,
  type ProfileTheme,
} from "../lib/profiles"

import { getSupabaseClient, supabase } from "../lib/supabase"
import { removeStorage } from "../utils/storage"
import { useCurrency } from "./currency"
import { useTheme } from "./theme"

export interface Customer {
  id: string

  name: string

  email: string
}

export type AuthMode = "signin" | "register"

interface CustomerAuthContextValue {
  customer: Customer | null

  isAuthenticated: boolean

  authLoading: boolean

  authError: string | null

  openAuth: (mode?: AuthMode, onSuccess?: (customer: Customer) => void) => void

  closeAuth: () => void

  signIn: (email: string, password: string) => Promise<void>

  signUp: (name: string, email: string, password: string) => Promise<void>

  signOut: () => Promise<void>

  updateCustomerName: (name: string) => void
}

const CustomerAuthContext = createContext<CustomerAuthContextValue | null>(null)

interface CustomerSession {
  customer: Customer
  preferredTheme: ProfileTheme | null
  preferredCurrency: ProfileCurrency | null
}

function messageFromError(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Authentication failed. Try again."
}

async function customerFromUser(user: User): Promise<CustomerSession> {
  const client = getSupabaseClient()

  const { data: profileData, error } = await client

    .from("profiles")

    .select("full_name, role, preferred_theme, preferred_currency")

    .eq("id", user.id)

    .maybeSingle()

  if (error) throw error

  const profile = readProfile(profileData)

  const email = user.email ?? ""

  const metadataName =
    typeof user.user_metadata.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : ""

  return {
    customer: {
      id: user.id,
      name:
        profile?.full_name.trim() ||
        metadataName ||
        email.split("@")[0] ||
        "LOXADA Member",

      email,
    },
    preferredTheme: profile?.preferred_theme ?? null,
    preferredCurrency: profile?.preferred_currency ?? null,
  }
}

export function CustomerAuthProvider({ children }: { children: ReactNode }) {
  const { setCurrency } = useCurrency()
  const { setTheme } = useTheme()
  const [customer, setCustomer] = useState<Customer | null>(null)

  const [isOpen, setIsOpen] = useState(false)

  const [mode, setMode] = useState<AuthMode>("signin")

  const [authLoading, setAuthLoading] = useState(true)

  const [authError, setAuthError] = useState<string | null>(null)

  const continuationRef = useRef<((customer: Customer) => void) | null>(null)

  const applyPreferences = useCallback(
    (session: CustomerSession) => {
      if (session.preferredTheme) setTheme(session.preferredTheme)
      if (session.preferredCurrency) setCurrency(session.preferredCurrency)
    },
    [setCurrency, setTheme],
  )

  const completeAuthentication = useCallback(
    async (user: User) => {
      const session = await customerFromUser(user)

      setCustomer(session.customer)
      applyPreferences(session)

      setIsOpen(false)

      const continuation = continuationRef.current

      continuationRef.current = null

      continuation?.(session.customer)
    },
    [applyPreferences],
  )

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false)

      setAuthError(
        "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.",
      )

      return
    }

    let active = true

    const applySession = async (session: { user: User } | null) => {
      if (!session) {
        if (active) {
          setCustomer(null)

          setAuthLoading(false)
        }

        return
      }

      try {
        const account = await customerFromUser(session.user)

        if (active) {
          setCustomer(account.customer)
          applyPreferences(account)

          setAuthError(null)

          setAuthLoading(false)
        }
      } catch (error) {
        if (active) {
          setCustomer(null)

          setAuthError(messageFromError(error))

          setAuthLoading(false)
        }
      }
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => {
        void applySession(session)
      }, 0)
    })

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return

      if (error) {
        setAuthError(messageFromError(error))

        setAuthLoading(false)

        return
      }

      void applySession(data.session)
    })

    return () => {
      active = false

      subscription.unsubscribe()
    }
  }, [applyPreferences])

  const openAuth = useCallback(
    (
      nextMode: AuthMode = "signin",
      onSuccess?: (customer: Customer) => void,
    ) => {
      setMode(nextMode)

      setAuthError(null)

      continuationRef.current = onSuccess ?? null

      setIsOpen(true)
    },
    [],
  )

  const closeAuth = useCallback(() => {
    setIsOpen(false)

    setAuthError(null)

    continuationRef.current = null
  }, [])

  const signIn = useCallback(
    async (email: string, password: string) => {
      setAuthLoading(true)

      setAuthError(null)

      try {
        const client = getSupabaseClient()

        const { data, error } = await client.auth.signInWithPassword({
          email: email.trim().toLowerCase(),

          password,
        })

        if (error) throw error

        if (!data.user)
          throw new Error("Supabase did not return a signed-in user.")

        await completeAuthentication(data.user)
      } catch (error) {
        const message = messageFromError(error)

        setAuthError(message)

        throw new Error(message)
      } finally {
        setAuthLoading(false)
      }
    },
    [completeAuthentication],
  )

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      setAuthLoading(true)

      setAuthError(null)

      try {
        const client = getSupabaseClient()

        const { data, error } = await client.auth.signUp({
          email: email.trim().toLowerCase(),

          password,

          options: {
            data: { full_name: name.trim() },

            emailRedirectTo: window.location.origin,
          },
        })

        if (error) throw error

        if (!data.user || !data.session) {
          throw new Error(
            "Supabase did not start a sign-in session. Try again or sign in if this email is already registered.",
          )
        }

        await completeAuthentication(data.user)
      } catch (error) {
        const message = messageFromError(error)

        setAuthError(message)

        throw new Error(message)
      } finally {
        setAuthLoading(false)
      }
    },
    [completeAuthentication],
  )

  const signOut = useCallback(async () => {
    const { error } = await getSupabaseClient().auth.signOut()

    if (error) throw error

    setCustomer(null)
    setAuthError(null)
    setIsOpen(false)
    continuationRef.current = null
    setTheme("light")
    setCurrency("PHP")
    removeStorage("kw_cart")
    removeStorage("kw_wishlist")
    removeStorage("loxada_checkout_draft")
    window.dispatchEvent(new Event("loxada:customer-session-reset"))
  }, [setCurrency, setTheme])

  const updateCustomerName = useCallback((name: string) => {
    setCustomer((current) => (current ? { ...current, name } : current))
  }, [])

  return (
    <CustomerAuthContext.Provider
      value={{
        customer,

        isAuthenticated: Boolean(customer),

        authLoading,

        authError,

        openAuth,

        closeAuth,

        signIn,

        signUp,

        signOut,

        updateCustomerName,
      }}
    >
      {children}
      {isOpen && <CustomerAuthModal initialMode={mode} />}
    </CustomerAuthContext.Provider>
  )
}

export function useCustomerAuth() {
  const context = useContext(CustomerAuthContext)

  if (!context)
    throw new Error("useCustomerAuth must be inside CustomerAuthProvider")

  return context
}

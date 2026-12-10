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

import { readProfile } from "../lib/profiles"

import { getSupabaseClient, supabase } from "../lib/supabase"

export interface Customer {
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

  signUp: (name: string, email: string, password: string) => Promise<boolean>

  signOut: () => Promise<void>
}

const CustomerAuthContext = createContext<CustomerAuthContextValue | null>(null)

function messageFromError(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Authentication failed. Try again."
}

async function customerFromUser(user: User): Promise<Customer> {
  const client = getSupabaseClient()

  const { data: profileData, error } = await client

    .from("profiles")

    .select("full_name, role")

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
    name:
      profile?.full_name.trim() ||
      metadataName ||
      email.split("@")[0] ||
      "LOXADA Member",

    email,
  }
}

export function CustomerAuthProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null)

  const [isOpen, setIsOpen] = useState(false)

  const [mode, setMode] = useState<AuthMode>("signin")

  const [authLoading, setAuthLoading] = useState(true)

  const [authError, setAuthError] = useState<string | null>(null)

  const continuationRef = useRef<((customer: Customer) => void) | null>(null)

  const completeAuthentication = useCallback(async (user: User) => {
    const nextCustomer = await customerFromUser(user)

    setCustomer(nextCustomer)

    setIsOpen(false)

    const continuation = continuationRef.current

    continuationRef.current = null

    continuation?.(nextCustomer)
  }, [])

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
        const nextCustomer = await customerFromUser(session.user)

        if (active) {
          setCustomer(nextCustomer)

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
  }, [])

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

        if (data.session && data.user) {
          await completeAuthentication(data.user)

          return true
        }

        return false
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

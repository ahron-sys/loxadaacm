import { useEffect, useState, type FormEvent } from "react"

import { Link, useLocation } from "react-router"

import useDocumentMetadata from "../hooks/useDocumentMetadata"

import { getSupabaseClient } from "../lib/supabase"
import PasswordInput from "../components/PasswordInput"

export default function PasswordReset() {
  useDocumentMetadata()
  const location = useLocation()
  const isInvite = new URLSearchParams(location.search).get("flow") === "invite"

  const [checking, setChecking] = useState(true)

  const [hasSession, setHasSession] = useState(false)

  const [password, setPassword] = useState("")

  const [confirmPassword, setConfirmPassword] = useState("")

  const [saving, setSaving] = useState(false)

  const [error, setError] = useState("")

  const [complete, setComplete] = useState(false)

  useEffect(() => {
    let active = true

    let subscription: { unsubscribe: () => void } | undefined

    const checkSession = async () => {
      try {
        const client = getSupabaseClient()

        const {
          data: { subscription: authSubscription },
        } = client.auth.onAuthStateChange((_event, session) => {
          if (active) {
            setHasSession(Boolean(session))

            setChecking(false)
          }
        })

        subscription = authSubscription

        const {
          data: { session },

          error: sessionError,
        } = await client.auth.getSession()

        if (sessionError) throw sessionError

        if (active) setHasSession(Boolean(session))
      } catch (sessionError) {
        if (active) {
          setError(
            sessionError instanceof Error
              ? sessionError.message
              : "Unable to verify the reset link.",
          )
        }
      } finally {
        if (active) setChecking(false)
      }
    }

    void checkSession()

    return () => {
      active = false

      subscription?.unsubscribe()
    }
  }, [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setError("")

    if (password.length < 8) {
      setError("Use a password with at least 8 characters.")

      return
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.")

      return
    }

    setSaving(true)

    try {
      const { error: updateError } = await getSupabaseClient().auth.updateUser({
        password,
      })

      if (updateError) throw updateError

      setComplete(true)

      setPassword("")

      setConfirmPassword("")
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update the password. Request a new reset link.",
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f2f1ed] px-5 py-12 text-[#111]">
      <section className="w-full max-w-lg border border-black/15 bg-white/45 p-6 sm:p-9">
        <Link
          to="/"
          className="font-display text-lg font-black uppercase tracking-[0.16em]"
        >
          LOXADA <span className="text-black/35">A.C.M.</span>
        </Link>

        <div className="mt-10">
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-black/45">
            Account security
          </p>
          <h1 className="mt-2 font-display text-4xl font-black uppercase">
            {isInvite ? "Set password" : "Reset password"}
          </h1>

          {checking ? (
            <p role="status" className="mt-5 font-mono text-xs text-black/55">
              Verifying reset link…
            </p>
          ) : error && !hasSession ? (
            <>
              <p role="alert" className="mt-5 text-sm leading-6 text-red-800">
                {error}
              </p>
              <p className="mt-3 text-sm leading-6 text-black/55">
                The link may have expired. Request a new one from the sign-in
                page.
              </p>
              <div className="mt-5 flex flex-wrap gap-4 font-mono text-xs uppercase tracking-wider">
                <Link to="/account" className="underline underline-offset-4">
                  Customer account
                </Link>
                <Link
                  to="/admin/login"
                  className="underline underline-offset-4"
                >
                  Manager sign in
                </Link>
              </div>
            </>
          ) : complete ? (
            <div className="mt-5">
              <p role="status" className="text-sm leading-6">
                Your password has been updated.
              </p>
              <div className="mt-5 flex flex-wrap gap-4 font-mono text-xs uppercase tracking-wider">
                <Link to="/" className="underline underline-offset-4">
                  Continue to store
                </Link>
                <Link
                  to="/admin/login"
                  className="underline underline-offset-4"
                >
                  Manager sign in
                </Link>
              </div>
            </div>
          ) : !hasSession ? (
            <>
              <p role="alert" className="mt-5 text-sm leading-6 text-red-800">
                {error || "This password reset link is invalid or has expired."}
              </p>
              <p className="mt-3 text-sm leading-6 text-black/55">
                Request a new reset link and open it from the same browser.
              </p>
              <div className="mt-5 flex flex-wrap gap-4 font-mono text-xs uppercase tracking-wider">
                <Link to="/account" className="underline underline-offset-4">
                  Customer account
                </Link>
                <Link
                  to="/admin/login"
                  className="underline underline-offset-4"
                >
                  Manager sign in
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm leading-6 text-black/55">
                {isInvite
                  ? "Choose a password for your manager account. Use at least 8 characters."
                  : "Choose a new password with at least 8 characters."}
              </p>
              <form onSubmit={submit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="mb-2 block font-mono text-[0.65rem] uppercase tracking-wider text-black/55"
                  >
                    New password
                  </label>
                  <PasswordInput
                    id="reset-new-password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full border border-black/20 bg-transparent px-4 py-3 font-mono text-sm outline-none focus:border-black focus-visible:ring-1 focus-visible:ring-black"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="mb-2 block font-mono text-[0.65rem] uppercase tracking-wider text-black/55"
                  >
                    Confirm new password
                  </label>
                  <PasswordInput
                    id="reset-confirm-password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="w-full border border-black/20 bg-transparent px-4 py-3 font-mono text-sm outline-none focus:border-black focus-visible:ring-1 focus-visible:ring-black"
                  />
                </div>
                {error && (
                  <p
                    role="alert"
                    className="border-l-2 border-red-700 px-4 py-3 font-mono text-xs text-red-800"
                  >
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full bg-black px-5 py-3 font-mono text-xs uppercase tracking-wider text-white transition-colors hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:cursor-wait disabled:opacity-50"
                >
                  {saving ? "Updating…" : "Update password"}
                </button>
              </form>
            </>
          )}
        </div>
      </section>
    </main>
  )
}

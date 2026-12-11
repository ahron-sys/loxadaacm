import { useState, type FormEvent } from "react"

import { getSupabaseClient } from "../lib/supabase"

export default function PasswordResetForm({
  initialEmail = "",

  onBack,

  dark = false,
}: {
  initialEmail?: string

  onBack: () => void

  dark?: boolean
}) {
  const [email, setEmail] = useState(initialEmail)

  const [submitting, setSubmitting] = useState(false)

  const [error, setError] = useState("")

  const [sent, setSent] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setSubmitting(true)

    setError("")

    setSent(false)

    try {
      const { error: resetError } =
        await getSupabaseClient().auth.resetPasswordForEmail(
          email.trim().toLowerCase(),

          {
            redirectTo: `${window.location.origin}/reset-password`,
          },
        )

      if (resetError) throw resetError

      setSent(true)
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to send the reset link. Try again.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  const labelClass = dark
    ? "text-[0.65rem] uppercase tracking-[0.2em] text-white/50"
    : "text-[0.65rem] uppercase tracking-widest text-site-muted"

  const inputClass = dark
    ? "w-full border border-white/20 bg-transparent px-4 py-3.5 font-mono text-sm text-white outline-none transition-colors focus:border-white focus-visible:ring-1 focus-visible:ring-white"
    : "w-full border border-site-border bg-transparent px-4 py-3.5 font-mono text-sm outline-none transition-colors focus:border-site-fg focus-visible:ring-1 focus-visible:ring-site-fg"

  return (
    <div>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className={`mb-2 block font-mono ${labelClass}`}>
            Email address
          </span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)

              setError("")

              setSent(false)
            }}
            className={inputClass}
            placeholder="you@example.com"
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className={
            dark
              ? "w-full bg-white px-6 py-4 font-display text-sm font-bold uppercase tracking-[0.18em] text-black transition-colors hover:bg-white/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-wait disabled:opacity-60"
              : "btn-primary w-full bg-site-fg py-4 font-display text-sm font-bold uppercase tracking-[0.18em] text-site-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-site-fg disabled:cursor-wait disabled:opacity-60"
          }
        >
          {submitting ? "Sending…" : "Send reset link"}
        </button>
      </form>

      {error && (
        <p
          role="alert"
          className={`mt-4 border-l-2 px-4 py-3 text-sm ${
            dark
              ? "border-red-300 bg-white/5 text-white/80"
              : "border-red-500 text-red-700"
          }`}
        >
          {error}
        </p>
      )}
      {sent && (
        <p
          role="status"
          className={`mt-4 border-l-2 px-4 py-3 text-sm ${
            dark ? "border-white text-white/80" : "border-site-fg text-site-fg"
          }`}
        >
          If an account exists for that email, a password reset link has been
          sent.
        </p>
      )}

      <button
        type="button"
        onClick={onBack}
        className={`mt-5 font-mono text-xs underline underline-offset-4 ${
          dark
            ? "text-white/55 transition-colors hover:text-white"
            : "text-site-muted transition-colors hover:text-site-fg"
        }`}
      >
        Back to sign in
      </button>
    </div>
  )
}

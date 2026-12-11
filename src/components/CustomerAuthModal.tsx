import { useEffect, useRef, useState, type FormEvent } from "react"
import { type AuthMode, useCustomerAuth } from "../store/customerAuth"
import PasswordInput from "./PasswordInput"
import PasswordResetForm from "./PasswordResetForm"

export default function CustomerAuthModal({
  initialMode,
}: {
  initialMode: AuthMode
}) {
  const { closeAuth, signIn, signUp, authLoading, authError } =
    useCustomerAuth()
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState("")
  const [resettingPassword, setResettingPassword] = useState(false)
  const dialogRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previouslyFocused = document.activeElement as HTMLElement | null
    document.body.style.overflow = "hidden"
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAuth()
      if (event.key === "Tab") {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        )
        if (!focusable?.length) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector<HTMLElement>("input, button")?.focus()
    })
    window.addEventListener("keydown", handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", handleKeyDown)
      previouslyFocused?.focus()
    }
  }, [closeAuth])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    setSubmitError("")

    try {
      if (mode === "register") {
        await signUp(name, email, password)
      } else {
        await signIn(email, password)
      }
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Authentication failed. Try again.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-auth-title"
    >
      <button
        className="absolute inset-0 cursor-default"
        onClick={closeAuth}
        aria-label="Close sign in"
      />
      <section
        ref={dialogRef}
        tabIndex={-1}
        className="auth-modal-in relative max-h-[95vh] w-full overflow-y-auto bg-site-bg text-site-fg outline-none sm:max-w-lg"
      >
        <div className="flex items-center justify-between border-b border-site-border px-5 py-4 sm:px-8">
          <span className="font-display text-xl font-black uppercase tracking-[0.16em]">
            LOXADA <span className="text-site-muted">A.C.M.</span>
          </span>
          <button
            onClick={closeAuth}
            className="flex h-9 w-9 items-center justify-center border border-site-border font-mono text-sm transition-colors hover:bg-site-fg hover:text-site-bg"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="p-5 sm:p-8">
          <div key={`intro-${mode}`} className="auth-copy-in">
            <p className="mb-2 font-mono text-[0.65rem] uppercase tracking-[0.25em] text-site-muted">
              Member access / 会員
            </p>
            <h2
              id="customer-auth-title"
              className="font-display text-5xl font-black uppercase leading-none"
            >
              {resettingPassword
                ? "Reset password."
                : mode === "signin"
                  ? "Welcome back."
                  : "Join the club."}
            </h2>
            <p className="mt-3 text-sm leading-6 text-site-muted">
              {resettingPassword
                ? "We’ll email you a secure link to choose a new password."
                : mode === "signin"
                  ? "Sign in to continue your order and keep your details together."
                  : "Create an account to check out faster and follow every order."}
            </p>
          </div>

          {!resettingPassword && (
            <div
              role="tablist"
              aria-label="Customer authentication"
              className="mt-7 grid grid-cols-2 border border-site-border"
            >
              {(["signin", "register"] as AuthMode[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab}
                  onClick={() => {
                    setMode(tab)
                    setSubmitError("")
                  }}
                  className={`interactive-highlight py-3 font-display text-xs font-bold uppercase tracking-[0.16em] transition-colors ${
                    mode === tab
                      ? "bg-site-fg text-site-bg"
                      : "text-site-muted hover:text-site-fg"
                  }`}
                >
                  {tab === "signin" ? "Sign in" : "Register"}
                </button>
              ))}
            </div>
          )}

          {resettingPassword ? (
            <div className="mt-6">
              <PasswordResetForm
                initialEmail={email}
                onBack={() => setResettingPassword(false)}
              />
            </div>
          ) : (
            <form
              key={mode}
              className="auth-form-in mt-6 space-y-4"
              onSubmit={submit}
            >
              {mode === "register" && (
                <label className="auth-field-in block">
                  <span className="mb-2 block font-mono text-[0.65rem] uppercase tracking-widest text-site-muted">
                    Full name
                  </span>
                  <input
                    required
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    className="w-full border border-site-border bg-transparent px-4 py-3.5 font-mono text-sm outline-none transition-colors focus:border-site-fg focus-visible:ring-1 focus-visible:ring-site-fg"
                    placeholder="Your name"
                  />
                </label>
              )}
              <label className="auth-field-in block">
                <span className="mb-2 block font-mono text-[0.65rem] uppercase tracking-widest text-site-muted">
                  Email address
                </span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  className="w-full border border-site-border bg-transparent px-4 py-3.5 font-mono text-sm outline-none transition-colors focus:border-site-fg"
                  placeholder="you@example.com"
                />
              </label>
              <div className="auth-field-in">
                <label
                  htmlFor="customer-auth-password"
                  className="mb-2 block font-mono text-[0.65rem] uppercase tracking-widest text-site-muted"
                >
                  Password
                </label>
                <PasswordInput
                  id="customer-auth-password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={
                    mode === "signin" ? "current-password" : "new-password"
                  }
                  className="w-full border border-site-border bg-transparent px-4 py-3.5 font-mono text-sm outline-none transition-colors focus:border-site-fg focus-visible:ring-1 focus-visible:ring-site-fg"
                  placeholder="6 characters minimum"
                />
              </div>

              {mode === "signin" && (
                <button
                  type="button"
                  onClick={() => {
                    setResettingPassword(true)
                    setSubmitError("")
                  }}
                  className="font-mono text-[0.65rem] text-site-muted underline underline-offset-4 transition-colors hover:text-site-fg"
                >
                  Forgot password?
                </button>
              )}

              {mode === "register" && (
                <div
                  className="auth-field-in flex items-center gap-1"
                  aria-label="Password strength"
                >
                  {[6, 9, 12].map((length) => (
                    <span
                      key={length}
                      className={`h-1 flex-1 transition-colors duration-300 ${
                        password.length >= length
                          ? "bg-site-fg"
                          : "bg-site-border"
                      }`}
                    />
                  ))}
                  <span className="ml-2 font-mono text-[0.6rem] uppercase text-site-muted">
                    {password.length >= 12
                      ? "Strong"
                      : password.length >= 9
                        ? "Good"
                        : "6+ chars"}
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || authLoading}
                className="auth-field-in btn-primary mt-2 w-full bg-site-fg py-4 font-display text-sm font-bold uppercase tracking-[0.18em] text-site-bg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-site-fg disabled:cursor-wait disabled:opacity-60"
              >
                {submitting || authLoading
                  ? "Please wait…"
                  : mode === "signin"
                    ? "Sign in & continue →"
                    : "Create account & continue →"}
              </button>
            </form>
          )}

          {!resettingPassword && (submitError || authError) && (
            <p
              role="alert"
              className="mt-4 border-l-2 border-red-500 px-4 py-3 text-sm text-red-700"
            >
              {submitError || authError}
            </p>
          )}
          <div className="mt-6 flex items-center justify-between border-t border-site-border pt-5">
            <p className="font-mono text-[0.6rem] uppercase tracking-wider text-site-muted">
              Protected account access
            </p>
            <button
              type="button"
              onClick={() => {
                closeAuth()
                window.location.assign("/admin/login")
              }}
              className="font-mono text-[0.6rem] uppercase tracking-wider text-site-muted underline underline-offset-4 transition-colors hover:text-site-fg"
            >
              Manager login
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

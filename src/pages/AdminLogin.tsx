import { useEffect, useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router"
import { isAdminAuthenticated } from "../admin/auth"
import { getSupabaseClient } from "../lib/supabase"
import { readProfile } from "../lib/profiles"
import useDocumentMetadata from "../hooks/useDocumentMetadata"
import PasswordInput from "../components/PasswordInput"
import PasswordResetForm from "../components/PasswordResetForm"

export default function AdminLogin() {
  useDocumentMetadata()
  const navigate = useNavigate()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [resettingPassword, setResettingPassword] = useState(false)

  useEffect(() => {
    let active = true

    const checkExistingSession = async () => {
      try {
        if (active && (await isAdminAuthenticated())) {
          navigate("/admin", { replace: true })
        }
      } catch (sessionError) {
        console.error(
          "Unable to verify the existing administrator session.",
          sessionError,
        )
        if (active) {
          setError(
            "We could not verify the current session. Please sign in again or refresh the page.",
          )
        }
      }
    }

    void checkExistingSession()
    return () => {
      active = false
    }
  }, [navigate])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    setError("")

    try {
      const client = getSupabaseClient()
      const { data, error: signInError } = await client.auth.signInWithPassword(
        {
          email: email.trim().toLowerCase(),
          password,
        },
      )
      if (signInError) throw signInError
      if (!data.user)
        throw new Error("Supabase did not return a signed-in user.")

      const { data: profileData, error: profileError } = await client
        .from("profiles")
        .select("full_name, role")
        .eq("id", data.user.id)
        .maybeSingle()

      if (profileError) {
        const { error: signOutError } = await client.auth.signOut()
        if (signOutError) throw signOutError
        throw profileError
      }

      const profile = readProfile(profileData)
      if (profile?.role !== "manager" && profile?.role !== "admin") {
        const { error: signOutError } = await client.auth.signOut()
        if (signOutError) throw signOutError
        setError("This account does not have administrator access.")
        return
      }

      navigate("/admin", { replace: true })
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Sign-in failed. Try again.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-black text-white grid lg:grid-cols-[minmax(0,1fr)_minmax(28rem,0.72fr)]">
      <section className="relative hidden lg:flex min-h-screen flex-col justify-between overflow-hidden border-r border-white/15 p-12 xl:p-16">
        <div className="absolute inset-0 opacity-40">
          <div className="absolute -left-24 top-24 h-96 w-96 rounded-full border border-white/20" />
          <div className="absolute -left-8 top-40 h-96 w-96 rounded-full border border-white/10" />
          <div className="absolute bottom-0 right-0 font-display text-[22rem] font-black leading-[0.7] text-white/[0.035] select-none">
            黒
          </div>
        </div>

        <Link
          to="/"
          className="relative font-display text-2xl font-black uppercase tracking-[0.18em]"
        >
          LOXADA <span className="text-white/35">A.C.M.</span>
        </Link>

        <div className="relative max-w-xl">
          <p className="mb-5 font-mono text-xs uppercase tracking-[0.32em] text-white/45">
            Operations interface / 01
          </p>
          <h1 className="font-display text-7xl font-black uppercase leading-[0.84] xl:text-8xl">
            Control
            <br />
            the drop.
          </h1>
          <p className="mt-8 max-w-md text-sm leading-7 text-white/50">
            A protected workspace for recorded orders and live catalog
            inventory.
          </p>
        </div>

        <p className="relative font-mono text-[0.65rem] uppercase tracking-[0.24em] text-white/30">
          Tokyo / 35.6762° N, 139.6503° E
        </p>
      </section>

      <section className="flex min-h-screen items-center px-5 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-14 flex items-center justify-between lg:hidden">
            <Link
              to="/"
              className="font-display text-xl font-black uppercase tracking-[0.18em]"
            >
              LOXADA <span className="text-white/35">A.C.M.</span>
            </Link>
            <span className="font-mono text-[0.65rem] uppercase tracking-widest text-white/35">
              Manager / 01
            </span>
          </div>

          <div className="mb-10">
            <p className="mb-3 font-mono text-xs uppercase tracking-[0.28em] text-white/40">
              Restricted access
            </p>
            <h2 className="font-display text-5xl font-black uppercase leading-none sm:text-6xl">
              {resettingPassword ? "Reset password" : "Manager login"}
            </h2>
            <p className="mt-4 text-sm text-white/45">
              {resettingPassword
                ? "We’ll email you a secure link to choose a new password."
                : "Sign in to the LOXADA A.C.M. operations dashboard."}
            </p>
          </div>

          {resettingPassword ? (
            <PasswordResetForm
              dark
              initialEmail={email}
              onBack={() => setResettingPassword(false)}
            />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <label className="block">
                <span className="mb-2 block font-mono text-[0.65rem] uppercase tracking-[0.2em] text-white/50">
                  Email address
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    setError("")
                  }}
                  autoComplete="username"
                  className="w-full border border-white/20 bg-transparent px-4 py-4 font-mono text-sm text-white outline-none transition-colors placeholder:text-white/20 focus:border-white focus-visible:ring-1 focus-visible:ring-white"
                  placeholder="you@example.com"
                  required
                />
              </label>

              <div>
                <label
                  htmlFor="manager-login-password"
                  className="mb-2 block font-mono text-[0.65rem] uppercase tracking-[0.2em] text-white/50"
                >
                  Password
                </label>
                <PasswordInput
                  id="manager-login-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setError("")
                  }}
                  autoComplete="current-password"
                  dark
                  className="w-full border border-white/20 bg-transparent px-4 py-4 font-mono text-sm text-white outline-none transition-colors placeholder:text-white/20 focus:border-white focus-visible:ring-1 focus-visible:ring-white"
                  placeholder="Enter password"
                  required
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setResettingPassword(true)
                  setError("")
                }}
                className="font-mono text-xs text-white/55 underline underline-offset-4 transition-colors hover:text-white"
              >
                Forgot password?
              </button>

              {error && (
                <p
                  role="alert"
                  className="border-l-2 border-white bg-white/5 px-4 py-3 font-mono text-xs leading-5 text-white/70"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary w-full bg-white px-6 py-4 font-display text-sm font-bold uppercase tracking-[0.18em] text-black transition-colors hover:bg-white/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-wait disabled:opacity-60"
              >
                {submitting ? "Signing in…" : "Enter dashboard →"}
              </button>
            </form>
          )}

          <div className="mt-8 border border-dashed border-white/15 p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-white/60" />
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-white/40">
                Administrator account
              </p>
            </div>
            <p className="font-mono text-xs leading-5 text-white/65">
              Access is granted to Supabase accounts assigned the manager or
              administrator role.
            </p>
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5">
            <Link
              to="/"
              className="font-mono text-xs text-white/40 transition-colors hover:text-white"
            >
              ← Return to store
            </Link>
            <span className="font-mono text-[0.6rem] uppercase tracking-wider text-white/35">
              Supabase Auth
            </span>
          </div>
        </div>
      </section>
    </main>
  )
}

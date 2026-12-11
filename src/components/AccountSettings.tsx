import { useEffect, useState, type FormEvent } from "react"

import { Link } from "react-router"

import type { User } from "@supabase/supabase-js"

import { getSupabaseClient } from "../lib/supabase"

import { readProfile, type Profile } from "../lib/profiles"
import PasswordInput from "./PasswordInput"
import { useCurrency, type Currency } from "../store/currency"
import { useTheme, type Theme } from "../store/theme"

export default function AccountSettings({
  onNameChange,
}: {
  onNameChange?: (name: string) => void
}) {
  const { currency, setCurrency } = useCurrency()
  const { theme, setTheme } = useTheme()
  const [user, setUser] = useState<User | null>(null)

  const [profile, setProfile] = useState<Profile | null>(null)

  const [fullName, setFullName] = useState("")

  const [phone, setPhone] = useState("")

  const [preferredTheme, setPreferredTheme] = useState<Theme>(theme)

  const [preferredCurrency, setPreferredCurrency] = useState<Currency>(currency)

  const [loading, setLoading] = useState(true)

  const [loadError, setLoadError] = useState("")

  const [profileSaving, setProfileSaving] = useState(false)

  const [profileError, setProfileError] = useState("")

  const [profileNotice, setProfileNotice] = useState("")

  const [currentPassword, setCurrentPassword] = useState("")

  const [newPassword, setNewPassword] = useState("")

  const [confirmPassword, setConfirmPassword] = useState("")

  const [saving, setSaving] = useState(false)

  const [passwordError, setPasswordError] = useState("")

  const [notice, setNotice] = useState("")

  useEffect(() => {
    let active = true

    const loadAccount = async () => {
      setLoading(true)

      setLoadError("")

      try {
        const client = getSupabaseClient()

        const {
          data: { user: signedInUser },

          error: userError,
        } = await client.auth.getUser()

        if (userError) throw userError

        if (!signedInUser) throw new Error("Sign in to view your account.")

        const { data, error } = await client

          .from("profiles")

          .select("full_name, role, phone, preferred_theme, preferred_currency")

          .eq("id", signedInUser.id)

          .maybeSingle()

        if (error) throw error

        const nextProfile = readProfile(data)

        if (active) {
          setUser(signedInUser)

          setProfile(nextProfile)
          setFullName(nextProfile?.full_name ?? "")
          setPhone(nextProfile?.phone ?? "")

          if (nextProfile?.preferred_theme) {
            setPreferredTheme(nextProfile.preferred_theme)
            setTheme(nextProfile.preferred_theme)
          }

          if (nextProfile?.preferred_currency) {
            setPreferredCurrency(nextProfile.preferred_currency)
            setCurrency(nextProfile.preferred_currency)
          }
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load account details.",
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadAccount()

    return () => {
      active = false
    }
  }, [setCurrency, setTheme])

  const saveCustomization = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setProfileError("")
    setProfileNotice("")

    const trimmedName = fullName.trim()
    if (!trimmedName) {
      setProfileError("Enter a display name.")
      return
    }

    if (trimmedName.length > 100) {
      setProfileError("Display name must be 100 characters or fewer.")
      return
    }

    if (phone.trim().length > 32) {
      setProfileError("Phone number must be 32 characters or fewer.")
      return
    }

    if (!user) {
      setProfileError("Sign in again before saving account changes.")
      return
    }

    setProfileSaving(true)
    try {
      const { data, error } = await getSupabaseClient()
        .from("profiles")
        .update({
          full_name: trimmedName,
          phone: phone.trim(),
          preferred_theme: preferredTheme,
          preferred_currency: preferredCurrency,
        })
        .eq("id", user.id)
        .select("full_name, role, phone, preferred_theme, preferred_currency")
        .single()

      if (error) throw error

      const nextProfile = readProfile(data)
      if (!nextProfile) {
        throw new Error("Supabase did not return the updated account profile.")
      }

      setProfile(nextProfile)
      setFullName(nextProfile.full_name)
      setPhone(nextProfile.phone ?? "")
      setTheme(preferredTheme)
      setCurrency(preferredCurrency)
      onNameChange?.(nextProfile.full_name)
      setProfileNotice("Your profile and preferences have been saved.")
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : "Unable to save account changes.",
      )
    } finally {
      setProfileSaving(false)
    }
  }

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setPasswordError("")

    setNotice("")

    if (newPassword.length < 8) {
      setPasswordError("Use a new password with at least 8 characters.")

      return
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("The new passwords do not match.")

      return
    }

    if (!user?.email) {
      setPasswordError("No email address is available for this account.")

      return
    }

    setSaving(true)

    try {
      const client = getSupabaseClient()

      const { error: verificationError } = await client.auth.signInWithPassword(
        {
          email: user.email,

          password: currentPassword,
        },
      )

      if (verificationError) throw verificationError

      const { error: updateError } = await client.auth.updateUser({
        password: newPassword,
      })

      if (updateError) throw updateError

      setCurrentPassword("")

      setNewPassword("")

      setConfirmPassword("")

      setNotice("Your password has been updated.")
    } catch (error) {
      setPasswordError(
        error instanceof Error
          ? error.message
          : "Unable to update the password. Try again.",
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section id="account" className="scroll-mt-24 space-y-6">
      <div>
        <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-black/45">
          Sign-in and profile details
        </p>
        <h2 className="mt-2 font-display text-3xl font-black uppercase">
          Account
        </h2>
      </div>

      {loading ? (
        <p role="status" className="font-mono text-xs text-black/55">
          Loading account…
        </p>
      ) : loadError ? (
        <p
          role="alert"
          className="border-l-2 border-red-700 px-4 py-3 font-mono text-xs text-red-800"
        >
          {loadError}
        </p>
      ) : (
        <>
          <article className="border border-black/15 bg-white/45 p-5 sm:p-6">
            <h3 className="font-display text-xl font-black uppercase">
              Account details
            </h3>
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="font-mono text-[0.6rem] uppercase tracking-wider text-black/45">
                  Full name
                </dt>
                <dd className="mt-1 text-sm">
                  {profile?.full_name || "Name not provided"}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[0.6rem] uppercase tracking-wider text-black/45">
                  Email
                </dt>
                <dd className="mt-1 break-all text-sm">
                  {user?.email || "Email unavailable"}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[0.6rem] uppercase tracking-wider text-black/45">
                  Account type
                </dt>
                <dd className="mt-1 text-sm capitalize">
                  {profile?.role || "Unknown"}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[0.6rem] uppercase tracking-wider text-black/45">
                  Phone
                </dt>
                <dd className="mt-1 text-sm">
                  {profile?.phone || "Not provided"}
                </dd>
              </div>
            </dl>
          </article>

          <article className="border border-black/15 bg-white/45 p-5 sm:p-6">
            <div className="mb-5">
              <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
                Make it yours
              </p>
              <h3 className="mt-1 font-display text-xl font-black uppercase">
                Customize account
              </h3>
              <p className="mt-2 text-sm leading-6 text-black/55">
                Update your profile details and storefront preferences.
              </p>
            </div>
            <form
              onSubmit={saveCustomization}
              className="grid gap-4 sm:max-w-xl"
            >
              <label className="block">
                <span className="mb-2 block font-mono text-[0.65rem] uppercase tracking-wider text-black/55">
                  Display name
                </span>
                <input
                  type="text"
                  autoComplete="name"
                  maxLength={100}
                  required
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  className="w-full border border-black/20 bg-transparent px-4 py-3 font-mono text-sm outline-none focus:border-black"
                />
              </label>
              <label className="block">
                <span className="mb-2 block font-mono text-[0.65rem] uppercase tracking-wider text-black/55">
                  Phone number
                </span>
                <input
                  type="tel"
                  autoComplete="tel"
                  maxLength={32}
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="w-full border border-black/20 bg-transparent px-4 py-3 font-mono text-sm outline-none focus:border-black"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block font-mono text-[0.65rem] uppercase tracking-wider text-black/55">
                    Store theme
                  </span>
                  <select
                    value={preferredTheme}
                    onChange={(event) => {
                      const value = event.target.value
                      if (value === "light" || value === "dark") {
                        setPreferredTheme(value)
                      }
                    }}
                    className="w-full border border-black/20 bg-transparent px-4 py-3 font-mono text-sm outline-none focus:border-black"
                  >
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-2 block font-mono text-[0.65rem] uppercase tracking-wider text-black/55">
                    Currency
                  </span>
                  <select
                    value={preferredCurrency}
                    onChange={(event) => {
                      const value = event.target.value
                      if (
                        value === "PHP" ||
                        value === "USD" ||
                        value === "JPY" ||
                        value === "EUR" ||
                        value === "GBP"
                      ) {
                        setPreferredCurrency(value)
                      }
                    }}
                    className="w-full border border-black/20 bg-transparent px-4 py-3 font-mono text-sm outline-none focus:border-black"
                  >
                    <option value="PHP">PHP · Philippine peso</option>
                    <option value="USD">USD · US dollar</option>
                    <option value="JPY">JPY · Japanese yen</option>
                    <option value="EUR">EUR · Euro</option>
                    <option value="GBP">GBP · British pound</option>
                  </select>
                </label>
              </div>

              {profileError && (
                <p
                  role="alert"
                  className="border-l-2 border-red-700 px-4 py-3 font-mono text-xs text-red-800"
                >
                  {profileError}
                </p>
              )}
              {profileNotice && (
                <p
                  role="status"
                  className="border-l-2 border-black px-4 py-3 font-mono text-xs text-black/70"
                >
                  {profileNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={profileSaving}
                className="justify-self-start bg-black px-5 py-3 font-mono text-xs uppercase tracking-wider text-white transition-colors hover:bg-black/80 disabled:cursor-wait disabled:opacity-50"
              >
                {profileSaving ? "Saving…" : "Save customization"}
              </button>
            </form>
          </article>

          <article className="border border-black/15 bg-white/45 p-5 sm:p-6">
            <div className="mb-5">
              <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
                Account security
              </p>
              <h3 className="mt-1 font-display text-xl font-black uppercase">
                Change password
              </h3>
              <p className="mt-2 text-sm leading-6 text-black/55">
                Confirm your current password before choosing a new one.
              </p>
              <p className="text-sm leading-6 text-black/55">
                Don’t know your current password?{" "}
                <Link
                  to="/reset-password"
                  className="underline underline-offset-4 text-black"
                >
                  Set a password using your active session
                </Link>
                .
              </p>
            </div>
            <form onSubmit={changePassword} className="grid gap-4 sm:max-w-xl">
              <div>
                <label
                  htmlFor="account-current-password"
                  className="mb-2 block font-mono text-[0.65rem] uppercase tracking-wider text-black/55"
                >
                  Current password
                </label>
                <PasswordInput
                  id="account-current-password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="w-full border border-black/20 bg-transparent px-4 py-3 font-mono text-sm outline-none focus:border-black focus-visible:ring-1 focus-visible:ring-black"
                />
              </div>
              <div>
                <label
                  htmlFor="account-new-password"
                  className="mb-2 block font-mono text-[0.65rem] uppercase tracking-wider text-black/55"
                >
                  New password
                </label>
                <PasswordInput
                  id="account-new-password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="w-full border border-black/20 bg-transparent px-4 py-3 font-mono text-sm outline-none focus:border-black focus-visible:ring-1 focus-visible:ring-black"
                />
              </div>
              <div>
                <label
                  htmlFor="account-confirm-password"
                  className="mb-2 block font-mono text-[0.65rem] uppercase tracking-wider text-black/55"
                >
                  Confirm new password
                </label>
                <PasswordInput
                  id="account-confirm-password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="w-full border border-black/20 bg-transparent px-4 py-3 font-mono text-sm outline-none focus:border-black focus-visible:ring-1 focus-visible:ring-black"
                />
              </div>

              {passwordError && (
                <p
                  role="alert"
                  className="border-l-2 border-red-700 px-4 py-3 font-mono text-xs text-red-800"
                >
                  {passwordError}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="border-l-2 border-black px-4 py-3 font-mono text-xs text-black/70"
                >
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="justify-self-start bg-black px-5 py-3 font-mono text-xs uppercase tracking-wider text-white transition-colors hover:bg-black/80 disabled:cursor-wait disabled:opacity-50"
              >
                {saving ? "Updating…" : "Update password"}
              </button>
            </form>
          </article>
        </>
      )}
    </section>
  )
}

import { Link } from "react-router"

import AccountSettings from "../components/AccountSettings"
import CustomerPurchaseHistory from "../components/CustomerPurchaseHistory"

import useDocumentMetadata from "../hooks/useDocumentMetadata"

import { useCustomerAuth } from "../store/customerAuth"
import { useState } from "react"

export default function CustomerAccount() {
  useDocumentMetadata()

  const { authLoading, isAuthenticated, openAuth, updateCustomerName } =
    useCustomerAuth()
  const [activeTab, setActiveTab] = useState<"account" | "orders">("account")

  return (
    <main className="mx-auto min-h-[65vh] max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
      {authLoading ? (
        <p role="status" className="font-mono text-xs text-site-muted">
          Loading account…
        </p>
      ) : isAuthenticated ? (
        <div className="space-y-8">
          <div
            role="tablist"
            aria-label="Account sections"
            className="flex flex-wrap gap-2 border-b border-site-border"
          >
            {(["account", "orders"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                aria-controls={`account-panel-${tab}`}
                onClick={() => setActiveTab(tab)}
                className={`interactive-highlight px-5 py-3 font-display text-xs font-bold uppercase tracking-[0.16em] ${
                  activeTab === tab
                    ? "border-b-2 border-site-fg text-site-fg"
                    : "text-site-muted hover:text-site-fg"
                }`}
              >
                {tab === "account" ? "Account settings" : "Purchase history"}
              </button>
            ))}
            <Link
              to="/wishlist"
              className="px-5 py-3 font-display text-xs font-bold uppercase tracking-[0.16em] text-site-muted hover:text-site-fg"
            >
              Saved items
            </Link>
          </div>
          <div
            id={`account-panel-${activeTab}`}
            role="tabpanel"
            aria-label={
              activeTab === "account" ? "Account settings" : "Purchase history"
            }
          >
            {activeTab === "account" ? (
              <AccountSettings onNameChange={updateCustomerName} />
            ) : (
              <CustomerPurchaseHistory />
            )}
          </div>
        </div>
      ) : (
        <section className="max-w-xl">
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.2em] text-site-muted">
            Member access
          </p>
          <h1 className="mt-2 font-display text-4xl font-black uppercase sm:text-5xl">
            Your account
          </h1>
          <p className="mt-4 text-sm leading-6 text-site-muted">
            Sign in to view your account details and manage your password.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => openAuth("signin")}
              className="bg-site-fg px-5 py-3 font-mono text-xs uppercase tracking-wider text-site-bg transition-opacity hover:opacity-80"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => openAuth("register")}
              className="border border-site-border px-5 py-3 font-mono text-xs uppercase tracking-wider transition-colors hover:bg-site-overlay"
            >
              Create account
            </button>
            <Link
              to="/"
              className="px-3 py-3 font-mono text-xs uppercase tracking-wider text-site-muted underline underline-offset-4"
            >
              Return to store
            </Link>
          </div>
        </section>
      )}
    </main>
  )
}

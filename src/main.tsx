import React from "react"
import ReactDOM from "react-dom/client"
import App from "./App"
import { hydrateProductCatalog } from "./data/products"
import "./index.css"

const rootElement = document.getElementById("root")
if (!rootElement) throw new Error("The app root element is missing.")

const root = ReactDOM.createRoot(rootElement)
root.render(
  <main
    className="grid min-h-screen place-items-center font-mono text-sm"
    role="status"
  >
    Loading the catalog…
  </main>,
)

void hydrateProductCatalog()
  .then(() => {
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    )
  })
  .catch((error: unknown) => {
    const message =
      error instanceof Error
        ? error.message
        : "Unexpected catalog loading error."
    console.error("Unable to load the Supabase catalog.", error)
    root.render(
      <main
        className="grid min-h-screen place-items-center p-6 font-mono text-sm"
        role="alert"
      >
        <div className="max-w-xl space-y-3">
          <h1 className="font-display text-2xl font-bold uppercase">
            Store temporarily unavailable
          </h1>
          <p>We could not load the product catalog. Refresh to try again.</p>
          <p className="text-site-muted">{message}</p>
        </div>
      </main>,
    )
  })

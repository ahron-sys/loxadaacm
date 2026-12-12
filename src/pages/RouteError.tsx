import { isRouteErrorResponse, Link, useRouteError } from "react-router"

function getErrorContent(error: unknown) {
  if (isRouteErrorResponse(error)) {
    if (error.status === 404) {
      return {
        code: "404",
        eyebrow: "ROUTE / NOT FOUND",
        title: "Lost in the grid.",
        message:
          "This page has moved, expired, or never existed in this timeline.",
      }
    }

    return {
      code: String(error.status),
      eyebrow: `ROUTE / ${error.statusText || "ERROR"}`,
      title: "The route went offline.",
      message:
        "The requested page could not be loaded. Your cart and saved items are still safe.",
    }
  }

  return {
    code: "APP",
    eyebrow: "APPLICATION / ERROR",
    title: "Signal temporarily lost.",
    message:
      "An unexpected application error interrupted this view. Retry now or return to a stable page.",
  }
}

export default function RouteError() {
  const error = useRouteError()
  const content = getErrorContent(error)
  const isAdminRoute = window.location.pathname.startsWith("/admin")
  const isAdminLogin = window.location.pathname === "/admin/login"
  const recoveryPath = isAdminRoute && !isAdminLogin ? "/admin/login" : "/"
  const recoveryLabel =
    isAdminRoute && !isAdminLogin ? "Manager login" : "Return to store"

  return (
    <main className="relative flex min-h-screen overflow-hidden bg-site-bg text-site-fg">
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        aria-hidden="true"
      >
        <div className="absolute inset-x-0 top-1/3 h-px bg-site-border" />
        <div className="absolute inset-x-0 top-2/3 h-px bg-site-border" />
        <div className="absolute inset-y-0 left-1/3 w-px bg-site-border" />
        <div className="absolute inset-y-0 left-2/3 w-px bg-site-border" />
      </div>

      <section className="relative m-auto w-full max-w-4xl px-5 py-16 sm:px-10">
        <div className="border border-site-border bg-site-bg">
          <div className="flex items-center justify-between border-b border-site-border px-5 py-4 sm:px-7">
            <Link
              to="/"
              className="font-display text-xl font-black uppercase tracking-[0.16em]"
            >
              LOXADA <span className="text-site-muted">A.C.M.</span>
            </Link>
            <span className="flex items-center gap-2 font-mono text-[0.6rem] uppercase tracking-[0.2em] text-site-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-site-fg" />
              Recovery mode
            </span>
          </div>

          <div className="grid md:grid-cols-[0.7fr_1.3fr]">
            <div className="flex items-center justify-center border-b border-site-border bg-site-fg p-10 text-site-bg md:border-b-0 md:border-r">
              <span className="font-display text-8xl font-black leading-none sm:text-9xl">
                {content.code}
              </span>
            </div>
            <div className="p-7 sm:p-10">
              <p className="font-mono text-[0.65rem] uppercase tracking-[0.28em] text-site-muted">
                {content.eyebrow}
              </p>
              <h1 className="mt-4 font-display text-5xl font-black uppercase leading-[0.9] sm:text-6xl">
                {content.title}
              </h1>
              <p className="mt-5 max-w-md text-sm leading-7 text-site-muted">
                {content.message}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="bg-site-fg px-7 py-3.5 font-display text-xs font-bold uppercase tracking-[0.16em] text-site-bg transition-opacity hover:opacity-80"
                >
                  Retry page
                </button>
                <Link
                  to={recoveryPath}
                  className="border border-site-border px-7 py-3.5 text-center font-display text-xs font-bold uppercase tracking-[0.16em] transition-colors hover:border-site-fg"
                >
                  {recoveryLabel}
                </Link>
                {!isAdminRoute && (
                  <Link
                    to="/shop"
                    className="px-4 py-3.5 text-center font-mono text-xs text-site-muted transition-colors hover:text-site-fg"
                  >
                    Browse clothing →
                  </Link>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-2 border-t border-site-border px-5 py-4 font-mono text-[0.6rem] uppercase tracking-wider text-site-muted sm:flex-row sm:px-7">
            <span>Your local cart and preferences remain stored</span>
            <span>Error type / {content.code}</span>
          </div>
        </div>
      </section>
    </main>
  )
}

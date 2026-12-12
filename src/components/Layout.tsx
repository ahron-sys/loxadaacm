import { useState, useEffect } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigation } from "react-router"
import { useCart } from "../store/cart"
import { useWishlist } from "../store/wishlist"
import { useTheme } from "../store/theme"
import CartDrawer from "./CartDrawer"
import SearchOverlay from "./SearchOverlay"
import MegaMenu from "./MegaMenu"
import { CustomerAuthProvider, useCustomerAuth } from "../store/customerAuth"
import useDocumentMetadata from "../hooks/useDocumentMetadata"
import { useToast } from "../store/toast"

const MARQUEE =
  "10 ANIME WORLDS · 50 ORIGINAL PIECES · FIND YOUR NEXT ARC · COLLECT YOUR FAVORITES · "

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="block h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
    >
      <path
        d="M20.5 14.5A8.5 8.5 0 019.5 3.5a8.6 8.6 0 1011 11Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="block h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function HeartIcon({ count }: { count: number }) {
  return (
    <div className="relative">
      <svg
        aria-hidden="true"
        focusable="false"
        className="block h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
      >
        <path
          d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 bg-black dark:bg-white text-white dark:text-black font-mono text-xs w-4 h-4 flex items-center justify-center rounded-full leading-none text-[10px]"
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
    </div>
  )
}

function StorefrontLayout() {
  useDocumentMetadata()
  const { count: cartCount, open: openCart } = useCart()
  const { count: wishlistCount } = useWishlist()
  const { theme, toggle: toggleTheme } = useTheme()
  const { customer, isAuthenticated, openAuth, signOut } = useCustomerAuth()
  const { add: addToast } = useToast()
  const [accountOpen, setAccountOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [megaOpen, setMegaOpen] = useState(false)
  const location = useLocation()
  const navigation = useNavigation()

  useEffect(() => {
    setMenuOpen(false)
    setSearchOpen(false)
    setMegaOpen(false)
    setAccountOpen(false)
    window.scrollTo({ top: 0, behavior: "instant" })
  }, [location.pathname])

  const openMega = () => setMegaOpen(true)

  const handleSignOut = async () => {
    try {
      await signOut()
      setAccountOpen(false)
      setMenuOpen(false)
    } catch (error) {
      addToast({
        type: "error",
        title: "Unable to sign out",
        body: error instanceof Error ? error.message : "Try again.",
      })
    }
  }

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 20)
    window.addEventListener("scroll", handler, { passive: true })
    return () => window.removeEventListener("scroll", handler)
  }, [])

  // Global keyboard shortcut: "/" to open search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA"].includes((e.target as HTMLElement).tagName)
      ) {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [])

  const navLinks = [
    { to: "/shop", label: "Shop All", mega: false },
    { to: "/shop?department=Apparel", label: "Apparel", mega: false },
    { to: "/shop?department=Merchandise", label: "Merch", mega: false },
    { to: "/shop?tag=NEW", label: "New Arrivals", mega: false },
    { to: "/series", label: "Series", mega: true },
  ]

  const isExactNavActive = (to: string, routerActive: boolean) => {
    if (!routerActive) return false
    const [path, search = ""] = to.split("?")
    return (
      location.pathname === path &&
      location.search === (search ? `?${search}` : "")
    )
  }

  return (
    <div className="min-h-full bg-site-bg flex flex-col">
      <div
        className={`route-progress fixed left-0 top-0 z-[120] h-0.5 bg-site-fg ${
          navigation.state === "loading" ? "route-progress-active" : ""
        }`}
        role="progressbar"
        aria-label="Loading page"
        aria-hidden={navigation.state !== "loading"}
      />
      {/* Marquee */}
      <div className="fixed top-0 left-0 right-0 z-50 bg-black text-white py-1.5 overflow-hidden">
        <div className="flex whitespace-nowrap animate-marquee">
          <span className="font-mono text-xs tracking-widest">
            {MARQUEE.repeat(4)}
          </span>
          <span className="font-mono text-xs tracking-widest">
            {MARQUEE.repeat(4)}
          </span>
        </div>
      </div>

      {/* Nav */}
      <nav
        aria-label="Primary navigation"
        onMouseLeave={() => setMegaOpen(false)}
        className={`fixed top-7 left-0 right-0 z-40 nav-bg border-b border-site-border backdrop-blur-md transition-shadow duration-300 ${
          scrolled ? "shadow-sm" : ""
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex items-center justify-between h-14">
          {/* Logo */}
          <Link
            to="/"
            className="font-display font-black text-2xl uppercase tracking-widest select-none text-site-fg"
          >
            LOXADA <span className="text-site-muted">A.C.M.</span>
          </Link>

          {/* Desktop links */}
          <div
            className="hidden min-w-0 flex-1 items-center justify-center gap-4 overflow-x-auto px-4 md:flex lg:gap-7"
            aria-label="Main navigation"
          >
            {navLinks.map(({ to, label, mega }) =>
              mega ? (
                <div key={to} className="relative" onMouseEnter={openMega}>
                  <NavLink
                    to={to}
                    aria-current={
                      isExactNavActive(to, location.pathname === to) || megaOpen
                        ? "page"
                        : undefined
                    }
                    className={({ isActive }) =>
                      `nav-link font-display font-bold uppercase text-xs tracking-widest transition-colors flex items-center gap-1 ${
                        isExactNavActive(to, isActive) || megaOpen
                          ? "text-site-fg"
                          : "text-site-muted hover:text-site-fg"
                      }`
                    }
                  >
                    {label}
                    <svg
                      aria-hidden="true"
                      focusable="false"
                      width="10"
                      height="10"
                      viewBox="0 0 10 10"
                      fill="none"
                      className={`transition-transform ${
                        megaOpen ? "rotate-180" : ""
                      }`}
                    >
                      <path
                        d="M2 3.5L5 6.5L8 3.5"
                        stroke="currentColor"
                        strokeWidth="1.2"
                        strokeLinecap="round"
                      />
                    </svg>
                  </NavLink>
                </div>
              ) : (
                <NavLink
                  key={to}
                  to={to}
                  onMouseEnter={() => setMegaOpen(false)}
                  aria-current={
                    isExactNavActive(to, location.pathname === to)
                      ? "page"
                      : undefined
                  }
                  className={({ isActive }) =>
                    `nav-link font-display font-bold uppercase text-xs tracking-widest transition-colors ${
                      isExactNavActive(to, isActive)
                        ? "text-site-fg"
                        : "text-site-muted hover:text-site-fg"
                    }`
                  }
                >
                  {label}
                </NavLink>
              ),
            )}
          </div>

          {/* Right icons */}
          <div className="flex items-center gap-1">
            {/* Customer and admin access */}
            <div className="relative hidden sm:block">
              <button
                onClick={() => setAccountOpen((open) => !open)}
                className="flex items-center gap-2 border-r border-site-border px-3 py-2 font-display text-xs font-bold uppercase tracking-wider text-site-fg transition-colors hover:bg-site-overlay"
                aria-expanded={accountOpen}
                aria-label={
                  isAuthenticated
                    ? `Account menu for ${customer?.name ?? "customer"}`
                    : "Sign in or open account menu"
                }
              >
                <svg
                  aria-hidden="true"
                  focusable="false"
                  className="block h-[18px] w-[18px]"
                  viewBox="0 0 20 20"
                  fill="none"
                >
                  <circle
                    cx="10"
                    cy="6"
                    r="3.25"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M3 18c.4-3.7 2.8-5.8 7-5.8s6.6 2.1 7 5.8"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="hidden xl:inline">
                  {isAuthenticated ? customer?.name.split(" ")[0] : "Sign in"}
                </span>
                <svg
                  aria-hidden="true"
                  focusable="false"
                  width="8"
                  height="8"
                  viewBox="0 0 8 8"
                  fill="none"
                  className={`transition-transform ${
                    accountOpen ? "rotate-180" : ""
                  }`}
                >
                  <path
                    d="M1.5 3L4 5.5L6.5 3"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
              {accountOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 border border-site-border bg-site-bg p-2 shadow-xl">
                  {isAuthenticated ? (
                    <>
                      <div className="border-b border-site-border px-3 py-3">
                        <p className="font-display text-sm font-bold uppercase">
                          {customer?.name}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-[0.6rem] text-site-muted">
                          {customer?.email}
                        </p>
                      </div>
                      <Link
                        to="/account"
                        onClick={() => setAccountOpen(false)}
                        className={`mt-1 block w-full px-3 py-2.5 font-mono text-xs transition-colors hover:bg-site-overlay hover:text-site-fg ${
                          location.pathname === "/account"
                            ? "bg-site-accent-soft text-site-fg"
                            : "text-site-muted"
                        }`}
                      >
                        View account
                      </Link>
                      <button
                        onClick={() => void handleSignOut()}
                        className="w-full px-3 py-2.5 text-left font-mono text-xs text-site-muted transition-colors hover:bg-site-overlay hover:text-site-fg"
                      >
                        Sign out
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          setAccountOpen(false)
                          openAuth("signin")
                        }}
                        className="w-full px-3 py-2.5 text-left font-display text-sm font-bold uppercase transition-colors hover:bg-site-overlay"
                      >
                        Customer sign in
                        <span className="mt-0.5 block font-mono text-[0.6rem] font-normal normal-case text-site-muted">
                          Orders, checkout, and account
                        </span>
                      </button>
                      <button
                        onClick={() => {
                          setAccountOpen(false)
                          openAuth("register")
                        }}
                        className="w-full px-3 py-2.5 text-left font-display text-sm font-bold uppercase transition-colors hover:bg-site-overlay"
                      >
                        Create account
                      </button>
                    </>
                  )}
                  <Link
                    to="/admin/login"
                    className="mt-1 block border-t border-site-border px-3 py-3 font-mono text-[0.65rem] uppercase tracking-wider text-site-muted transition-colors hover:text-site-fg"
                  >
                    Manager portal →
                  </Link>
                </div>
              )}
            </div>

            <span
              className="hidden items-center gap-1 border-r border-site-border px-3 py-1.5 font-mono text-xs text-site-muted sm:inline-flex"
              aria-label="Currency: Philippine peso"
              title="Prices are shown in Philippine pesos"
            >
              <span aria-hidden="true">₱</span>
              PHP
            </span>

            {/* Search */}
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 hover:bg-site-overlay transition-colors text-site-fg"
              aria-label="Search"
            >
              <svg
                aria-hidden="true"
                focusable="false"
                className="block h-[18px] w-[18px]"
                viewBox="0 0 20 20"
                fill="none"
              >
                <circle
                  cx="8.5"
                  cy="8.5"
                  r="5.8"
                  stroke="currentColor"
                  strokeWidth="1.7"
                />
                <path
                  d="m13 13 4.5 4.5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
              <span className="font-mono text-xs text-site-muted">
                <span className="hidden lg:inline">Search </span>
                <kbd className="border border-site-border px-1 py-0.5 text-[10px]">
                  /
                </kbd>
              </span>
            </button>

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="p-2 hover:bg-site-overlay transition-colors text-site-fg"
              aria-label={
                theme === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
              }
              title={theme === "dark" ? "Light mode" : "Dark mode"}
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>

            {/* Wishlist */}
            <Link
              to="/wishlist"
              className="p-2 hover:bg-site-overlay transition-colors text-site-fg"
              aria-label={`Wishlist (${wishlistCount} items)`}
            >
              <HeartIcon count={wishlistCount} />
            </Link>

            {/* Cart */}
            <button
              className="relative p-2 hover:bg-site-overlay transition-colors text-site-fg"
              onClick={openCart}
              aria-label="Open cart"
            >
              <svg
                aria-hidden="true"
                focusable="false"
                className="block h-5 w-5"
                viewBox="0 0 20 20"
                fill="none"
              >
                <path
                  d="M3 3H4.5L6.5 13H15L17 7H5.5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="8" cy="16" r="1.3" fill="currentColor" />
                <circle cx="14" cy="16" r="1.3" fill="currentColor" />
              </svg>
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-black dark:bg-white text-white dark:text-black font-mono text-xs w-4 h-4 flex items-center justify-center rounded-full leading-none">
                  {cartCount > 9 ? "9+" : cartCount}
                </span>
              )}
            </button>

            {/* Mobile hamburger */}
            <button
              className="md:hidden p-2 ml-1 text-site-fg"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="store-navigation-mobile"
            >
              <div className="w-5 flex flex-col gap-1.5">
                <span
                  className={`block h-px bg-current transition-all origin-center ${
                    menuOpen ? "rotate-45 translate-y-2" : ""
                  }`}
                />
                <span
                  className={`block h-px bg-current transition-all ${
                    menuOpen ? "opacity-0 scale-x-0" : ""
                  }`}
                />
                <span
                  className={`block h-px bg-current transition-all origin-center ${
                    menuOpen ? "-rotate-45 -translate-y-2" : ""
                  }`}
                />
              </div>
            </button>
          </div>
        </div>

        {/* Mega menu */}
        {megaOpen && (
          <div>
            <MegaMenu onClose={() => setMegaOpen(false)} />
          </div>
        )}

        {/* Mobile menu */}
        {menuOpen && (
          <div
            id="store-navigation-mobile"
            className="md:hidden bg-site-bg border-t border-site-border px-6 py-4 animate-slide-in-top"
          >
            {navLinks.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setMenuOpen(false)}
                className="mobile-nav-link block font-display font-bold uppercase text-sm tracking-widest py-3 border-b border-site-border last:border-0 text-site-fg"
              >
                {label}
              </Link>
            ))}
            <button
              onClick={() => {
                setMenuOpen(false)
                setSearchOpen(true)
              }}
              className="flex items-center gap-2 font-display font-bold uppercase text-sm tracking-widest py-3 text-site-muted"
            >
              <svg
                aria-hidden="true"
                focusable="false"
                className="block h-[18px] w-[18px]"
                viewBox="0 0 20 20"
                fill="none"
              >
                <circle
                  cx="8.5"
                  cy="8.5"
                  r="5.8"
                  stroke="currentColor"
                  strokeWidth="1.7"
                />
                <path
                  d="m13 13 4.5 4.5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
              Search
            </button>
            {isAuthenticated ? (
              <>
                <Link
                  to="/account"
                  onClick={() => setMenuOpen(false)}
                  className="block w-full border-t border-site-border py-3 text-left font-display text-sm font-bold uppercase tracking-widest text-site-fg"
                >
                  My account
                </Link>
                <button
                  onClick={() => void handleSignOut()}
                  className="block w-full py-3 text-left font-display text-sm font-bold uppercase tracking-widest text-site-muted"
                >
                  Sign out · {customer?.name.split(" ")[0]}
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setMenuOpen(false)
                    openAuth("signin")
                  }}
                  className="block w-full border-t border-site-border py-3 text-left font-display text-sm font-bold uppercase tracking-widest text-site-fg"
                >
                  Sign in / Register
                </button>
                <Link
                  to="/admin/login"
                  onClick={() => setMenuOpen(false)}
                  className="block py-3 font-mono text-xs uppercase tracking-widest text-site-muted"
                >
                  Manager portal
                </Link>
              </>
            )}
          </div>
        )}
      </nav>

      {/* Page content with transition */}
      <main className="flex-1 pt-[calc(1.75rem+3.5rem)]">
        <div
          key={`${location.pathname}${location.search}`}
          className={navigation.state === "loading" ? "" : "animate-page"}
        >
          <Outlet />
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-black text-white pt-14 pb-8 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-10">
            <div className="col-span-2 md:col-span-1">
              <span className="font-display font-black text-3xl uppercase tracking-widest">
                LOXADA <span className="text-white/65">A.C.M.</span>
              </span>
              <p className="text-white/70 text-sm mt-3 leading-relaxed">
                Anime-inspired apparel and collectibles for the next generation
                of fans.
              </p>
            </div>
            {[
              {
                title: "Shop",
                links: [
                  { label: "All Products", to: "/shop" },
                  { label: "New Arrivals", to: "/shop?tag=NEW" },
                  { label: "Apparel", to: "/shop?department=Apparel" },
                  { label: "Collectibles", to: "/shop?department=Merchandise" },
                  { label: "Wishlist", to: "/wishlist" },
                ],
              },
              {
                title: "Series",
                links: [
                  { label: "Pokémon", to: "/series/pokemon" },
                  { label: "Dragon Ball / Z", to: "/series/dragon-ball" },
                  { label: "One Piece", to: "/series/one-piece" },
                  { label: "Naruto", to: "/series/naruto" },
                  { label: "All Series", to: "/series" },
                ],
              },
              {
                title: "Explore",
                links: [
                  { label: "All collections", to: "/series" },
                  { label: "Wishlist", to: "/wishlist" },
                  { label: "Shopping bag", to: "/checkout" },
                  { label: "Limited drops", to: "/shop?tag=LIMITED" },
                ],
              },
            ].map((col) => (
              <div key={col.title}>
                <h4 className="font-display font-bold uppercase text-sm tracking-widest mb-4">
                  {col.title}
                </h4>
                <ul className="space-y-2">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        to={link.to}
                        className="font-mono text-xs text-white/70 hover:text-white transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="pt-6 border-t border-white/20 flex flex-col sm:flex-row justify-between items-center gap-3">
            <p className="font-mono text-xs text-white/65">
              © 2026 LOXADA A.C.M. · Fan-inspired merchandise
            </p>
            <p className="font-mono text-xs text-white/65">
              Online archive · Product and licensing details pending
            </p>
          </div>
        </div>
      </footer>

      <CartDrawer />
      {searchOpen && <SearchOverlay onClose={() => setSearchOpen(false)} />}
    </div>
  )
}

export default function Layout() {
  return (
    <CustomerAuthProvider>
      <StorefrontLayout />
    </CustomerAuthProvider>
  )
}

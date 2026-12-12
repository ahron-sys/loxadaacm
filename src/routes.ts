import { createElement } from "react"
import { createBrowserRouter } from "react-router"
import Layout from "./components/Layout"
import { redirectInviteToPasswordSetup, requireAdmin } from "./admin/auth"
import { PRODUCTS, SERIES_LIST } from "./data/products"
import RouteError from "./pages/RouteError"

const routeHydrateFallback = createElement(
  "div",
  {
    className:
      "grid min-h-screen place-items-center bg-site-bg font-mono text-xs text-site-muted",
    "aria-label": "Loading page",
    role: "status",
    "aria-live": "polite",
  },
  "Loading page…",
)

export const router = createBrowserRouter([
  {
    path: "/admin/login",
    handle: {
      title: "Manager sign in",
      description:
        "Sign in to the LOXADA A.C.M. store administration dashboard.",
    },
    hydrateFallbackElement: routeHydrateFallback,
    lazy: async () => ({
      Component: (await import("./pages/AdminLogin")).default,
    }),
    ErrorBoundary: RouteError,
    loader: redirectInviteToPasswordSetup,
  },
  {
    path: "/admin",
    handle: {
      title: "Manager dashboard",
      description:
        "Review recorded orders and catalog inventory in the LOXADA A.C.M. dashboard.",
    },
    hydrateFallbackElement: routeHydrateFallback,
    lazy: async () => ({
      Component: (await import("./pages/AdminDashboard")).default,
    }),
    ErrorBoundary: RouteError,
    loader: requireAdmin,
  },
  {
    path: "/admin/products/new",
    handle: {
      title: "Add product",
      description: "Add a product to the LOXADA A.C.M. catalog.",
    },
    hydrateFallbackElement: routeHydrateFallback,
    lazy: async () => ({
      Component: (await import("./pages/AdminProductEditor")).default,
    }),
    ErrorBoundary: RouteError,
    loader: requireAdmin,
  },
  {
    path: "/admin/products/:productId/edit",
    handle: {
      title: "Edit product",
      description: "Edit a product in the LOXADA A.C.M. catalog.",
    },
    hydrateFallbackElement: routeHydrateFallback,
    lazy: async () => ({
      Component: (await import("./pages/AdminProductEditor")).default,
    }),
    ErrorBoundary: RouteError,
    loader: requireAdmin,
  },
  {
    path: "/reset-password",
    handle: {
      title: "Reset password",
      description: "Reset the password for your LOXADA A.C.M. account.",
    },
    hydrateFallbackElement: routeHydrateFallback,
    lazy: async () => ({
      Component: (await import("./pages/PasswordReset")).default,
    }),
    ErrorBoundary: RouteError,
  },
  {
    path: "/",
    Component: Layout,
    loader: redirectInviteToPasswordSetup,
    ErrorBoundary: RouteError,
    handle: {
      title: "LOXADA A.C.M. — Anime Culture Market",
      description:
        "Explore anime-inspired apparel, collectibles, and art across ten iconic series at LOXADA A.C.M.",
    },
    hydrateFallbackElement: routeHydrateFallback,
    children: [
      {
        index: true,
        handle: {
          title: "Anime merch and collectibles",
          description:
            "Shop 50 anime-inspired apparel and collectible pieces across Pokémon, Dragon Ball, One Piece, Naruto, and more.",
        },
        lazy: async () => ({
          Component: (await import("./pages/Home")).default,
        }),
      },
      {
        path: "men",
        handle: {
          title: "Men's collection",
          description:
            "Shop utility-led silhouettes and heavyweight layers from LOXADA A.C.M.",
        },
        lazy: async () => ({
          Component: (await import("./pages/CollectionLanding")).MenCollection,
        }),
      },
      {
        path: "women",
        handle: {
          title: "Women's collection",
          description:
            "Shop precise proportions and adaptable forms from LOXADA A.C.M.",
        },
        lazy: async () => ({
          Component: (await import("./pages/CollectionLanding"))
            .WomenCollection,
        }),
      },
      {
        path: "shop",
        handle: {
          title: "Shop all",
          description:
            "Browse the LOXADA A.C.M. apparel and merchandise collection.",
        },
        lazy: async () => ({
          Component: (await import("./pages/Shop")).default,
        }),
      },
      {
        path: "product/:id",
        handle: {
          title: (params: Record<string, string | undefined>) =>
            PRODUCTS.find((product) => product.id === Number(params.id))
              ?.name ?? "Product",
          description: "Product details and availability from LOXADA A.C.M.",
        },
        lazy: async () => ({
          Component: (await import("./pages/ProductDetail")).default,
        }),
      },
      {
        path: "product/:id/:feature",
        handle: {
          title: (params: Record<string, string | undefined>) => {
            const product = PRODUCTS.find(
              (item) => item.id === Number(params.id),
            )
            const featureTitles: Record<string, string> = {
              "full-view": "Full view",
              "find-size": "Find my size",
              "size-guide": "Size guide",
            }
            return `${featureTitles[params.feature ?? ""] ?? "Product feature"} · ${product?.name ?? "Product"}`
          },
          description:
            "Explore product imagery, fit recommendations, and size measurements.",
        },
        lazy: async () => ({
          Component: (await import("./pages/ProductFeature")).default,
        }),
      },
      {
        path: "series",
        handle: {
          title: "Series",
          description: "Explore the LOXADA A.C.M. series archive.",
        },
        lazy: async () => ({
          Component: (await import("./pages/Series")).default,
        }),
      },
      {
        path: "series/:slug",
        handle: {
          title: (params: Record<string, string | undefined>) =>
            SERIES_LIST.find((series) => series.slug === params.slug)?.name ??
            "Series",
          description:
            "Explore apparel and collectibles from this LOXADA A.C.M. series.",
        },
        lazy: async () => ({
          Component: (await import("./pages/Series")).default,
        }),
      },
      {
        path: "checkout",
        handle: {
          title: "Checkout",
          description: "Review your bag and complete checkout.",
        },
        lazy: async () => ({
          Component: (await import("./pages/Checkout")).default,
        }),
      },
      {
        path: "wishlist",
        handle: {
          title: "Wishlist",
          description:
            "View the products saved to your LOXADA A.C.M. wishlist.",
        },
        lazy: async () => ({
          Component: (await import("./pages/Wishlist")).default,
        }),
      },
      {
        path: "account",
        handle: {
          title: "Your account",
          description:
            "View your LOXADA A.C.M. account details and manage your password.",
        },
        lazy: async () => ({
          Component: (await import("./pages/CustomerAccount")).default,
        }),
      },
      {
        path: "account/orders/:id",
        handle: {
          title: "Order receipt",
          description:
            "View your LOXADA A.C.M. order receipt and payment status.",
        },
        lazy: async () => ({
          Component: (await import("./pages/OrderReceipt")).default,
        }),
      },
      {
        path: "*",
        handle: {
          title: "Page not found",
          description: "The requested LOXADA A.C.M. page could not be found.",
        },
        lazy: async () => ({
          Component: (await import("./pages/NotFound")).default,
        }),
      },
    ],
  },
])

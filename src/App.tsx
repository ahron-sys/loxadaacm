import { RouterProvider } from "react-router"
import { CartProvider } from "./store/cart"
import { WishlistProvider } from "./store/wishlist"
import { ThemeProvider } from "./store/theme"
import { RecentlyViewedProvider } from "./store/recentlyViewed"
import { ToastProvider } from "./store/toast"
import { CurrencyProvider } from "./store/currency"
import { router } from "./routes"
import Toaster from "./components/Toaster"

export default function App() {
  return (
    <ThemeProvider>
      <CurrencyProvider>
        <WishlistProvider>
          <RecentlyViewedProvider>
            <CartProvider>
              <ToastProvider>
                <RouterProvider router={router} />
                <Toaster />
              </ToastProvider>
            </CartProvider>
          </RecentlyViewedProvider>
        </WishlistProvider>
      </CurrencyProvider>
    </ThemeProvider>
  )
}

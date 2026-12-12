import { useEffect, useRef, useState } from "react"
import { Link } from "react-router"
import { useCart } from "../store/cart"
import {
  PRODUCTS,
  getDefaultProductOption,
  hasAvailableStock,
} from "../data/products"
import { useCustomerAuth } from "../store/customerAuth"
import { useCurrency } from "../store/currency"
import { getSupabaseClient } from "../lib/supabase"
import { readJson, removeStorage, writeJson } from "../utils/storage"
import ImageWithFallback from "../components/ImageWithFallback"
import { getBundleDiscount } from "../utils/checkout"

type Step = "cart" | "shipping" | "payment" | "review" | "confirm"
type PaymentMethod = "gcash" | "cod"

interface ShippingForm {
  firstName: string
  lastName: string
  email: string
  phone: string
  address: string
  city: string
  country: string
  zip: string
  province: string
  barangay: string
}

type PaymentErrors = Partial<Record<"terms", string>>

interface CheckoutStepDefinition {
  id: Step
  label: string
}

interface PaymentMethodOption {
  id: PaymentMethod
  label: string
  detail: string
}

const EMPTY_SHIPPING: ShippingForm = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  country: "Philippines",
  zip: "",
  province: "",
  barangay: "",
}

const CHECKOUT_DRAFT_KEY = "loxada_checkout_draft"
const SHIPPING_FIELDS: Array<keyof ShippingForm> = [
  "firstName",
  "lastName",
  "email",
  "phone",
  "address",
  "city",
  "country",
  "zip",
  "province",
  "barangay",
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

interface PendingOrderResult {
  orderId: string
  orderNumber: string
  paymentReference: string
  shippingCost: number
  total: number
}

interface PaymentSessionResult {
  checkoutUrl: string
}

function readPaymentSession(value: unknown): PaymentSessionResult {
  if (
    !isRecord(value) ||
    typeof value.checkout_url !== "string" ||
    !/^https:\/\//.test(value.checkout_url)
  ) {
    throw new Error("The payment provider returned an invalid checkout URL.")
  }

  return { checkoutUrl: value.checkout_url }
}

function readPendingOrder(value: unknown): PendingOrderResult {
  const row = Array.isArray(value) ? value[0] : value
  if (!isRecord(row)) {
    throw new Error("The pending order could not be read.")
  }

  const shippingCost = Number(row.shipping_cost)
  const total = Number(row.total)
  if (
    typeof row.order_id !== "string" ||
    typeof row.order_number !== "string" ||
    typeof row.payment_reference !== "string" ||
    !Number.isFinite(shippingCost) ||
    !Number.isFinite(total)
  ) {
    throw new Error("Supabase returned invalid pending order details.")
  }

  return {
    orderId: row.order_id,
    orderNumber: row.order_number,
    paymentReference: row.payment_reference,
    shippingCost,
    total,
  }
}

function readCheckoutDraft(): {
  step: Step
  shipping: ShippingForm
  deliveryMethod: "standard" | "express"
  paymentMethod: PaymentMethod
} | null {
  const saved = readJson<Record<string, unknown> | null>(
    CHECKOUT_DRAFT_KEY,
    null,
    (value): value is Record<string, unknown> | null =>
      value === null || isRecord(value),
  )
  if (!saved || (saved.step !== "shipping" && saved.step !== "payment"))
    return null

  const savedShipping = isRecord(saved.shipping) ? saved.shipping : {}
  const shipping = { ...EMPTY_SHIPPING }
  for (const field of SHIPPING_FIELDS) {
    if (typeof savedShipping[field] === "string") {
      shipping[field] = savedShipping[field]
    }
  }
  if (shipping.country !== "Philippines")
    shipping.country = EMPTY_SHIPPING.country

  const paymentMethod = saved.paymentMethod === "cod" ? "cod" : "gcash"

  return {
    step: saved.step,
    shipping,
    deliveryMethod: saved.deliveryMethod === "express" ? "express" : "standard",
    paymentMethod,
  }
}

function StepIndicator({ current }: { current: Step }) {
  const steps: CheckoutStepDefinition[] = [
    { id: "cart", label: "Bag" },
    { id: "shipping", label: "Shipping" },
    { id: "payment", label: "Payment" },
    { id: "review", label: "Review" },
    { id: "confirm", label: "Confirm" },
  ]
  const currentIdx = steps.findIndex((s) => s.id === current)

  return (
    <div className="flex items-center gap-0 mb-10">
      {steps.map((step, i) => (
        <div key={step.id} className="flex items-center">
          <div
            className={`flex items-center gap-2 ${
              i <= currentIdx ? "text-black" : "text-gray-300"
            }`}
          >
            <div
              className={`w-6 h-6 rounded-full border-2 flex items-center justify-center font-mono text-xs transition-all ${
                i < currentIdx
                  ? "bg-black border-black text-white"
                  : i === currentIdx
                    ? "border-black"
                    : "border-gray-200"
              }`}
            >
              {i < currentIdx ? "✓" : <span>{i + 1}</span>}
            </div>
            <span className="font-display font-bold uppercase text-xs tracking-widest hidden sm:inline">
              {step.label}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div
              className={`w-8 sm:w-16 h-px mx-2 transition-all ${
                i < currentIdx ? "bg-black" : "bg-gray-200"
              }`}
            />
          )}
        </div>
      ))}
    </div>
  )
}

export default function Checkout() {
  const { items, subtotal, clear, removeItem, setQty, addItem } = useCart()
  const { format } = useCurrency()
  const { isAuthenticated, authLoading, openAuth, customer } = useCustomerAuth()
  const [draft] = useState(readCheckoutDraft)
  const [checkoutRequestId] = useState(() => crypto.randomUUID())
  const authPromptedRef = useRef(false)
  const [step, setStep] = useState<Step>(draft?.step ?? "cart")
  const [deliveryMethod, setDeliveryMethod] = useState<"standard" | "express">(
    draft?.deliveryMethod ?? "standard",
  )
  const [shipping, setShipping] = useState<ShippingForm>(
    draft?.shipping ?? EMPTY_SHIPPING,
  )
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    draft?.paymentMethod ?? "gcash",
  )
  const [paymentErrors, setPaymentErrors] = useState<PaymentErrors>({})
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [processingOrder, setProcessingOrder] = useState(false)
  const [orderError, setOrderError] = useState("")
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderId: string
    orderNumber: string
    paymentReference: string
    total: number
    shippingCost: number
    method: PaymentMethod
  } | null>(null)
  const bundle = getBundleDiscount(items)
  const discount = bundle?.amount ?? 0

  const standardShipping = subtotal > 3000 ? 0 : 150
  const shippingCost = deliveryMethod === "express" ? 300 : standardShipping
  const total = subtotal - discount + shippingCost
  const deliveryEstimate =
    deliveryMethod === "express" ? "2–4 business days" : "4–7 business days"

  useEffect(() => {
    if (step === "shipping" || step === "payment") {
      writeJson(CHECKOUT_DRAFT_KEY, {
        step,
        shipping,
        deliveryMethod,
        paymentMethod,
      })
    }
  }, [step, shipping, deliveryMethod, paymentMethod])

  useEffect(() => {
    if (authLoading) return
    if (isAuthenticated) {
      authPromptedRef.current = false
      return
    }

    if (step === "shipping" || step === "payment" || step === "review") {
      setStep("cart")
      if (!authPromptedRef.current) {
        authPromptedRef.current = true
        openAuth("signin")
      }
    }
  }, [authLoading, isAuthenticated, openAuth, step])

  const handleShippingSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAuthenticated) {
      openAuth("signin")
      return
    }
    setStep("payment")
  }

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAuthenticated) {
      openAuth("signin")
      return
    }

    const errors: PaymentErrors = {}
    if (!acceptedTerms)
      errors.terms = "Confirm the order and return terms to continue"
    setPaymentErrors(errors)
    if (Object.keys(errors).length > 0) return

    setStep("review")
  }

  const proceedToCheckout = () => {
    const proceed = (nextCustomer: typeof customer) => {
      if (!nextCustomer) return
      setShipping((current) => ({
        ...current,
        email: current.email || nextCustomer.email,
      }))
      setStep("shipping")
    }
    if (!isAuthenticated) {
      openAuth("signin", proceed)
      return
    }
    proceed(customer)
  }

  const confirmOrder = async () => {
    if (!isAuthenticated) {
      openAuth("signin")
      return
    }

    setProcessingOrder(true)
    setOrderError("")
    try {
      const { data, error } = await getSupabaseClient().rpc(
        "create_pending_order",
        {
          p_request_id: checkoutRequestId,
          p_items: items.map((item) => ({
            product_id: item.id,
            size: item.selectedSize,
            color: item.selectedColor,
            quantity: item.qty,
          })),
          p_shipping_address: shipping,
          p_payment_method: paymentMethod,
          p_delivery_method: deliveryMethod,
        },
      )
      if (error) throw error

      const savedOrder = readPendingOrder(data)
      if (paymentMethod === "gcash") {
        const { data: sessionData, error: sessionError } =
          await getSupabaseClient().functions.invoke("create-payment-session", {
            body: { order_id: savedOrder.orderId },
          })
        if (sessionError) throw sessionError

        const session = readPaymentSession(sessionData)
        removeStorage(CHECKOUT_DRAFT_KEY)
        clear()
        window.location.assign(session.checkoutUrl)
        return
      }

      setConfirmedOrder({
        ...savedOrder,
        method: paymentMethod,
      })
      removeStorage(CHECKOUT_DRAFT_KEY)
      clear()
      setStep("confirm")
    } catch (error) {
      setOrderError(
        error instanceof Error
          ? error.message
          : "Unable to save this pending order.",
      )
    } finally {
      setProcessingOrder(false)
    }
  }

  // Cart review step
  if (step === "cart") {
    if (items.length === 0) {
      return (
        <div className="max-w-3xl mx-auto px-4 sm:px-8 py-16 text-center">
          <p className="font-display font-black uppercase text-4xl text-gray-200 mb-4">
            Your bag is empty
          </p>
          <Link
            to="/shop"
            className="inline-block bg-black text-white font-display font-bold uppercase text-xs tracking-widest px-8 py-4 hover:bg-gray-900 transition-colors"
          >
            Continue Shopping
          </Link>
        </div>
      )
    }

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10">
        <StepIndicator current="cart" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Items */}
          <div className="lg:col-span-2">
            <h1 className="font-display font-black uppercase text-4xl mb-6">
              Your Bag
            </h1>
            <div className="divide-y divide-[#d0cfc8]">
              {items.map((item) => (
                <div
                  key={`${item.id}-${item.selectedSize}-${item.selectedColor}`}
                  className="flex gap-5 py-6"
                >
                  <Link
                    to={`/product/${item.id}`}
                    className="w-24 h-28 flex-shrink-0 overflow-hidden bg-gray-100"
                  >
                    <ImageWithFallback
                      src={item.images[0]}
                      alt={item.name}
                      className="w-full h-full object-cover grayscale"
                    />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <p className="font-mono text-xs text-gray-500">
                      {item.series}
                    </p>
                    <Link
                      to={`/product/${item.id}`}
                      className="font-display font-bold uppercase text-lg leading-tight hover:underline block"
                    >
                      {item.name}
                    </Link>
                    <p className="font-mono text-xs text-gray-500 mt-1">
                      {item.optionLabel ?? "Size"}: {item.selectedSize} ·{" "}
                      {item.colorLabel ?? "Color"}: {item.selectedColor}
                    </p>
                    <div className="flex items-center justify-between mt-4">
                      <div className="flex items-center border border-[#d0cfc8]">
                        <button
                          className="w-9 h-9 flex items-center justify-center hover:bg-black/5 font-mono"
                          onClick={() =>
                            setQty(
                              item.id,
                              item.selectedSize,
                              item.selectedColor,
                              item.qty - 1,
                            )
                          }
                        >
                          −
                        </button>
                        <span className="w-9 text-center font-mono text-sm">
                          {item.qty}
                        </span>
                        <button
                          className="w-9 h-9 flex items-center justify-center hover:bg-black/5 font-mono"
                          onClick={() =>
                            setQty(
                              item.id,
                              item.selectedSize,
                              item.selectedColor,
                              item.qty + 1,
                            )
                          }
                        >
                          +
                        </button>
                      </div>
                      <span className="font-mono font-bold">
                        {format(item.price * item.qty)}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      removeItem(item.id, item.selectedSize, item.selectedColor)
                    }
                    className="self-start font-mono text-sm text-gray-300 hover:text-site-fg transition-colors mt-1"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-gray-500 hover:text-site-fg transition-colors mt-4 underline underline-offset-4"
            >
              ← Continue Shopping
            </Link>
          </div>

          {/* Summary */}
          <div>
            <div className="border border-[#d0cfc8] p-6 sticky top-32">
              <h2 className="font-display font-bold uppercase text-xl mb-5">
                Order Summary
              </h2>
              <div className="space-y-2 mb-4">
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-gray-500">
                    Subtotal ({items.reduce((s, i) => s + i.qty, 0)} items)
                  </span>
                  <span>{format(subtotal)}</span>
                </div>
                {bundle && (
                  <div className="flex justify-between font-mono text-xs text-green-600 dark:text-green-400">
                    <span>🎁 {bundle.label} discount</span>
                    <span>−{format(bundle.amount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-mono text-xs">
                  <span className="text-gray-500">Shipping</span>
                  <span>
                    {shippingCost === 0 ? "FREE" : format(shippingCost)}
                  </span>
                </div>
                {shippingCost > 0 && (
                  <p className="font-mono text-xs text-gray-400">
                    Add {format(3000 - subtotal)} more for free shipping
                  </p>
                )}
              </div>
              <div className="pt-4 border-t border-[#d0cfc8] flex justify-between mb-6">
                <span className="font-display font-bold uppercase text-lg">
                  Total
                </span>
                <span className="font-display font-bold text-lg">
                  {format(total)}
                </span>
              </div>

              {/* Bundle deal banner */}
              {!bundle &&
                (() => {
                  const teeCount = items
                    .filter((i) => i.category === "T-Shirts")
                    .reduce((s, i) => s + i.qty, 0)
                  const totalQty = items.reduce((s, i) => s + i.qty, 0)
                  const suggestTee = teeCount === 1
                  const suggest3 = totalQty === 2
                  if (!suggestTee && !suggest3) return null
                  const upsellProduct = PRODUCTS.find(
                    (p) =>
                      p.category === "T-Shirts" &&
                      !items.some((i) => i.id === p.id) &&
                      hasAvailableStock(p, getDefaultProductOption(p)),
                  )
                  return (
                    <div className="mb-4 p-4 border border-dashed border-black/20 bg-black/2">
                      <p className="font-display font-bold uppercase text-sm mb-1">
                        {suggestTee
                          ? `Add 1 more tee, save ${format(10)}`
                          : `Add 1 more item, save ${format(15)}`}
                      </p>
                      <p className="font-mono text-xs text-gray-500 mb-3">
                        {suggestTee
                          ? `Buy any 2 T-shirts and get ${format(10)} off your order.`
                          : `Buy 3 or more items and save ${format(15)}.`}
                      </p>
                      {upsellProduct && suggestTee && (
                        <button
                          onClick={() =>
                            addItem(
                              upsellProduct,
                              getDefaultProductOption(upsellProduct),
                            )
                          }
                          className="flex items-center gap-3 hover:bg-black/5 transition-colors p-2 -m-2 w-full text-left"
                        >
                          <div className="w-10 h-12 overflow-hidden bg-gray-100 flex-shrink-0">
                            <ImageWithFallback
                              src={upsellProduct.images[0]}
                              alt={upsellProduct.name}
                              className="w-full h-full object-cover grayscale"
                            />
                          </div>
                          <div className="flex-1">
                            <p className="font-display font-bold uppercase text-xs">
                              {upsellProduct.name}
                            </p>
                            <p className="font-mono text-xs text-gray-500">
                              {format(upsellProduct.price)}
                            </p>
                          </div>
                          <span className="font-mono text-xs border border-black px-2 py-1 hover:bg-black hover:text-white transition-colors">
                            + Add
                          </span>
                        </button>
                      )}
                    </div>
                  )
                })()}

              <button
                onClick={proceedToCheckout}
                className="w-full bg-black text-white font-display font-bold uppercase text-sm tracking-widest py-4 hover:bg-gray-900 transition-colors"
              >
                Proceed to Checkout
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Shipping step
  if (step === "shipping") {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-10">
        <StepIndicator current="shipping" />
        <h1 className="font-display font-black uppercase text-4xl mb-8">
          Shipping Details
        </h1>
        <form onSubmit={handleShippingSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="font-mono text-xs text-gray-500 block mb-1.5">
                First Name *
              </label>
              <input
                required
                value={shipping.firstName}
                onChange={(e) =>
                  setShipping((s) => ({ ...s, firstName: e.target.value }))
                }
                className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors"
              />
            </div>
            <div>
              <label className="font-mono text-xs text-gray-500 block mb-1.5">
                Last Name *
              </label>
              <input
                required
                value={shipping.lastName}
                onChange={(e) =>
                  setShipping((s) => ({ ...s, lastName: e.target.value }))
                }
                className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors"
              />
            </div>
          </div>
          <div>
            <label className="font-mono text-xs text-gray-500 block mb-1.5">
              Email *
            </label>
            <input
              required
              type="email"
              value={shipping.email}
              onChange={(e) =>
                setShipping((s) => ({ ...s, email: e.target.value }))
              }
              className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors"
            />
          </div>
          <div>
            <label className="font-mono text-xs text-gray-500 block mb-1.5">
              Phone
            </label>
            <input
              type="tel"
              value={shipping.phone}
              onChange={(e) =>
                setShipping((s) => ({ ...s, phone: e.target.value }))
              }
              className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors"
            />
          </div>
          <div>
            <label className="font-mono text-xs text-gray-500 block mb-1.5">
              Address *
            </label>
            <input
              required
              value={shipping.address}
              onChange={(e) =>
                setShipping((s) => ({ ...s, address: e.target.value }))
              }
              className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="font-mono text-xs text-gray-500 block mb-1.5">
                City *
              </label>
              <input
                required
                value={shipping.city}
                onChange={(e) =>
                  setShipping((s) => ({ ...s, city: e.target.value }))
                }
                className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors"
              />
            </div>
            <div>
              <label className="font-mono text-xs text-gray-500 block mb-1.5">
                ZIP Code *
              </label>
              <input
                required
                value={shipping.zip}
                onChange={(e) =>
                  setShipping((s) => ({ ...s, zip: e.target.value }))
                }
                className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors"
              />
            </div>
          </div>
          <div>
            <label className="font-mono text-xs text-gray-500 block mb-1.5">
              Country *
            </label>
            <select
              required
              value={shipping.country}
              onChange={() =>
                setShipping((s) => ({ ...s, country: "Philippines" }))
              }
              className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors cursor-pointer"
            >
              <option value="Philippines">Philippines</option>
            </select>
          </div>

          {shipping.country === "Philippines" && (
            <div className="grid grid-cols-2 gap-4 animate-fade-up">
              <div>
                <label className="font-mono text-xs text-gray-500 block mb-1.5">
                  Province *
                </label>
                <input
                  required
                  value={shipping.province}
                  onChange={(e) =>
                    setShipping((s) => ({ ...s, province: e.target.value }))
                  }
                  placeholder="e.g. Metro Manila"
                  className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors"
                />
              </div>
              <div>
                <label className="font-mono text-xs text-gray-500 block mb-1.5">
                  Barangay *
                </label>
                <input
                  required
                  value={shipping.barangay}
                  onChange={(e) =>
                    setShipping((s) => ({ ...s, barangay: e.target.value }))
                  }
                  placeholder="e.g. Poblacion"
                  className="w-full border border-[#d0cfc8] px-4 py-3 font-mono text-sm bg-transparent focus:outline-none focus:border-black transition-colors"
                />
              </div>
            </div>
          )}

          <fieldset className="pt-2">
            <legend className="font-display font-bold uppercase text-sm tracking-widest mb-3">
              Delivery method
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  id: "standard" as const,
                  label: "Standard",
                  detail:
                    shipping.country === "Philippines"
                      ? "4–7 business days"
                      : "5–9 business days",
                  cost:
                    standardShipping === 0 ? "Free" : format(standardShipping),
                },
                {
                  id: "express" as const,
                  label: "Express",
                  detail:
                    shipping.country === "Philippines"
                      ? "2–4 business days"
                      : "2–5 business days",
                  cost: format(16),
                },
              ].map((method) => (
                <label
                  key={method.id}
                  className={`cursor-pointer border p-4 transition-colors ${
                    deliveryMethod === method.id
                      ? "border-black bg-black text-white"
                      : "border-[#d0cfc8] hover:border-black"
                  }`}
                >
                  <input
                    type="radio"
                    name="delivery"
                    value={method.id}
                    checked={deliveryMethod === method.id}
                    onChange={() => setDeliveryMethod(method.id)}
                    className="sr-only"
                  />
                  <span className="flex justify-between gap-3">
                    <span>
                      <span className="block font-display font-bold uppercase">
                        {method.label}
                      </span>
                      <span
                        className={`mt-1 block font-mono text-[0.65rem] ${
                          deliveryMethod === method.id
                            ? "text-white/55"
                            : "text-gray-500"
                        }`}
                      >
                        {method.detail}
                      </span>
                    </span>
                    <span className="font-mono text-xs">{method.cost}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="pt-4 border-t border-[#d0cfc8] flex flex-col sm:flex-row justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep("cart")}
              className="font-mono text-xs text-gray-500 hover:text-site-fg underline"
            >
              ← Back to Bag
            </button>
            <button
              type="submit"
              className="bg-black text-white font-display font-bold uppercase text-sm tracking-widest px-10 py-4 hover:bg-gray-900 transition-colors"
            >
              Continue to Payment
            </button>
          </div>
        </form>
      </div>
    )
  }

  // Payment step
  if (step === "payment") {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-10">
        <StepIndicator current="payment" />
        <button
          type="button"
          onClick={() => setStep("shipping")}
          className="mb-6 inline-flex items-center gap-2 border border-[#d0cfc8] px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-gray-600 transition-colors hover:border-black hover:bg-black hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
          aria-label="Back to shipping details"
        >
          <span aria-hidden="true">←</span>
          Back to shipping
        </button>
        <h1 className="font-display font-black uppercase text-4xl mb-2">
          Payment
        </h1>
        <p className="font-mono text-xs leading-5 text-gray-500 mb-8">
          GCash payments are processed by the secure payment provider. Cash on
          delivery is recorded and collected when the parcel arrives.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-10">
          <form
            onSubmit={handlePaymentSubmit}
            className="lg:col-span-3 space-y-4"
          >
            <div className="grid grid-cols-2 border border-[#d0cfc8]">
              {([
                { id: "gcash", label: "GCash", detail: "Secure checkout" },
                { id: "cod", label: "COD", detail: "On delivery" },
              ] as PaymentMethodOption[]).map((method) => (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(method.id)
                    setPaymentErrors({})
                  }}
                  className={`min-w-0 border-r border-[#d0cfc8] px-2 py-3 text-left last:border-r-0 transition-colors ${
                    paymentMethod === method.id
                      ? "bg-black text-white"
                      : "hover:bg-black/5"
                  }`}
                >
                  <span className="block font-display text-sm font-bold uppercase">
                    {method.label}
                  </span>
                  <span
                    className={`block truncate font-mono text-[0.6rem] ${
                      paymentMethod === method.id
                        ? "text-white/50"
                        : "text-gray-400"
                    }`}
                  >
                    {method.detail}
                  </span>
                </button>
              ))}
            </div>

            {paymentMethod === "gcash" && (
              <div className="animate-fade-up border border-[#d0cfc8] p-5">
                <p className="font-display text-lg font-bold uppercase">
                  Secure GCash checkout
                </p>
                <p className="mt-4 font-mono text-xs leading-5 text-gray-500">
                  You will be redirected to the payment provider after the order
                  is created. Payment is confirmed only after a verified webhook
                  is received.
                </p>
              </div>
            )}

            {paymentMethod === "cod" && (
              <div className="animate-fade-up border border-[#d0cfc8] p-4">
                <p className="font-display text-lg font-bold uppercase">
                  Cash on delivery
                </p>
                <p className="mt-1 font-mono text-xs leading-5 text-gray-500">
                  Prepare the exact order total when the parcel arrives.
                  Availability may vary by delivery area.
                </p>
              </div>
            )}

            <label
              className={`flex cursor-pointer items-start gap-3 border p-4 ${
                paymentErrors.terms ? "border-red-500" : "border-[#d0cfc8]"
              }`}
            >
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked)
                  setPaymentErrors((current) => ({
                    ...current,
                    terms: undefined,
                  }))
                }}
                className="mt-0.5 h-4 w-4 accent-black"
              />
              <span className="font-mono text-xs leading-5 text-gray-500">
                I confirm the shipping details, order total, and 30-day return
                terms.
              </span>
            </label>
            {paymentErrors.terms && (
              <p className="-mt-2 font-mono text-xs text-red-600">
                {paymentErrors.terms}
              </p>
            )}

            <div className="pt-4 border-t border-[#d0cfc8] flex flex-col sm:flex-row justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep("shipping")}
                className="font-mono text-xs text-gray-500 hover:text-site-fg underline"
              >
                ← Back to Shipping
              </button>
              <button
                type="submit"
                className="min-w-56 bg-black text-white font-display font-bold uppercase text-sm tracking-widest px-10 py-4 hover:bg-gray-900 transition-colors"
              >
                {`Review Order · ${format(total)}`}
              </button>
            </div>
          </form>

          {/* Order summary sidebar */}
          <div className="lg:col-span-2">
            <div className="border border-[#d0cfc8] p-5">
              <h3 className="font-display font-bold uppercase text-sm mb-4">
                Order Summary
              </h3>
              <div className="space-y-2 text-sm font-mono">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Shipping to</span>
                  <span className="text-right">
                    {shipping.city}, {shipping.country}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Subtotal</span>
                  <span>{format(subtotal)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Shipping</span>
                  <span>
                    {shippingCost === 0 ? "FREE" : format(shippingCost)} ·{" "}
                    {deliveryEstimate}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Payment</span>
                  <span>
                    {paymentMethod === "gcash" ? "GCash" : "Cash on delivery"}
                  </span>
                </div>
              </div>
              <div className="pt-3 border-t border-[#d0cfc8] mt-3 flex justify-between">
                <span className="font-display font-bold uppercase">Total</span>
                <span className="font-display font-bold">{format(total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (step === "review") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-8">
        <StepIndicator current="review" />
        <div className="mb-8">
          <p className="font-mono text-xs uppercase tracking-[0.24em] text-gray-400">
            Final check
          </p>
          <h1 className="mt-2 font-display text-5xl font-black uppercase leading-none">
            Review your order.
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-gray-500">
            Confirm to save the order. GCash orders continue to the secure
            payment provider; COD orders remain pending until collection.
          </p>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <section className="border border-[#d0cfc8] p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[0.65rem] uppercase tracking-widest text-gray-400">
                  Deliver to
                </p>
                <p className="mt-3 font-display text-lg font-bold uppercase">
                  {shipping.firstName} {shipping.lastName}
                </p>
                <p className="mt-1 font-mono text-xs leading-5 text-gray-500">
                  {shipping.address}
                  <br />
                  {shipping.city}, {shipping.country} {shipping.zip}
                  <br />
                  {shipping.email}
                </p>
              </div>
              <button
                onClick={() => setStep("shipping")}
                className="font-mono text-xs underline underline-offset-4"
              >
                Edit
              </button>
            </div>
          </section>
          <section className="border border-[#d0cfc8] p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[0.65rem] uppercase tracking-widest text-gray-400">
                  Payment & delivery
                </p>
                <p className="mt-3 font-display text-lg font-bold uppercase">
                  {paymentMethod === "gcash" ? "GCash QR" : "Cash on delivery"}
                </p>
                <p className="mt-1 font-mono text-xs leading-5 text-gray-500">
                  {paymentMethod === "gcash"
                    ? "Payment status: pending · provider verification required"
                    : "Payment due on delivery"}
                  <br />
                  {deliveryMethod === "express" ? "Express" : "Standard"}{" "}
                  delivery
                  <br />
                  Estimated {deliveryEstimate}
                </p>
              </div>
              <button
                onClick={() => setStep("payment")}
                className="font-mono text-xs underline underline-offset-4"
              >
                Edit
              </button>
            </div>
          </section>
        </div>
        <section className="mt-5 border border-[#d0cfc8]">
          {items.map((item) => (
            <div
              key={`${item.id}-${item.selectedSize}-${item.selectedColor}`}
              className="flex items-center gap-4 border-b border-[#d0cfc8] p-4 last:border-0"
            >
              <ImageWithFallback
                src={item.images[0]}
                alt=""
                className="h-16 w-14 object-cover grayscale"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display font-bold uppercase">
                  {item.name}
                </p>
                <p className="font-mono text-xs text-gray-500">
                  {item.selectedSize} · {item.selectedColor} · Qty {item.qty}
                </p>
              </div>
              <span className="font-mono text-sm">
                {format(item.price * item.qty)}
              </span>
            </div>
          ))}
        </section>
        <div className="mt-5 border border-black bg-black p-5 text-white">
          {orderError && (
            <p
              role="alert"
              className="mb-4 border-l-2 border-white px-4 py-3 font-mono text-xs leading-5 text-white/80"
            >
              {orderError}
            </p>
          )}
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[0.65rem] uppercase tracking-widest text-white/50">
                Order total
              </p>
              <p className="mt-1 font-display text-3xl font-black">
                {format(total)}
              </p>
            </div>
            <button
              disabled={processingOrder}
              onClick={confirmOrder}
              className="bg-white px-7 py-4 font-display text-sm font-bold uppercase tracking-widest text-black transition-opacity hover:opacity-80 disabled:cursor-wait disabled:opacity-60"
            >
              {processingOrder
                ? "Processing..."
                : paymentMethod === "gcash"
                  ? "Continue to secure payment"
                  : "Confirm COD order"}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Confirmation
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-8 py-16 text-center">
      <StepIndicator current="confirm" />
      <div className="w-16 h-16 bg-black rounded-full flex items-center justify-center mx-auto mb-6">
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <path
            d="M5 14L11 20L23 8"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <p className="font-mono text-xs tracking-[0.3em] text-gray-400 mb-2">
        ORDER RECORDED · PAYMENT PENDING
      </p>
      <h1 className="font-display font-black uppercase text-5xl leading-none mb-3">
        Thank You.
      </h1>
      <p className="mb-3 font-mono text-xs text-gray-500">
        Your COD order was recorded. Payment is collected when the parcel is
        delivered and no shipment is scheduled until the order is confirmed.
      </p>
      <p className="text-gray-500 mb-2">
        Order{" "}
        <span className="font-mono font-bold text-black">
          {confirmedOrder?.orderNumber}
        </span>{" "}
        was saved as pending.
      </p>
      <p className="text-gray-500 mb-8">
        No shipment or delivery booking was created for this pending order.
        Delivery estimates are provided by the fulfillment policy.
      </p>
      <div className="border border-[#d0cfc8] p-6 text-left mb-8">
        <div className="grid grid-cols-2 gap-4 font-mono text-xs">
          <div>
            <p className="text-gray-400 mb-1">Shipping to</p>
            <p>
              {shipping.firstName} {shipping.lastName}
            </p>
            <p className="text-gray-500">{shipping.address}</p>
            {shipping.country === "Philippines" && (
              <p className="text-gray-500">
                {shipping.barangay}, {shipping.province}
              </p>
            )}
            <p className="text-gray-500">
              {shipping.city}, {shipping.country} {shipping.zip}
            </p>
          </div>
          <div>
            <p className="text-gray-400 mb-1">Order total</p>
            <p className="font-bold text-lg">
              {format(confirmedOrder?.total ?? total)}
            </p>
            <p className="text-gray-500">
              {(confirmedOrder?.shippingCost ?? shippingCost) === 0
                ? "Free shipping"
                : `${format(confirmedOrder?.shippingCost ?? shippingCost)} shipping`}
            </p>
            <p className="text-gray-500">
              {deliveryMethod === "express" ? "Express" : "Standard"} ·{" "}
              {deliveryEstimate}
            </p>
            <p className="mt-1 text-gray-500">
              Payment status: pending ·{" "}
              {(confirmedOrder?.method ?? paymentMethod) === "gcash"
                ? "provider verification required"
                : "due on delivery"}
            </p>
            <p className="mt-1 text-gray-500">
              Internal reference: {confirmedOrder?.paymentReference}
            </p>
          </div>
        </div>
      </div>
      <div className="flex gap-3 justify-center flex-wrap">
        <Link
          to={`/account/orders/${confirmedOrder?.orderId}`}
          className="bg-black text-white font-display font-bold uppercase text-xs tracking-widest px-8 py-4 hover:bg-gray-900 transition-colors"
        >
          View receipt
        </Link>
        <Link
          to="/"
          className="border border-black font-display font-bold uppercase text-xs tracking-widest px-8 py-4 hover:bg-black hover:text-white transition-colors"
        >
          Back to Home
        </Link>
        <Link
          to="/shop"
          className="border border-black font-display font-bold uppercase text-xs tracking-widest px-8 py-4 hover:bg-black hover:text-white transition-colors"
        >
          Keep Shopping
        </Link>
      </div>
    </div>
  )
}

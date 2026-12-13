import { getSupabaseClient } from "../lib/supabase"

import { ANIME_SERIES, ANIME_SERIES_STORIES } from "./animeCatalog"

export type Size = "XS" | "S" | "M" | "L" | "XL" | "One Size" | "Standard" | "Deluxe"

export type Category = "All" | "Hoodies" | "T-Shirts" | "Jackets" | "Knitwear" | "Bottoms" | "Accessories" | "Figurines" | "Collectibles" | "Home & Print"

export type Audience = "Men" | "Women"

export interface Product {
  id: number

  slug?: string

  name: string

  series: string

  seriesSlug: string

  price: number

  category: string

  images: string[]

  tag?: string

  sizes: Size[]

  stock: Partial<Record<Size, number>>

  description: string

  details: string[]

  materials: string

  audience: Audience[]

  fit: string

  modelInfo: string

  weight: string

  origin: string

  artwork: string

  care: string[]

  colors?: string[]

  fitScale?: 1 | 2 | 3 | 4 | 5

  department?: "Apparel" | "Merchandise"

  optionLabel?: "Size" | "Edition" | "Format"

  colorLabel?: "Color" | "Finish" | "Edition"
}

export function getDefaultProductOption(product: Product): Size {
  if (product.department === "Merchandise") return product.sizes[0]

  return product.sizes.includes("M") ? "M" : product.sizes[0]
}

export function hasAvailableStock(product: Product, size?: Size): boolean {
  if (size) return (product.stock[size] ?? 0) > 0

  return product.sizes.some((option) => (product.stock[option] ?? 0) > 0)
}

export const REVIEWS: Record<number, {
  author: string

  rating: number

  text: string

  date: string
}[]> = {}

export function getProductRating(productId: number) {
  const reviews = REVIEWS[productId] ?? []

  if (!reviews.length) return { rating: 0, count: 0 }

  return {
    rating:
      reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length,

    count: reviews.length,
  }
}

export const PRODUCTS: Product[] = []

export const SERIES_LIST = ANIME_SERIES

export const SERIES_STORIES = ANIME_SERIES_STORIES

export function getFeaturedProducts(
  products: readonly Product[] = PRODUCTS,
): Product[] {
  return SERIES_LIST.map((series) =>
    products.find((product) => product.seriesSlug === series.slug),
  )
    .filter((product): product is Product => product !== undefined)
    .slice(0, 8)
}

export const CATEGORIES: Category[] = [
  "All",

  "Hoodies",

  "T-Shirts",

  "Figurines",

  "Collectibles",

  "Home & Print",
]

const SIZE_VALUES = new Set<string>([
  "XS",

  "S",

  "M",

  "L",

  "XL",

  "One Size",

  "Standard",

  "Deluxe",
])

interface SupabaseProductRow {
  id: number

  slug: string

  name: string

  series: string

  series_slug: string

  price: number

  category: string

  images: string[]

  tag: string | null

  sizes: string[]

  description: string

  details: string[]

  materials: string

  audience: string[]

  fit: string

  model_info: string

  weight: string

  origin: string

  artwork: string

  care: string[]

  colors: string[] | null

  fit_scale: number | null

  department: string | null

  option_label: string | null

  color_label: string | null

  is_active: boolean
}

interface SupabaseProductVariantRow {
  product_id: number

  size: string

  stock: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string"
}

function isProductRow(value: unknown): value is SupabaseProductRow {
  if (!isRecord(value)) return false

  return (
    Number.isInteger(value.id) &&
    typeof value.slug === "string" &&
    typeof value.name === "string" &&
    typeof value.series === "string" &&
    typeof value.series_slug === "string" &&
    typeof value.price === "number" &&
    Number.isFinite(value.price) &&
    typeof value.category === "string" &&
    isStringArray(value.images) &&
    isNullableString(value.tag) &&
    isStringArray(value.sizes) &&
    typeof value.description === "string" &&
    isStringArray(value.details) &&
    typeof value.materials === "string" &&
    isStringArray(value.audience) &&
    typeof value.fit === "string" &&
    typeof value.model_info === "string" &&
    typeof value.weight === "string" &&
    typeof value.origin === "string" &&
    typeof value.artwork === "string" &&
    isStringArray(value.care) &&
    (value.colors === null || isStringArray(value.colors)) &&
    (value.fit_scale === null || Number.isInteger(value.fit_scale)) &&
    isNullableString(value.department) &&
    isNullableString(value.option_label) &&
    isNullableString(value.color_label) &&
    typeof value.is_active === "boolean"
  )
}

function isProductVariantRow(
  value: unknown,
): value is SupabaseProductVariantRow {
  return (
    isRecord(value) &&
    Number.isInteger(value.product_id) &&
    typeof value.size === "string" &&
    Number.isInteger(value.stock) &&
    Number(value.stock) >= 0
  )
}

function readRows<T>(
  value: unknown,

  isRow: (item: unknown) => item is T,

  source: string,
): T[] {
  if (!Array.isArray(value) || !value.every(isRow)) {
    throw new Error(`Supabase returned invalid ${source} data.`)
  }

  return value
}

function readProductSize(value: string): Size {
  if (!SIZE_VALUES.has(value)) {
    throw new Error(`Unknown product size received from Supabase: ${value}`)
  }

  return value as Size
}

function readAudience(value: string): Audience {
  if (value !== "Men" && value !== "Women") {
    throw new Error(`Unknown product audience received from Supabase: ${value}`)
  }

  return value
}

function readFitScale(value: number | null): Product["fitScale"] {
  switch (value) {
    case null:
      return undefined

    case 1:
      return 1

    case 2:
      return 2

    case 3:
      return 3

    case 4:
      return 4

    case 5:
      return 5

    default:
      throw new Error(
        `Unknown product fit scale received from Supabase: ${value}`,
      )
  }
}

function readDepartment(value: string | null): Product["department"] {
  if (value === null) return undefined

  if (value === "Apparel" || value === "Merchandise") return value

  throw new Error(`Unknown product department received from Supabase: ${value}`)
}

function readOptionLabel(value: string | null): Product["optionLabel"] {
  if (value === null) return undefined

  if (value === "Size" || value === "Edition" || value === "Format")
    return value

  throw new Error(
    `Unknown product option label received from Supabase: ${value}`,
  )
}

function readColorLabel(value: string | null): Product["colorLabel"] {
  if (value === null) return undefined

  if (value === "Color" || value === "Finish" || value === "Edition")
    return value

  throw new Error(
    `Unknown product color label received from Supabase: ${value}`,
  )
}

export async function hydrateProductCatalog(): Promise<void> {
  const client = getSupabaseClient()

  const productData: unknown[] = []

  for (let offset = 0; ; offset += 500) {
    const { data, count, error } = await client

      .from("products")

      .select("*", { count: "exact" })

      .eq("is_active", true)

      .order("id")

      .range(offset, offset + 499)

    if (error) throw error

    if (count === null) throw new Error("Unable to count active products.")

    const rows = data ?? []

    productData.push(...rows)

    if (offset + rows.length >= count) break

    if (rows.length === 0) {
      throw new Error(
        "Product catalog pagination stopped before all rows loaded.",
      )
    }
  }

  const productRows = readRows(productData, isProductRow, "product catalog")

  if (productRows.length === 0) {
    throw new Error(
      "The Supabase catalog is empty. Run the storefront migration first.",
    )
  }

  const variantData: unknown[] = []

  for (let offset = 0; ; offset += 500) {
    const { data, count, error } = await client

      .from("product_variants")

      .select("product_id, size, stock", { count: "exact" })

      .order("product_id")

      .order("size")

      .range(offset, offset + 499)

    if (error) throw error

    if (count === null) throw new Error("Unable to count product inventory.")

    const rows = data ?? []

    variantData.push(...rows)

    if (offset + rows.length >= count) break

    if (rows.length === 0) {
      throw new Error("Inventory pagination stopped before all rows loaded.")
    }
  }

  const variants = readRows(
    variantData,

    isProductVariantRow,

    "product inventory",
  )

  const stockByProduct = new Map<number, Partial<Record<Size, number>>>()

  for (const product of productRows) {
    stockByProduct.set(product.id, {})
  }

  for (const variant of variants) {
    const stock = stockByProduct.get(variant.product_id)

    if (!stock) continue

    const size = readProductSize(variant.size)

    if (Object.prototype.hasOwnProperty.call(stock, size)) {
      throw new Error(
        `Duplicate inventory size ${size} for product ${variant.product_id}.`,
      )
    }

    stock[size] = variant.stock
  }

  const databaseProducts: Product[] = productRows.map((row) => {
    const sizes = row.sizes.map(readProductSize)

    const stock = stockByProduct.get(row.id)

    if (
      !stock ||
      sizes.some((size) => !Object.prototype.hasOwnProperty.call(stock, size))
    ) {
      throw new Error(
        `Product ${row.id} is missing one or more inventory variants.`,
      )
    }

    return {
      id: row.id,

      slug: row.slug,

      name: row.name,

      series: row.series,

      seriesSlug: row.series_slug,

      price: row.price,

      category: row.category,

      images: row.images,

      tag: row.tag ?? undefined,

      sizes,

      stock,

      description: row.description,

      details: row.details,

      materials: row.materials,

      audience: row.audience.map(readAudience),

      fit: row.fit,

      modelInfo: row.model_info,

      weight: row.weight,

      origin: row.origin,

      artwork: row.artwork,

      care: row.care,

      colors: row.colors ?? undefined,

      fitScale: readFitScale(row.fit_scale),

      department: readDepartment(row.department),

      optionLabel: readOptionLabel(row.option_label),

      colorLabel: readColorLabel(row.color_label),
    }
  })

  PRODUCTS.splice(0, PRODUCTS.length, ...databaseProducts)
}

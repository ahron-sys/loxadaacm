import { useEffect, useState, type FormEvent } from "react"
import { Link } from "react-router"

import {
  SERIES_LIST,
  type Audience,
  type Category,
  type Product,
  type Size,
} from "../data/products"

import ImageWithFallback from "../components/ImageWithFallback"

import { getSupabaseClient } from "../lib/supabase"

const IMAGE_BUCKET = "product-images"

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const MAX_IMAGES = 8

const PAGE_SIZE = 500

const PRODUCT_CATEGORIES: Exclude<Category, "All">[] = [
  "Hoodies",

  "T-Shirts",

  "Jackets",

  "Knitwear",

  "Bottoms",

  "Accessories",

  "Figurines",

  "Collectibles",

  "Home & Print",
]

const SIZE_OPTIONS: Size[] = [
  "XS",

  "S",

  "M",

  "L",

  "XL",

  "One Size",

  "Standard",

  "Deluxe",
]

const AUDIENCE_OPTIONS: Audience[] = ["Men", "Women"]

const SOURCING_METHODS = [
  "wholesale",

  "custom_manufacturing",

  "print_on_demand",
] as const

const PRODUCT_DETAIL_FIELDS = [
  { label: "Materials", key: "materials" },

  { label: "Fit", key: "fit" },

  { label: "Model information", key: "modelInfo" },

  { label: "Weight", key: "weight" },

  { label: "Origin", key: "origin" },

  { label: "Artwork / rights note", key: "artwork" },
] as const

const DEPARTMENTS: NonNullable<Product["department"]>[] = [
  "Apparel",

  "Merchandise",
]

const OPTION_LABELS: NonNullable<Product["optionLabel"]>[] = [
  "Size",

  "Edition",

  "Format",
]

const COLOR_LABELS: NonNullable<Product["colorLabel"]>[] = [
  "Color",

  "Finish",

  "Edition",
]

type SourcingMethod = typeof SOURCING_METHODS[number]

interface SupplierOption {
  id: string

  legal_name: string

  verification_status: string
}

interface ProductForm {
  name: string

  slug: string

  seriesSlug: string

  category: string

  price: string

  tag: string

  description: string

  details: string

  materials: string

  audience: Audience[]

  fit: string

  modelInfo: string

  weight: string

  origin: string

  artwork: string

  care: string

  colors: string

  fitScale: string

  department: Product["department"] | ""

  optionLabel: Product["optionLabel"] | ""

  colorLabel: Product["colorLabel"] | ""

  sizes: Size[]

  stocks: Partial<Record<Size, string>>
}

function slugify(value: string) {
  return value

    .normalize("NFKD")

    .replace(/[\u0300-\u036f]/g, "")

    .toLowerCase()

    .trim()

    .replace(/[^a-z0-9]+/g, "-")

    .replace(/^-+|-+$/g, "")
}

function linesToList(value: string) {
  return value

    .split(/\r?\n/)

    .map((line) => line.trim())

    .filter(Boolean)
}

function createForm(product: Product | null): ProductForm {
  const sizes = product?.sizes ?? ["M"]

  return {
    name: product?.name ?? "",

    slug: product?.slug ?? (product ? slugify(product.name) : ""),

    seriesSlug: product?.seriesSlug ?? SERIES_LIST[0].slug,

    category: product?.category ?? "Hoodies",

    price: product ? String(product.price) : "",

    tag: product?.tag ?? "",

    description: product?.description ?? "",

    details: product?.details.join("\n") ?? "",

    materials: product?.materials ?? "",

    audience: product?.audience ?? [],

    fit: product?.fit ?? "",

    modelInfo: product?.modelInfo ?? "",

    weight: product?.weight ?? "",

    origin: product?.origin ?? "",

    artwork: product?.artwork ?? "",

    care: product?.care.join("\n") ?? "",

    colors: product?.colors?.join("\n") ?? "",

    fitScale: product?.fitScale ? String(product.fitScale) : "",

    department: product?.department ?? "",

    optionLabel: product?.optionLabel ?? "",

    colorLabel: product?.colorLabel ?? "",

    sizes,

    stocks: product
      ? Object.fromEntries(
          sizes.map((size) => [size, String(product.stock[size] ?? 0)]),
        )
      : { M: "0" },
  }
}

export default function ProductEditor({
  product,

  onClose,

  onSaved,
}: {
  product: Product | null

  onClose: () => void

  onSaved: () => Promise<void>
}) {
  const [form, setForm] = useState(() => createForm(product))

  const [slugEdited, setSlugEdited] = useState(Boolean(product))

  const [imageUrls, setImageUrls] = useState(product?.images ?? [])

  const [imageFiles, setImageFiles] = useState<File[]>([])

  const [suppliers, setSuppliers] = useState<SupplierOption[]>([])

  const [supplierError, setSupplierError] = useState("")

  const [supplierId, setSupplierId] = useState("")

  const [supplierSku, setSupplierSku] = useState("")

  const [authorizationReference, setAuthorizationReference] = useState("")

  const [sourcingMethod, setSourcingMethod] =
    useState<SourcingMethod>("wholesale")

  const [unitCost, setUnitCost] = useState("")

  const [minimumOrderQuantity, setMinimumOrderQuantity] = useState("")

  const [leadTimeDays, setLeadTimeDays] = useState("")

  const [saving, setSaving] = useState(false)

  const [error, setError] = useState("")

  useEffect(() => {
    let active = true

    const loadSuppliers = async () => {
      const client = getSupabaseClient()

      const rows: SupplierOption[] = []

      for (let offset = 0; ; offset += PAGE_SIZE) {
        const {
          data,
          count,
          error: queryError,
        } = await client

          .from("supplier_registry")

          .select("id, legal_name, verification_status", { count: "exact" })

          .eq("is_synthetic", false)

          .order("legal_name")

          .order("id")

          .range(offset, offset + PAGE_SIZE - 1)

        if (queryError) throw queryError

        if (count === null) throw new Error("Unable to count suppliers.")

        rows.push(...(data ?? []))

        if (offset + (data?.length ?? 0) >= count) break

        if (!data?.length) {
          throw new Error("Supplier loading stopped before all rows loaded.")
        }
      }

      if (active) setSuppliers(rows)
    }

    void loadSuppliers().catch((loadError: unknown) => {
      if (active) {
        setSupplierError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load suppliers.",
        )
      }
    })

    return () => {
      active = false
    }
  }, [])

  function updateField<K extends keyof ProductForm>(
    key: K,

    value: ProductForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function toggleSize(size: Size) {
    setForm((current) => {
      const sizes = current.sizes.includes(size)
        ? current.sizes.filter((item) => item !== size)
        : [...current.sizes, size]

      return {
        ...current,

        sizes,

        stocks: {
          ...current.stocks,

          [size]: current.stocks[size] ?? "0",
        },
      }
    })
  }

  function toggleAudience(audience: Audience) {
    setForm((current) => ({
      ...current,

      audience: current.audience.includes(audience)
        ? current.audience.filter((item) => item !== audience)
        : [...current.audience, audience],
    }))
  }

  function addImageFiles(files: File[]) {
    setError("")

    const allowedTypes = new Set([
      "image/jpeg",

      "image/png",

      "image/webp",

      "image/avif",
    ])

    const invalidFile = files.find(
      (file) => !allowedTypes.has(file.type) || file.size > MAX_IMAGE_BYTES,
    )

    if (invalidFile) {
      setError("Use JPEG, PNG, WebP, or AVIF images no larger than 5 MB each.")

      return
    }

    if (imageUrls.length + imageFiles.length + files.length > MAX_IMAGES) {
      setError(`A product can have up to ${MAX_IMAGES} images.`)

      return
    }

    setImageFiles((current) => [...current, ...files])
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setSaving(true)

    setError("")

    let uploadedPaths: string[] = []
    let databaseSaved = false
    let closeAfterSave = false

    const client = getSupabaseClient()

    const bucket = client.storage.from(IMAGE_BUCKET)

    try {
      const name = form.name.trim()

      const slug = slugify(form.slug)

      const price = Number(form.price)

      if (!name || !slug) throw new Error("Enter a product name and URL slug.")

      if (!Number.isFinite(price) || price <= 0) {
        throw new Error("Product price must be greater than zero.")
      }

      if (!form.description.trim()) {
        throw new Error("Enter a product description.")
      }

      if (!imageUrls.length && !imageFiles.length) {
        throw new Error("Add at least one product image.")
      }

      if (!product && !form.sizes.length) {
        throw new Error("Select at least one product size or edition.")
      }

      if (supplierId) {
        const cost = unitCost.trim() ? Number(unitCost) : null

        const minimum = minimumOrderQuantity.trim()
          ? Number(minimumOrderQuantity)
          : null

        const leadTime = leadTimeDays.trim() ? Number(leadTimeDays) : null

        if (cost !== null && (!Number.isFinite(cost) || cost < 0)) {
          throw new Error("Supplier unit cost must be zero or greater.")
        }

        if (
          minimum !== null &&
          (!Number.isSafeInteger(minimum) || minimum < 1)
        ) {
          throw new Error(
            "Minimum order quantity must be a positive whole number.",
          )
        }

        if (
          leadTime !== null &&
          (!Number.isSafeInteger(leadTime) || leadTime < 1)
        ) {
          throw new Error("Supplier lead time must be a positive whole number.")
        }
      }

      const uploadedUrls: string[] = []

      for (const file of imageFiles) {
        const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, "-")

        const path = `${slug}/${crypto.randomUUID()}-${safeFilename}`

        const { error: uploadError } = await bucket.upload(path, file, {
          cacheControl: "31536000",

          contentType: file.type,

          upsert: false,
        })

        if (uploadError) throw uploadError

        uploadedPaths.push(path)

        uploadedUrls.push(bucket.getPublicUrl(path).data.publicUrl)
      }

      const sizes = product ? product.sizes : form.sizes

      const productPayload = {
        name,

        slug,

        series: SERIES_LIST.find((series) => series.slug === form.seriesSlug)
          ?.name,

        series_slug: form.seriesSlug,

        price,

        category: form.category,

        images: [...imageUrls, ...uploadedUrls],

        tag: form.tag.trim() || null,

        sizes,

        description: form.description.trim(),

        details: linesToList(form.details),

        materials: form.materials.trim(),

        audience: form.audience,

        fit: form.fit.trim(),

        model_info: form.modelInfo.trim(),

        weight: form.weight.trim(),

        origin: form.origin.trim(),

        artwork: form.artwork.trim(),

        care: linesToList(form.care),

        colors: linesToList(form.colors),

        fit_scale: form.fitScale ? Number(form.fitScale) : null,

        department: form.department || null,

        option_label: form.optionLabel || null,

        color_label: form.colorLabel || null,
      }

      if (!productPayload.series)
        throw new Error("Select a valid product series.")

      const variants = product
        ? []
        : form.sizes.map((size) => {
            const stock = Number(form.stocks[size] ?? "0")

            if (!Number.isSafeInteger(stock) || stock < 0) {
              throw new Error(`Enter valid starting stock for ${size}.`)
            }

            return { size, stock }
          })

      const supplierSource = supplierId
        ? {
            supplier_id: supplierId,

            supplier_sku: supplierSku.trim() || null,

            authorization_reference: authorizationReference.trim() || null,

            sourcing_method: sourcingMethod,

            quoted_unit_cost_php: unitCost.trim() || null,

            minimum_order_quantity: minimumOrderQuantity.trim() || null,

            lead_time_days: leadTimeDays.trim() || null,
          }
        : null

      const { error: saveError } = await client.rpc("save_catalog_product", {
        p_product_id: product?.id ?? null,

        p_product: productPayload,

        p_variants: variants,

        p_supplier_source: supplierSource,
      })

      if (saveError) throw saveError

      databaseSaved = true

      await onSaved()
      closeAfterSave = true
    } catch (saveError) {
      let message =
        saveError instanceof Error
          ? saveError.message
          : "Unable to save product details."

      if (!databaseSaved && uploadedPaths.length) {
        const { error: cleanupError } = await bucket.remove(uploadedPaths)

        if (cleanupError) {
          message = `${message} Uploaded image cleanup failed: ${cleanupError.message}`
        }
      }

      setError(
        databaseSaved
          ? `Product saved, but refreshing the catalog failed: ${message}`
          : message,
      )
    } finally {
      setSaving(false)
    }
    if (closeAfterSave) onClose()
  }

  const inputClass =
    "w-full border border-black/20 bg-transparent px-3 py-2.5 font-mono text-xs outline-none focus:border-black"

  return (
    <section className="mb-6 border border-black/20 bg-white/70 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
            Catalog management · database-backed
          </p>
          <h3 className="mt-1 font-display text-2xl font-black uppercase">
            {product ? "Edit product" : "Add product"}
          </h3>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-black/55">
            Product changes save to Supabase. Uploaded images are public
            storefront assets; only managers can upload them.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="border border-black/20 px-3 py-2 font-mono text-xs uppercase hover:bg-black hover:text-white disabled:opacity-50"
        >
          Close
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 border-l-2 border-red-700 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {supplierError && (
        <p
          role="alert"
          className="mt-4 border-l-2 border-red-700 px-4 py-3 text-sm text-red-800"
        >
          Supplier choices could not be loaded: {supplierError}
        </p>
      )}
      <form
        className="mt-5 space-y-6"
        onSubmit={(event: FormEvent<HTMLFormElement>) =>
          void saveProduct(event)
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Product name
            </span>
            <input
              required
              value={form.name}
              maxLength={120}
              onChange={(event) => {
                const name = event.target.value

                setForm((current) => ({
                  ...current,

                  name,

                  slug: slugEdited ? current.slug : slugify(name),
                }))
              }}
              className={inputClass}
            />
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              URL slug
            </span>
            <input
              required
              value={form.slug}
              maxLength={160}
              onChange={(event) => {
                setSlugEdited(true)

                updateField("slug", event.target.value)
              }}
              className={inputClass}
            />
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Series
            </span>
            <select
              value={form.seriesSlug}
              onChange={(event) =>
                updateField("seriesSlug", event.target.value)
              }
              className={inputClass}
            >
              {SERIES_LIST.map((series) => (
                <option key={series.slug} value={series.slug}>
                  {series.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Category
            </span>
            <select
              value={form.category}
              onChange={(event) => updateField("category", event.target.value)}
              className={inputClass}
            >
              {PRODUCT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Price (PHP)
            </span>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={form.price}
              onChange={(event) => updateField("price", event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Tag (optional)
            </span>
            <input
              value={form.tag}
              maxLength={40}
              onChange={(event) => updateField("tag", event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="space-y-2 sm:col-span-2 xl:col-span-3">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Description
            </span>
            <textarea
              required
              rows={3}
              value={form.description}
              maxLength={2000}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
              className={inputClass}
            />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {PRODUCT_DETAIL_FIELDS.map(({ label, key }) => (
            <label key={key} className="space-y-2">
              <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                {label}
              </span>
              <input
                required
                value={form[key]}
                maxLength={500}
                onChange={(event) => updateField(key, event.target.value)}
                className={inputClass}
              />
            </label>
          ))}
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Details (one per line)
            </span>
            <textarea
              rows={3}
              value={form.details}
              onChange={(event) => updateField("details", event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Care instructions (one per line)
            </span>
            <textarea
              rows={3}
              value={form.care}
              onChange={(event) => updateField("care", event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Colors (one per line)
            </span>
            <textarea
              rows={3}
              value={form.colors}
              onChange={(event) => updateField("colors", event.target.value)}
              className={inputClass}
            />
          </label>
          <div className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Audience
            </span>
            <div className="flex gap-4 py-2">
              {AUDIENCE_OPTIONS.map((audience) => (
                <label
                  key={audience}
                  className="flex items-center gap-2 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={form.audience.includes(audience)}
                    onChange={() => toggleAudience(audience)}
                  />
                  {audience}
                </label>
              ))}
            </div>
          </div>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Fit scale
            </span>
            <select
              value={form.fitScale}
              onChange={(event) => updateField("fitScale", event.target.value)}
              className={inputClass}
            >
              <option value="">Not specified</option>
              {[1, 2, 3, 4, 5].map((fit) => (
                <option key={fit} value={fit}>
                  {fit}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Department
            </span>
            <select
              value={form.department}
              onChange={(event) =>
                updateField(
                  "department",

                  event.target.value as ProductForm["department"],
                )
              }
              className={inputClass}
            >
              <option value="">Not specified</option>
              {DEPARTMENTS.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Option label
            </span>
            <select
              value={form.optionLabel}
              onChange={(event) =>
                updateField(
                  "optionLabel",

                  event.target.value as ProductForm["optionLabel"],
                )
              }
              className={inputClass}
            >
              <option value="">Not specified</option>
              {OPTION_LABELS.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-2">
            <span className="block font-mono text-[0.6rem] uppercase text-black/50">
              Color label
            </span>
            <select
              value={form.colorLabel}
              onChange={(event) =>
                updateField(
                  "colorLabel",

                  event.target.value as ProductForm["colorLabel"],
                )
              }
              className={inputClass}
            >
              <option value="">Not specified</option>
              {COLOR_LABELS.map((label) => (
                <option key={label} value={label}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-3">
          <div>
            <h4 className="font-mono text-xs uppercase tracking-wider">
              Product images
            </h4>
            <p className="mt-1 text-xs text-black/55">
              Upload up to {MAX_IMAGES} JPEG, PNG, WebP, or AVIF images (5 MB
              each). Uploaded assets are public product images.
            </p>
          </div>
          {imageUrls.length > 0 && (
            <ul className="space-y-2">
              {imageUrls.map((url, index) => (
                <li
                  key={`${url}-${index}`}
                  className="flex items-center justify-between gap-3 border border-black/10 px-3 py-2"
                >
                  <ImageWithFallback
                    src={url}
                    alt={`Product image ${index + 1}`}
                    className="h-12 w-12 shrink-0 object-cover"
                  />
                  <span className="truncate font-mono text-[0.65rem]">
                    Current image {index + 1}
                  </span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      setImageUrls((current) =>
                        current.filter((_, itemIndex) => itemIndex !== index),
                      )
                    }
                    className="font-mono text-[0.6rem] uppercase underline underline-offset-2"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            multiple
            disabled={
              saving || imageUrls.length + imageFiles.length >= MAX_IMAGES
            }
            onChange={(event) =>
              addImageFiles(Array.from(event.target.files ?? []))
            }
            className="block max-w-full font-mono text-xs"
          />
          {imageFiles.length > 0 && (
            <ul className="space-y-2">
              {imageFiles.map((file, index) => (
                <li
                  key={`${file.name}-${index}`}
                  className="flex items-center justify-between gap-3 border border-black/10 px-3 py-2"
                >
                  <span className="truncate font-mono text-[0.65rem]">
                    {file.name}
                  </span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      setImageFiles((current) =>
                        current.filter((_, fileIndex) => fileIndex !== index),
                      )
                    }
                    className="font-mono text-[0.6rem] uppercase underline underline-offset-2"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!product && (
          <div className="space-y-4 border-t border-black/10 pt-5">
            <div>
              <h4 className="font-mono text-xs uppercase tracking-wider">
                Sizes and starting stock
              </h4>
              <p className="mt-1 text-xs text-black/55">
                New variants start with the counts entered here. Stock remains
                editable in Inventory after creation.
              </p>
            </div>
            <div className="flex flex-wrap gap-4">
              {SIZE_OPTIONS.map((size) => (
                <label key={size} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={form.sizes.includes(size)}
                    onChange={() => toggleSize(size)}
                  />
                  {size}
                </label>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {form.sizes.map((size) => (
                <label key={size} className="space-y-2">
                  <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                    {size} starting units
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.stocks[size] ?? "0"}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,

                        stocks: {
                          ...current.stocks,

                          [size]: event.target.value,
                        },
                      }))
                    }
                    className={inputClass}
                  />
                </label>
              ))}
            </div>
          </div>
        )}
        {product && (
          <p className="border-l-2 border-black/20 px-4 py-3 text-xs text-black/55">
            Existing size variants and stock are unchanged here. Edit stock in
            Inventory; variant options are kept aligned with existing orders.
          </p>
        )}

        {!product && (
          <div className="space-y-4 border-t border-black/10 pt-5">
            <div>
              <h4 className="font-mono text-xs uppercase tracking-wider">
                Supplier link (optional)
              </h4>
              <p className="mt-1 text-xs text-black/55">
                A linked source is saved as pending verification. Purchase
                orders stay blocked until the supplier and authorization
                evidence are reviewed.
              </p>
            </div>
            {!suppliers.length && !supplierError && (
              <p className="border-l-2 border-amber-700 px-4 py-3 text-xs leading-5 text-amber-950">
                No operational suppliers are registered yet.{" "}
                <Link
                  to="/admin?section=suppliers"
                  className="font-semibold underline underline-offset-2"
                >
                  Register a supplier
                </Link>{" "}
                before linking this product to a vendor.
              </p>
            )}
            <label className="block max-w-xl space-y-2">
              <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                Supplier
              </span>
              <select
                value={supplierId}
                onChange={(event) => setSupplierId(event.target.value)}
                className={inputClass}
              >
                <option value="">Add supplier source later</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.legal_name} ·{" "}
                    {supplier.verification_status.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </label>
            {supplierId && (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <label className="space-y-2">
                  <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                    Sourcing method
                  </span>
                  <select
                    value={sourcingMethod}
                    onChange={(event) => {
                      const method = SOURCING_METHODS.find(
                        (candidate) => candidate === event.target.value,
                      )

                      if (method) setSourcingMethod(method)
                    }}
                    className={inputClass}
                  >
                    {SOURCING_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {method.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-2">
                  <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                    Supplier SKU (optional)
                  </span>
                  <input
                    value={supplierSku}
                    maxLength={100}
                    onChange={(event) => setSupplierSku(event.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="space-y-2">
                  <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                    Authorization reference (optional)
                  </span>
                  <input
                    value={authorizationReference}
                    maxLength={200}
                    onChange={(event) =>
                      setAuthorizationReference(event.target.value)
                    }
                    className={inputClass}
                  />
                </label>
                <label className="space-y-2">
                  <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                    Quoted unit cost PHP
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={unitCost}
                    onChange={(event) => setUnitCost(event.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="space-y-2">
                  <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                    Minimum order quantity
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={minimumOrderQuantity}
                    onChange={(event) =>
                      setMinimumOrderQuantity(event.target.value)
                    }
                    className={inputClass}
                  />
                </label>
                <label className="space-y-2">
                  <span className="block font-mono text-[0.6rem] uppercase text-black/50">
                    Supplier lead time in days
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={leadTimeDays}
                    onChange={(event) => setLeadTimeDays(event.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-3 border-t border-black/10 pt-5">
          <button
            type="submit"
            disabled={saving}
            className="border border-black bg-black px-5 py-3 font-mono text-xs uppercase tracking-wider text-white hover:bg-black/80 disabled:opacity-50"
          >
            {saving ? "Saving…" : product ? "Save product" : "Create product"}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="border border-black/20 px-5 py-3 font-mono text-xs uppercase tracking-wider hover:bg-black hover:text-white disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  )
}

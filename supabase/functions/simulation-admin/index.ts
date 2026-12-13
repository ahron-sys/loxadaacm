import {
  getAuthenticatedUser,
  getSupabaseConfig,
  jsonResponse,
  supabaseRequest,
} from "../_shared/supabase.ts"

interface ProfileRow {
  id: string

  role: string

  is_synthetic: boolean

  simulation_batch_id: string | null
}

interface ProductRow {
  id: number

  name: string

  slug: string

  price: number

  category: string

  colors: string[] | null

  is_active: boolean
}

interface VariantRow {
  id: string

  product_id: number

  size: string

  stock: number

  reserved_stock: number

  virtual_stock?: number

  virtual_reserved_stock?: number

  batch_available_stock?: number
}

interface VirtualInventoryRow {
  product_variant_id: string

  virtual_stock: number

  virtual_reserved_stock: number
}

interface InventoryLotRow {
  product_variant_id: string

  quantity_remaining: number

  reserved_remaining: number
}

interface SupplierRow {
  id: string

  supplier_code: string

  is_synthetic: boolean

  simulation_batch_id: string
}

interface SourceRow {
  id: string

  supplier_id: string

  product_id: number

  sourcing_method: string

  source_status: string

  is_synthetic: boolean

  simulation_batch_id: string
}

interface CustomerRow {
  id: string

  is_synthetic: boolean

  simulation_batch_id: string
}

const MONTHLY_ORDERS: Record<number, number[]> = {
  2024: [25, 26, 28, 30, 31, 32, 33, 34, 36, 40, 50, 55],

  2025: [55, 58, 65, 68, 70, 72, 74, 76, 78, 82, 96, 106],

  2026: [80, 82, 84, 86, 88, 90, 92, 94, 96, 99, 97, 92],
}

const MONTHLY_RECEIPTS: Record<number, number[]> = {
  2024: [30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 95],

  2025: [80, 90, 100, 105, 110, 115, 120, 125, 130, 140, 145, 150],

  2026: [100, 110, 115, 120, 125, 130, 135, 140, 145, 150, 160, 170],
}

function randomSeed(seed: string, salt: string): number {
  let value = 2166136261

  for (const character of `${seed}:${salt}`) {
    value ^= character.charCodeAt(0)

    value = Math.imul(value, 16777619)
  }

  return value >>> 0
}

function randomInt(
  seed: string,
  salt: string,
  minimum: number,
  maximum: number,
) {
  const value = randomSeed(seed, salt)

  const range = maximum - minimum + 1

  return minimum + (value % range)
}

function isoAtMonth(year: number, month: number, day: number): string {
  const endDay =
    month === 12
      ? year === 2026
        ? 12
        : new Date(Date.UTC(year, month, 0)).getUTCDate()
      : new Date(Date.UTC(year, month, 0)).getUTCDate()

  const safeDay = Math.min(day, endDay)

  return new Date(Date.UTC(year, month - 1, safeDay, 12, 0, 0)).toISOString()
}

async function verifyAdmin(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  authorization: string | null,
) {
  const user = await getAuthenticatedUser(config, authorization)

  const response = await supabaseRequest(
    config,

    `/rest/v1/profiles?select=id,role,is_synthetic,simulation_batch_id&id=eq.${encodeURIComponent(user.id)}&limit=1`,
  )

  if (!response.ok) {
    throw new Error("Unable to verify simulation administrator.")
  }

  const profiles = (await response.json()) as ProfileRow[]

  if (!profiles[0] || !["admin", "manager"].includes(profiles[0].role)) {
    throw new Error("Simulation administrator access is required.")
  }

  return user
}

async function createBatch(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  seed: string,

  name: string,
) {
  const response = await supabaseRequest(
    config,

    "/rest/v1/simulation_batches?on_conflict=name,seed",

    {
      method: "POST",

      headers: { Prefer: "resolution=merge-duplicates,return=representation" },

      body: JSON.stringify({
        name,

        seed,

        reporting_start_date: "2024-01-01",

        reporting_end_date: "2026-12-12",

        status: "running",

        started_at: new Date().toISOString(),

        metadata: {
          activity_mode: "virtual_supplier_operations",

          customer_count: 0,

          supplier_count: 6,

          order_count: 0,

          reporting_period: "2024-01-01/2026-12-12",
        },
      }),
    },
  )

  if (!response.ok) {
    throw new Error(
      `Unable to create simulation batch: ${await response.text()}`,
    )
  }

  const rows = (await response.json()) as { id: string }[]

  if (rows[0]?.id) return rows[0].id

  const existing = await supabaseRequest(
    config,

    `/rest/v1/simulation_batches?select=id&name=eq.${encodeURIComponent(name)}&seed=eq.${encodeURIComponent(seed)}&limit=1`,
  )

  if (!existing.ok) {
    throw new Error("Unable to locate the simulation batch.")
  }

  const existingRows = (await existing.json()) as { id: string }[]

  if (!existingRows[0]) {
    throw new Error("Unable to resolve the simulation batch.")
  }

  return existingRows[0].id
}

async function generateSuppliers(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  batchId: string,
) {
  const suppliers = [
    {
      supplier_code: `SIM-${batchId.slice(0, 8)}-NLA`,

      legal_name: "Virtual Supplier - North Luzon Apparel",

      country: "Philippines",

      contact_name: "Virtual Apparel Operations",

      contact_email: `apparel@${batchId.slice(0, 8)}.synthetic.invalid`,

      contact_phone: "+63 2 7000 1001",

      website_url: null,

      lead_time_days: 12,

      verification_status: "active",

      is_synthetic: true,

      simulation_batch_id: batchId,
    },

    {
      supplier_code: `SIM-${batchId.slice(0, 8)}-CCG`,

      legal_name: "Virtual Supplier - Cebu Custom Garments",

      country: "Philippines",

      contact_name: "Virtual Garment Operations",

      contact_email: `garments@${batchId.slice(0, 8)}.synthetic.invalid`,

      contact_phone: "+63 32 7000 1002",

      website_url: null,

      lead_time_days: 16,

      verification_status: "active",

      is_synthetic: true,

      simulation_batch_id: batchId,
    },

    {
      supplier_code: `SIM-${batchId.slice(0, 8)}-SFW`,

      legal_name: "Virtual Supplier - Shogun Figure Works",

      country: "Japan",

      contact_name: "Virtual Figurine Operations",

      contact_email: `figures@${batchId.slice(0, 8)}.synthetic.invalid`,

      contact_phone: "+81 3 7000 1003",

      website_url: null,

      lead_time_days: 21,

      verification_status: "active",

      is_synthetic: true,

      simulation_batch_id: batchId,
    },

    {
      supplier_code: `SIM-${batchId.slice(0, 8)}-MLC`,

      legal_name: "Virtual Supplier - Manila Collectibles",

      country: "Philippines",

      contact_name: "Virtual Collectibles Operations",

      contact_email: `collectibles@${batchId.slice(0, 8)}.synthetic.invalid`,

      contact_phone: "+63 2 7000 1004",

      website_url: null,

      lead_time_days: 13,

      verification_status: "active",

      is_synthetic: true,

      simulation_batch_id: batchId,
    },

    {
      supplier_code: `SIM-${batchId.slice(0, 8)}-KPH`,

      legal_name: "Virtual Supplier - Kawaii Print and Home Lab",

      country: "Philippines",

      contact_name: "Virtual Print Operations",

      contact_email: `print@${batchId.slice(0, 8)}.synthetic.invalid`,

      contact_phone: "+63 46 7000 1005",

      website_url: null,

      lead_time_days: 14,

      verification_status: "active",

      is_synthetic: true,

      simulation_batch_id: batchId,
    },

    {
      supplier_code: `SIM-${batchId.slice(0, 8)}-PAD`,

      legal_name: "Virtual Supplier - Pacific Anime Distribution",

      country: "Philippines",

      contact_name: "Virtual Distribution Operations",

      contact_email: `distribution@${batchId.slice(0, 8)}.synthetic.invalid`,

      contact_phone: "+63 2 7000 1006",

      website_url: null,

      lead_time_days: 9,

      verification_status: "active",

      is_synthetic: true,

      simulation_batch_id: batchId,
    },
  ]

  const response = await supabaseRequest(
    config,

    "/rest/v1/supplier_registry?on_conflict=supplier_code",

    {
      method: "POST",

      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },

      body: JSON.stringify(suppliers),
    },
  )

  if (!response.ok) {
    throw new Error(
      `Unable to create synthetic suppliers: ${await response.text()}`,
    )
  }

  const supplierResponse = await supabaseRequest(
    config,

    `/rest/v1/supplier_registry?select=id,supplier_code,is_synthetic,simulation_batch_id&is_synthetic=eq.true&simulation_batch_id=eq.${batchId}&order=supplier_code&limit=20`,
  )

  if (!supplierResponse.ok) {
    throw new Error("Unable to load synthetic suppliers.")
  }

  return (await supplierResponse.json()) as SupplierRow[]
}

async function generateSources(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  batchId: string,

  suppliers: SupplierRow[],
) {
  const productsResponse = await supabaseRequest(
    config,

    "/rest/v1/products?select=id,name,slug,price,category,colors,is_active&is_active=eq.true&order=id&limit=500",
  )

  if (!productsResponse.ok) {
    throw new Error("Unable to load active catalog.")
  }

  const products = (await productsResponse.json()) as ProductRow[]

  const byCode = new Map(
    suppliers.map((supplier) => [supplier.supplier_code.slice(-3), supplier]),
  )

  const primary = (category: string) => {
    if (category === "Hoodies" || category === "T-Shirts") {
      return [
        byCode.get("NLA"),

        byCode.get("CCG"),
      ]
    }

    if (category === "Figurines") {
      return [
        byCode.get("SFW"),

        byCode.get("PAD"),
      ]
    }

    if (category === "Collectibles") {
      return [
        byCode.get("MLC"),

        byCode.get("PAD"),
      ]
    }

    return [
      byCode.get("KPH"),

      byCode.get("PAD"),
    ]
  }

  const sources: Record<string, unknown>[] = []

  for (const product of products) {
    const allocated = primary(product.category).filter(
      (supplier): supplier is SupplierRow => Boolean(supplier),
    )

    allocated.forEach((supplier, index) => {
      sources.push({
        supplier_id: supplier.id,

        product_id: product.id,

        supplier_sku: `SIM-${batchId.slice(0, 8)}-${product.slug}`,

        sourcing_method:
          product.category === "Hoodies" || product.category === "T-Shirts"
            ? index === 0
              ? "wholesale"
              : "custom_manufacturing"
            : product.category === "Figurines"
              ? "custom_manufacturing"
              : "wholesale",

        quoted_unit_cost_php: Math.round(
          Number(product.price) *
            (product.category === "Figurines"
              ? 0.64
              : product.category === "Hoodies"
                ? 0.58
                : product.category === "T-Shirts"
                  ? 0.55
                  : 0.62),
        ),

        minimum_order_quantity: product.category === "T-Shirts" ? 10 : 5,

        lead_time_days: supplier.supplier_code.endsWith("NLA")
          ? 12
          : supplier.supplier_code.endsWith("CCG")
            ? 16
            : supplier.supplier_code.endsWith("SFW")
              ? 21
              : supplier.supplier_code.endsWith("MLC")
                ? 13
                : supplier.supplier_code.endsWith("KPH")
                  ? 14
                  : 9,

        source_status: "approved",

        authorization_reference: `SIMULATION-NOT-LEGAL-EVIDENCE-${batchId.slice(0, 8)}-${product.slug}`,

        notes:
          "Virtual-only sourcing relationship; not a real supplier authorization.",

        is_synthetic: true,

        simulation_batch_id: batchId,
      })
    })
  }

  const response = await supabaseRequest(
    config,

    "/rest/v1/product_supplier_sources?on_conflict=supplier_id,product_id,sourcing_method",

    {
      method: "POST",

      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },

      body: JSON.stringify(sources),
    },
  )

  if (!response.ok) {
    throw new Error(
      `Unable to create supplier sources: ${await response.text()}`,
    )
  }

  return products
}

async function generateCustomers(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  batchId: string,

  count: number,
) {
  for (let index = 0; index < count; index++) {
    const email = `sim-${batchId.slice(0, 8)}-${String(index + 1).padStart(3, "0")}@example.invalid`

    const password = `Sim!${batchId.replaceAll("-", "").slice(0, 12)}${String(index + 1).padStart(3, "0")}#`

    const createResponse = await supabaseRequest(
      config,

      "/auth/v1/admin/users",

      {
        method: "POST",

        body: JSON.stringify({
          email,

          password,

          email_confirm: true,

          user_metadata: {
            full_name: `Synthetic Customer ${String(index + 1).padStart(3, "0")}`,
          },

          app_metadata: {
            is_synthetic: true,

            simulation_batch_id: batchId,

            entity_type: "customer",
          },
        }),
      },
    )

    if (!createResponse.ok) {
      const detail = await createResponse.text()

      if (detail.includes("already") || detail.includes("exists")) continue

      throw new Error(`Unable to create synthetic customer: ${detail}`)
    }

    const created = (await createResponse.json()) as { id: string }

    await supabaseRequest(
      config,

      `/rest/v1/profiles?id=eq.${created.id}`,

      {
        method: "PATCH",

        headers: { Prefer: "return=minimal" },

        body: JSON.stringify({
          full_name: `Synthetic Customer ${String(index + 1).padStart(3, "0")}`,

          role: "customer",

          is_synthetic: true,

          simulation_batch_id: batchId,

          phone: `+63 900 55${String(index + 1).padStart(4, "0")}`,

          preferred_theme: "light",

          preferred_currency: "PHP",
        }),
      },
    )
  }

  const response = await supabaseRequest(
    config,

    `/rest/v1/profiles?select=id,is_synthetic,simulation_batch_id&is_synthetic=eq.true&simulation_batch_id=eq.${batchId}&role=eq.customer&order=created_at&limit=500`,
  )

  if (!response.ok) {
    throw new Error("Unable to load synthetic customers.")
  }

  return (await response.json()) as CustomerRow[]
}

async function generateProcurement(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  batchId: string,

  suppliers: SupplierRow[],

  products: ProductRow[],
) {
  const sourceResponse = await supabaseRequest(
    config,

    `/rest/v1/product_supplier_sources?select=id,supplier_id,product_id,sourcing_method,source_status,is_synthetic,simulation_batch_id&is_synthetic=eq.true&simulation_batch_id=eq.${batchId}&source_status=eq.approved&order=product_id,supplier_id&limit=500`,
  )

  if (!sourceResponse.ok) {
    throw new Error("Unable to load synthetic sources.")
  }

  const sources = (await sourceResponse.json()) as SourceRow[]

  const variantResponse = await supabaseRequest(
    config,

    "/rest/v1/product_variants?select=id,product_id,size,stock,reserved_stock&order=product_id,size&limit=500",
  )

  if (!variantResponse.ok) {
    throw new Error("Unable to load variants.")
  }

  const variants = (await variantResponse.json()) as VariantRow[]

  let poIndex = 0

  let receiptUnits = 0

  for (const year of [2024, 2025, 2026]) {
    for (let month = 1; month <= 12; month++) {
      if (year === 2026 && month === 12) {
        // Partial month remains limited to December 12.
      }

      const quantity = MONTHLY_RECEIPTS[year][month - 1]

      const poCount = Math.max(1, Math.round(quantity / 75))

      for (let poPart = 0; poPart < poCount; poPart++) {
        const remaining = quantity - poPart * Math.ceil(quantity / poCount)

        const poQuantity =
          poPart === poCount - 1 ? remaining : Math.ceil(quantity / poCount)

        if (poQuantity <= 0) continue

        const product = products[(poIndex * 7 + poPart * 3) % products.length]

        const variant = variants.find(
          (item) => item.product_id === product.id && item.size !== "",
        )

        if (!variant) continue

        const productSources = sources.filter(
          (source) => source.product_id === product.id,
        )

        if (!productSources.length) continue

        const source = productSources[poIndex % productSources.length]

        const supplier = suppliers.find(
          (item) => item.id === source.supplier_id,
        )

        if (!supplier) continue

        const orderedAt = isoAtMonth(year, month, 2)

        const receivedAt = isoAtMonth(year, month, 12)

        const poNumber = `SIM-PO-${year}-${String(poIndex + 1).padStart(5, "0")}`

        const receiptNumber = `SIM-GRN-${year}-${String(poIndex + 1).padStart(5, "0")}`

        const poResponse = await supabaseRequest(
          config,

          "/rest/v1/supplier_purchase_orders",

          {
            method: "POST",

            headers: {
              Prefer: "resolution=merge-duplicates,return=representation",
            },

            body: JSON.stringify({
              purchase_order_number: poNumber,

              supplier_id: supplier.id,

              status: "received",

              ordered_at: orderedAt,

              expected_on: receivedAt.slice(0, 10),

              notes: "Virtual procurement history.",

              created_by: null,

              is_synthetic: true,

              simulation_batch_id: batchId,
            }),
          },
        )

        if (!poResponse.ok) {
          throw new Error(
            `Unable to create synthetic PO: ${await poResponse.text()}`,
          )
        }

        const poRows = (await poResponse.json()) as { id: string }[]

        const po = poRows[0]

        if (!po) throw new Error("Synthetic PO was not returned.")

        const lineResponse = await supabaseRequest(
          config,

          "/rest/v1/supplier_purchase_order_lines",

          {
            method: "POST",

            headers: {
              Prefer: "resolution=merge-duplicates,return=representation",
            },

            body: JSON.stringify({
              purchase_order_id: po.id,

              source_id: source.id,

              product_variant_id: variant.id,

              quantity_ordered: poQuantity,

              quantity_received: poQuantity,

              unit_cost_php:
                Math.round(Number(product.price) * 0.6 * 100) / 100,

              is_synthetic: true,

              simulation_batch_id: batchId,
            }),
          },
        )

        if (!lineResponse.ok) {
          throw new Error(
            `Unable to create PO line: ${await lineResponse.text()}`,
          )
        }

        const lineRows = (await lineResponse.json()) as { id: string }[]

        const line = lineRows[0]

        if (!line) throw new Error("Synthetic PO line was not returned.")

        const receiptResponse = await supabaseRequest(
          config,

          "/rest/v1/supplier_receipts",

          {
            method: "POST",

            headers: {
              Prefer: "resolution=merge-duplicates,return=representation",
            },

            body: JSON.stringify({
              receipt_number: receiptNumber,

              purchase_order_id: po.id,

              delivery_reference: `SIM-TRACK-${poNumber}`,

              received_at: receivedAt,

              received_by: null,

              is_synthetic: true,

              simulation_batch_id: batchId,
            }),
          },
        )

        if (!receiptResponse.ok) {
          throw new Error(
            `Unable to create supplier receipt: ${await receiptResponse.text()}`,
          )
        }

        const receiptRows = (await receiptResponse.json()) as { id: string }[]

        const receipt = receiptRows[0]

        if (!receipt) throw new Error("Synthetic receipt was not returned.")

        const receiptLineResponse = await supabaseRequest(
          config,

          "/rest/v1/supplier_receipt_lines",

          {
            method: "POST",

            headers: { Prefer: "resolution=merge-duplicates,return=minimal" },

            body: JSON.stringify({
              receipt_id: receipt.id,

              purchase_order_line_id: line.id,

              quantity_received: poQuantity,

              is_synthetic: true,

              simulation_batch_id: batchId,
            }),
          },
        )

        if (!receiptLineResponse.ok) {
          throw new Error(
            `Unable to create supplier receipt line: ${await receiptLineResponse.text()}`,
          )
        }

        poIndex++

        receiptUnits += poQuantity
      }
    }
  }

  return {
    purchaseOrders: poIndex,

    receiptUnits,
  }
}

async function loadSimulationVariants(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,
  batchId: string,
): Promise<VariantRow[]> {
  const [variantResponse, inventoryResponse, lotResponse] = await Promise.all([
    supabaseRequest(
      config,

      "/rest/v1/product_variants?select=id,product_id,size,stock,reserved_stock&order=product_id,size&limit=500",
    ),

    supabaseRequest(
      config,

      "/rest/v1/virtual_inventory_balances?select=product_variant_id,virtual_stock,virtual_reserved_stock&limit=500",
    ),

    supabaseRequest(
      config,

      `/rest/v1/inventory_lots?select=product_variant_id,quantity_remaining,reserved_remaining&is_active=eq.true&origin_batch_id=eq.${encodeURIComponent(batchId)}&limit=10000`,
    ),
  ])

  if (!variantResponse.ok) {
    throw new Error("Unable to load product variants for simulation orders.")
  }

  if (!inventoryResponse.ok) {
    throw new Error("Unable to load isolated virtual inventory.")
  }

  if (!lotResponse.ok) {
    throw new Error("Unable to load virtual inventory for the active batch.")
  }

  const variants = (await variantResponse.json()) as VariantRow[]

  const balances = (await inventoryResponse.json()) as VirtualInventoryRow[]

  const lots = (await lotResponse.json()) as InventoryLotRow[]

  const balanceByVariant = new Map(
    balances.map((balance) => [balance.product_variant_id, balance]),
  )

  const batchStockByVariant = new Map<string, number>()

  for (const lot of lots) {
    batchStockByVariant.set(
      lot.product_variant_id,
      (batchStockByVariant.get(lot.product_variant_id) ?? 0) +
        Math.max(
          0,
          Number(lot.quantity_remaining) - Number(lot.reserved_remaining),
        ),
    )
  }

  return variants.map((variant) => {
    const balance = balanceByVariant.get(variant.id)

    if (!balance) {
      throw new Error(`Virtual inventory is missing for variant ${variant.id}.`)
    }

    return {
      ...variant,

      virtual_stock: Number(balance.virtual_stock),

      virtual_reserved_stock: Number(balance.virtual_reserved_stock),

      batch_available_stock: batchStockByVariant.get(variant.id) ?? 0,
    }
  })
}

async function generateOrdersForYear(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  batchId: string,

  seed: string,

  year: number,

  customers: CustomerRow[],
) {
  const productResponse = await supabaseRequest(
    config,

    "/rest/v1/products?select=id,name,slug,price,category,colors,is_active&is_active=eq.true&order=id&limit=500",
  )

  if (!productResponse.ok) {
    throw new Error("Unable to load products for synthetic orders.")
  }

  const products = (await productResponse.json()) as ProductRow[]

  let variants = await loadSimulationVariants(config, batchId)

  let orderIndex = 0

  for (let month = 1; month <= 12; month++) {
    if (year === 2026 && month === 12) {
      // Generate through December 12 only.
    }

    const monthlyCount = MONTHLY_ORDERS[year][month - 1]

    const orderRows: Record<string, unknown>[] = []

    const orderPlans = new Map<string, {
      product: ProductRow

      variant: VariantRow

      quantity: number

      color: string

      canceled: boolean
    }>()

    for (let monthlyIndex = 0; monthlyIndex < monthlyCount; monthlyIndex++) {
      const customer =
        customers[
          randomInt(
            seed,
            `${year}-${month}-${monthlyIndex}-customer`,
            0,
            customers.length - 1,
          )
        ]

      const availableProducts = products.filter((product) =>
        variants.some(
          (variant) =>
            variant.product_id === product.id &&
            (variant.batch_available_stock ?? 0) > 0,
        ),
      )

      if (!availableProducts.length) continue

      const product =
        availableProducts[
          randomInt(
            seed,

            `${year}-${month}-${monthlyIndex}-product`,

            0,

            availableProducts.length - 1,
          )
        ]

      const productVariants = variants.filter(
        (variant) =>
          variant.product_id === product.id &&
          (variant.batch_available_stock ?? 0) > 0,
      )

      if (!productVariants.length) continue

      const variant =
        productVariants[
          randomInt(
            seed,
            `${year}-${month}-${monthlyIndex}-variant`,
            0,
            productVariants.length - 1,
          )
        ]

      const availableQuantity = variant.batch_available_stock ?? 0

      const qty = Math.min(
        randomInt(seed, `${year}-${month}-${monthlyIndex}-qty`, 1, 3),

        availableQuantity,
      )

      variant.batch_available_stock = availableQuantity - qty

      const canceled =
        randomInt(seed, `${year}-${month}-${monthlyIndex}-cancel`, 1, 100) <= 10

      const paymentMethod =
        randomInt(seed, `${year}-${month}-${monthlyIndex}-pay`, 1, 100) <= 70
          ? "gcash"
          : "cod"

      const deliveryMethod =
        randomInt(seed, `${year}-${month}-${monthlyIndex}-delivery`, 1, 100) <=
        25
          ? "express"
          : "standard"

      const subtotal = Math.round(Number(product.price) * qty * 100) / 100

      const discount =
        product.category === "T-Shirts" && qty >= 2 ? 10 : qty >= 3 ? 15 : 0

      const shippingCost =
        deliveryMethod === "express" ? 300 : subtotal <= 3000 ? 150 : 0

      const total = subtotal - discount + shippingCost

      const checkoutRequestId = crypto.randomUUID()

      const orderNumber = `SIM-LX-${year}-${String(orderIndex + 1).padStart(6, "0")}`

      const color =
        product.colors && product.colors.length
          ? product.colors[
              randomInt(
                seed,
                `${year}-${month}-${monthlyIndex}-color`,
                0,
                product.colors.length - 1,
              )
            ]
          : "Black"

      const createdAt = isoAtMonth(
        year,

        month,

        randomInt(
          seed,

          `${year}-${month}-${monthlyIndex}-day`,

          1,

          year === 2026 && month === 12 ? 12 : 28,
        ),
      )

      orderRows.push({
        order_number: orderNumber,

        checkout_request_id: checkoutRequestId,

        user_id: customer.id,

        email: `sim-${batchId.slice(0, 8)}-${orderNumber}@example.invalid`,

        status: "pending",

        payment_status: canceled ? "pending" : "pending",

        payment_method: paymentMethod,

        currency: "PHP",

        subtotal,

        discount,

        shipping_cost: shippingCost,

        total,

        delivery_method: deliveryMethod,

        shipping_address: {
          country: "Philippines",

          firstName: "Synthetic",

          lastName: `Customer${monthlyIndex + 1}`,

          email: `sim-${batchId.slice(0, 8)}-${orderNumber}@example.invalid`,

          address: "Synthetic Address",

          city: "Bacolod",

          zip: "6100",

          province: "Negros Occidental",

          barangay: "Synthetic Barangay",

          personal_data_redacted: false,
        },

        payment_reference: `SIM-DEMO-${orderNumber}`,

        inventory_state: "reserved",

        is_synthetic: true,

        simulation_batch_id: batchId,

        created_at: createdAt,

        updated_at: createdAt,
      })

      orderPlans.set(orderNumber, {
        product,

        variant,

        quantity: qty,

        color,

        canceled,
      })

      orderIndex++
    }

    if (!orderRows.length) continue

    const ordersResponse = await supabaseRequest(
      config,

      "/rest/v1/orders",

      {
        method: "POST",

        headers: {
          Prefer: "resolution=merge-duplicates,return=representation",
        },

        body: JSON.stringify(orderRows),
      },
    )

    if (!ordersResponse.ok) {
      throw new Error(
        `Unable to create synthetic orders: ${await ordersResponse.text()}`,
      )
    }

    const createdOrders = (await ordersResponse.json()) as {
      id: string

      order_number: string

      total: number

      payment_method: string

      status: string

      created_at: string

      is_synthetic: boolean

      simulation_batch_id: string
    }[]

    const itemRows: Record<string, unknown>[] = []

    for (const order of createdOrders) {
      const plan = orderPlans.get(order.order_number)

      if (!plan) {
        throw new Error(
          `Missing item plan for synthetic order ${order.order_number}.`,
        )
      }

      itemRows.push({
        order_id: order.id,

        product_id: plan.product.id,

        product_name: plan.product.name,

        unit_price: Number(plan.product.price),

        quantity: plan.quantity,

        selected_size: plan.variant.size,

        selected_color: plan.color,

        product_variant_id: plan.variant.id,

        is_synthetic: true,

        simulation_batch_id: batchId,

        created_at: order.created_at,
      })
    }

    if (itemRows.length) {
      const itemResponse = await supabaseRequest(
        config,

        "/rest/v1/order_items",

        {
          method: "POST",

          headers: { Prefer: "return=minimal" },

          body: JSON.stringify(itemRows),
        },
      )

      if (!itemResponse.ok) {
        throw new Error(
          `Unable to create synthetic order items: ${await itemResponse.text()}`,
        )
      }

      for (const item of itemRows) {
        const order = createdOrders.find(
          (created) => created.id === item.order_id,
        )

        const plan = order ? orderPlans.get(order.order_number) : undefined

        if (!order || !plan?.canceled) continue

        const cancellationResponse = await supabaseRequest(
          config,

          "/rest/v1/rpc/update_order_status",

          {
            method: "POST",

            body: JSON.stringify({
              p_order_id: order.id,

              p_status: "cancelled",

              p_reason: "Virtual simulation cancellation.",
            }),
          },
        )

        if (!cancellationResponse.ok) {
          throw new Error(
            `Unable to release virtual stock for order ${order.id}: ${await cancellationResponse.text()}`,
          )
        }
      }
    }

    variants = await loadSimulationVariants(config, batchId)
  }

  return orderIndex
}

async function completeSyntheticPayments(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  batchId: string,

  year: number,
) {
  const start = `${year}-01-01`

  const end = year === 2026 ? "2026-12-13" : `${year}-12-31`

  const response = await supabaseRequest(
    config,

    `/rest/v1/orders?select=id,status,payment_status,payment_method,is_synthetic,simulation_batch_id&is_synthetic=eq.true&simulation_batch_id=eq.${batchId}&status=eq.pending&payment_status=eq.pending&created_at=gte.${start}&created_at=lt.${end}&order=created_at&limit=1000`,
  )

  if (!response.ok) {
    throw new Error("Unable to load pending synthetic orders.")
  }

  const pending = (await response.json()) as {
    id: string

    status: string

    payment_status: string

    payment_method: string
  }[]

  let completed = 0

  for (const order of pending) {
    if (order.payment_method === "gcash" || order.payment_method === "cod") {
      const paymentResponse = await supabaseRequest(
        config,

        "/rest/v1/rpc/complete_simulation_payment",

        {
          method: "POST",

          body: JSON.stringify({
            p_batch_id: batchId,

            p_order_id: order.id,
          }),
        },
      )

      if (!paymentResponse.ok) {
        const detail = await paymentResponse.text()

        if (!detail.includes("paid")) {
          throw new Error(`Synthetic payment completion failed: ${detail}`)
        }
      } else {
        completed++
      }
    }
  }

  return completed
}

async function fulfillSyntheticOrders(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  batchId: string,

  seed: string,
) {
  const response = await supabaseRequest(
    config,

    `/rest/v1/orders?select=id,status,payment_status,payment_method,created_at&is_synthetic=eq.true&simulation_batch_id=eq.${batchId}&status=eq.confirmed&payment_status=eq.paid&order=created_at&limit=3000`,
  )

  if (!response.ok) {
    throw new Error("Unable to load confirmed synthetic orders.")
  }

  const orders = (await response.json()) as {
    id: string

    status: string
  }[]

  let shipped = 0

  let delivered = 0

  for (let index = 0; index < orders.length; index++) {
    const order = orders[index]

    const shippedRoll = randomInt(seed, `ship-${order.id}`, 1, 100)

    if (shippedRoll <= 85) {
      const tracking = `SIM-TRACK-${order.id.slice(0, 8)}`

      await supabaseRequest(
        config,

        "/rest/v1/shipments",

        {
          method: "POST",

          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },

          body: JSON.stringify({
            order_id: order.id,

            carrier: "Synthetic Local Courier",

            tracking_number: tracking,

            status: "in_transit",

            shipped_at: new Date().toISOString(),

            is_synthetic: true,

            simulation_batch_id: batchId,
          }),
        },
      )

      await supabaseRequest(
        config,

        `/rest/v1/orders?id=eq.${order.id}`,

        {
          method: "PATCH",

          headers: { Prefer: "return=minimal" },

          body: JSON.stringify({
            status: "shipped",

            updated_at: new Date().toISOString(),
          }),
        },
      )

      shipped++

      if (randomInt(seed, `deliver-${order.id}`, 1, 100) <= 85) {
        await supabaseRequest(
          config,

          `/rest/v1/orders?id=eq.${order.id}`,

          {
            method: "PATCH",

            headers: { Prefer: "return=minimal" },

            body: JSON.stringify({
              status: "delivered",

              updated_at: new Date().toISOString(),
            }),
          },
        )

        delivered++
      }
    }
  }

  return { shipped, delivered }
}

async function buildReport(
  config: Awaited<ReturnType<typeof getSupabaseConfig>>,

  batchId: string,
) {
  const tables = [
    "profiles",

    "suppliers",

    "orders",

    "order_items",

    "payments",

    "payment_events",

    "inventory_movements",

    "shipments",

    "returns",

    "supplier_purchase_orders",

    "supplier_receipts",
  ]

  const counts: Record<string, number> = {}

  for (const table of tables) {
    let tableName = table

    if (table === "suppliers") tableName = "supplier_registry"

    const response = await supabaseRequest(
      config,

      `/rest/v1/${tableName}?select=id&is_synthetic=eq.true&simulation_batch_id=eq.${batchId}&limit=1`,

      { method: "HEAD" },
    )

    const range = response.headers.get("content-range")

    counts[table] = range?.includes("/") ? Number(range.split("/")[1]) : 0
  }

  const [inventoryResponse, virtualInventoryResponse] = await Promise.all([
    supabaseRequest(
      config,

      "/rest/v1/product_variants?select=stock,reserved_stock&limit=500",
    ),

    supabaseRequest(
      config,

      "/rest/v1/virtual_inventory_balances?select=virtual_stock,virtual_reserved_stock&limit=500",
    ),
  ])

  if (!inventoryResponse.ok || !virtualInventoryResponse.ok) {
    throw new Error("Unable to load isolated inventory totals.")
  }

  const inventory = (await inventoryResponse.json()) as {
    stock: number

    reserved_stock: number
  }[]

  const virtualInventory = (await virtualInventoryResponse.json()) as {
    virtual_stock: number

    virtual_reserved_stock: number
  }[]

  return {
    batchId,

    counts,

    physicalStock: inventory.reduce((sum, row) => sum + Number(row.stock), 0),

    reservedStock: inventory.reduce(
      (sum, row) => sum + Number(row.reserved_stock),
      0,
    ),

    virtualStock: virtualInventory.reduce(
      (sum, row) => sum + Number(row.virtual_stock),
      0,
    ),

    virtualReservedStock: virtualInventory.reduce(
      (sum, row) => sum + Number(row.virtual_reserved_stock),

      0,
    ),
  }
}

Deno.serve(async (request) => {
  try {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed." }, 405)
    }

    const config = getSupabaseConfig()

    await verifyAdmin(config, request.headers.get("Authorization"))

    const body = await request.json()

    const action = body?.action

    const seed =
      typeof body?.seed === "string" ? body.seed : "loxada-simulation-2024-2026"

    const batchName =
      typeof body?.batch_name === "string"
        ? body.batch_name
        : "LOXADA Virtual Operations 2024-2026"

    let batchId = typeof body?.batch_id === "string" ? body.batch_id : ""

    if (action === "create_batch") {
      batchId = await createBatch(config, seed, batchName)

      return jsonResponse({ batch_id: batchId })
    }

    if (!batchId) {
      throw new Error("A valid simulation batch ID is required.")
    }

    if (action === "suppliers") {
      const suppliers = await generateSuppliers(config, batchId)

      const products = await generateSources(config, batchId, suppliers)

      return jsonResponse({
        batch_id: batchId,

        supplier_count: suppliers.length,

        sourced_product_count: products.length,
      })
    }

    if (action === "customers") {
      const customers = await generateCustomers(
        config,

        batchId,

        Number(body?.count ?? 360),
      )

      return jsonResponse({
        batch_id: batchId,

        customer_count: customers.length,
      })
    }

    if (action === "procurement") {
      const supplierResponse = await supabaseRequest(
        config,

        `/rest/v1/supplier_registry?select=id,supplier_code,is_synthetic,simulation_batch_id&is_synthetic=eq.true&simulation_batch_id=eq.${batchId}&order=supplier_code&limit=20`,
      )

      const suppliers = (await supplierResponse.json()) as SupplierRow[]

      const productResponse = await supabaseRequest(
        config,

        "/rest/v1/products?select=id,name,slug,price,category,colors,is_active&is_active=eq.true&order=id&limit=500",
      )

      const products = (await productResponse.json()) as ProductRow[]

      const result = await generateProcurement(
        config,

        batchId,

        suppliers,

        products,
      )

      return jsonResponse({
        batch_id: batchId,

        ...result,
      })
    }

    if (action === "orders") {
      const year = Number(body?.year)

      if (![2024, 2025, 2026].includes(year)) {
        throw new Error("Year must be 2024, 2025, or 2026.")
      }

      const customerResponse = await supabaseRequest(
        config,

        `/rest/v1/profiles?select=id,is_synthetic,simulation_batch_id&is_synthetic=eq.true&simulation_batch_id=eq.${batchId}&role=eq.customer&order=created_at&limit=500`,
      )

      const customers = (await customerResponse.json()) as CustomerRow[]

      if (!customers.length) {
        throw new Error("Synthetic customers are required before orders.")
      }

      const count = await generateOrdersForYear(
        config,

        batchId,

        seed,

        year,

        customers,
      )

      return jsonResponse({
        batch_id: batchId,

        year,

        order_count: count,
      })
    }

    if (action === "payments") {
      const year = Number(body?.year)

      if (![2024, 2025, 2026].includes(year)) {
        throw new Error("Year must be 2024, 2025, or 2026.")
      }

      const completed = await completeSyntheticPayments(
        config,

        batchId,

        year,
      )

      return jsonResponse({
        batch_id: batchId,

        year,

        payment_count: completed,
      })
    }

    if (action === "fulfillment") {
      const result = await fulfillSyntheticOrders(
        config,

        batchId,

        seed,
      )

      return jsonResponse({
        batch_id: batchId,

        ...result,
      })
    }

    if (action === "report") {
      return jsonResponse(await buildReport(config, batchId))
    }

    throw new Error("Unknown simulation action.")
  } catch (error) {
    console.error("Simulation admin failed.", error)

    return jsonResponse(
      {
        error:
          error instanceof Error
            ? error.message
            : "Simulation operation failed.",
      },

      500,
    )
  }
})

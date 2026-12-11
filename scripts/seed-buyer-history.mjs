import { createHash, randomBytes } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { createClient } from "@supabase/supabase-js"

function loadLocalEnvironment() {
  const envPath = resolve(dirname(fileURLToPath(import.meta.url)), "../.env.local")
  if (!existsSync(envPath)) return
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (!match || process.env[match[1]] !== undefined) continue
    process.env[match[1]] = match[2].replace(/^["']|["']$/g, "")
  }
}

loadLocalEnvironment()

const SEED_KEY = "loxada-buyer-history-2024-2026"
const SEED_EMAIL_DOMAIN = "loxada.test"
const CREDENTIALS_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../supabase/seed-data/development-buyer-credentials.csv",
)
const DRY_RUN = process.argv.includes("--dry-run")
const CUTOFF = Date.UTC(2026, 11, 10, 23, 59, 59)
const ACCOUNT_COUNTS = [30, 40, 50]
const MONTH_WEIGHTS = [
  0.72, 0.76, 0.88, 0.94, 1.02, 1.08, 0.98, 1.02, 1.1, 1.18, 1.38, 1.52,
]

const FIRST_NAMES = [
  "Alicia", "Andrea", "Angela", "Bianca", "Camille", "Carla", "Daniela",
  "Dianne", "Eleanor", "Elaine", "Frances", "Gabrielle", "Hannah", "Isabel",
  "Jasmine", "Jessa", "Katrina", "Lea", "Loraine", "Mae", "Marianne",
  "Nadine", "Patricia", "Rica", "Aldrin", "Andre", "Arvin", "Carlos",
  "Christian", "Dominic", "Enrico", "Francis", "Gabriel", "Jared", "Jose",
  "Luis", "Marco", "Nathan", "Paulo", "Rafael",
]

const LAST_NAMES = [
  "Abad", "Aquino", "Bautista", "Cruz", "Dela Rosa", "Domingo", "Enriquez",
  "Fernando", "Flores", "Garcia", "Gomez", "Herrera", "Lazaro", "Lim",
  "Lopez", "Mendoza", "Navarro", "Ocampo", "Pascual", "Reyes", "Rivera",
  "Santos", "Torres", "Valdez", "Villanueva", "Yap", "Zamora", "Aguilar",
  "Castillo", "Marquez",
]

const LOCATIONS = [
  ["12 Sampaguita Street", "Barangay Poblacion", "Makati", "Metro Manila", "1200"],
  ["88 Mabini Avenue", "Barangay San Antonio", "Quezon City", "Metro Manila", "1105"],
  ["27 Rizal Road", "Barangay Talon Uno", "Las Pinas", "Metro Manila", "1747"],
  ["6 Laurel Lane", "Barangay San Juan", "Pasig", "Metro Manila", "1600"],
  ["41 Bonifacio Street", "Barangay 176", "Caloocan", "Metro Manila", "1400"],
  ["19 Katipunan Drive", "Barangay Sampaloc", "Manila", "Metro Manila", "1008"],
  ["73 Aguinaldo Highway", "Barangay San Nicolas", "Bacoor", "Cavite", "4102"],
  ["15 Governor's Drive", "Barangay Poblacion", "General Trias", "Cavite", "4107"],
  ["24 National Highway", "Barangay San Roque", "Antipolo", "Rizal", "1870"],
  ["31 Molino Boulevard", "Barangay Molino III", "Bacoor", "Cavite", "4102"],
  ["52 Orchard Road", "Barangay Balibago", "Santa Rosa", "Laguna", "4026"],
  ["9 Real Street", "Barangay Canlubang", "Calamba", "Laguna", "4027"],
  ["64 Magsaysay Avenue", "Barangay Sto. Rosario", "San Fernando", "Pampanga", "2000"],
  ["18 Marcos Highway", "Barangay Dolores", "San Fernando", "La Union", "2500"],
  ["37 Legazpi Street", "Barangay 7", "Legazpi", "Albay", "4500"],
  ["11 Osmena Boulevard", "Barangay Capitol Site", "Cebu City", "Cebu", "6000"],
  ["45 Lacson Street", "Barangay Mandalagan", "Bacolod", "Negros Occidental", "6100"],
  ["22 J.P. Laurel Avenue", "Barangay Buhangin", "Davao City", "Davao del Sur", "8000"],
  ["5 Roxas Avenue", "Barangay Poblacion", "Iloilo City", "Iloilo", "5000"],
  ["29 Diversion Road", "Barangay San Jose", "Tacloban", "Leyte", "6500"],
]

function createRandom(seed) {
  let state = seed >>> 0
  return () => {
    state += 0x6d2b79f5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function weightedIndex(weights, random) {
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  let target = random() * total
  for (let index = 0; index < weights.length; index += 1) {
    target -= weights[index]
    if (target <= 0) return index
  }
  return weights.length - 1
}

function uuidFromKey(key) {
  const hash = createHash("sha256").update(key).digest()
  const bytes = Buffer.from(hash.subarray(0, 16))
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function iso(timestamp) {
  return new Date(timestamp).toISOString()
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
}

function randomTimestampInMonth(year, month, random, earliest, latest) {
  const monthStart = Date.UTC(year, month, 1)
  const monthEnd = Date.UTC(
    year,
    month,
    daysInMonth(year, month),
    23,
    59,
    59,
  )
  const start = Math.max(monthStart, earliest)
  const end = Math.min(monthEnd, latest)
  if (start > end) return null
  return Math.floor(start + random() * (end - start))
}

function allocateRegistrationDates(year, count, random) {
  const dates = []
  const monthCounts = Array(12).fill(0)
  for (let month = 0; month < 12; month += 1) {
    monthCounts[month] = 1
  }

  for (let index = 0; index < count - 12; index += 1) {
    monthCounts[weightedIndex(MONTH_WEIGHTS, random)] += 1
  }

  for (let month = 0; month < 12; month += 1) {
    const latest =
      year === 2026
        ? Date.UTC(year, month, month === 11 ? 10 : daysInMonth(year, month), 23, 59, 59)
        : Date.UTC(year, month, daysInMonth(year, month), 23, 59, 59)
    for (let occurrence = 0; occurrence < monthCounts[month]; occurrence += 1) {
      const timestamp = randomTimestampInMonth(
        year,
        month,
        random,
        Date.UTC(year, month, 1),
        latest,
      )
      if (timestamp !== null) dates.push(timestamp)
    }
  }

  return dates.sort((left, right) => left - right)
}

function generateBuyers() {
  const random = createRandom(20261210)
  const buyers = []
  let sequence = 0

  for (let yearIndex = 0; yearIndex < 3; yearIndex += 1) {
    const year = 2024 + yearIndex
    const registrationDates = allocateRegistrationDates(
      year,
      ACCOUNT_COUNTS[yearIndex],
      random,
    )

    for (const registeredAt of registrationDates) {
      const index = sequence
      const name =
        `${FIRST_NAMES[(index * 7) % FIRST_NAMES.length]} ` +
        `${LAST_NAMES[(index * 11) % LAST_NAMES.length]}`
      const email = `seed-buyer-${String(index + 1).padStart(3, "0")}@${SEED_EMAIL_DOMAIN}`
      const location = LOCATIONS[index % LOCATIONS.length]
      const password = `LxDev!${randomBytes(18).toString("base64url")}#${String(index + 1).padStart(3, "0")}`
      const targetOrders =
        year === 2024
          ? 5 + Math.floor(random() * 4) + (random() < 0.18 ? 2 : 0)
          : year === 2025
            ? 3 + Math.floor(random() * 4) + (random() < 0.12 ? 2 : 0)
            : 1 + Math.floor(random() * 3)

      buyers.push({
        sequence: index + 1,
        name,
        email,
        password,
        phone: `+63917${String(1000000 + index).padStart(7, "0")}`,
        registeredAt,
        preferredTheme: index % 3 === 0 ? "dark" : "light",
        preferredCurrency: index % 5 === 0 ? "USD" : "PHP",
        targetOrders,
        location,
      })
      sequence += 1
    }
  }

  return buyers
}

function readExistingCredentials() {
  if (!existsSync(CREDENTIALS_PATH)) return new Map()
  const lines = readFileSync(CREDENTIALS_PATH, "utf8").trim().split(/\r?\n/)
  const credentials = new Map()
  for (const line of lines.slice(1)) {
    const [email, password] = parseCsvLine(line)
    if (email && password) credentials.set(email, password)
  }
  return credentials
}

function parseCsvLine(line) {
  const values = []
  let current = ""
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"'
        index += 1
      } else {
        quoted = !quoted
      }
    } else if (character === "," && !quoted) {
      values.push(current)
      current = ""
    } else {
      current += character
    }
  }
  values.push(current)
  return values
}

function csvValue(value) {
  const text = String(value ?? "")
  return `"${text.replaceAll('"', '""')}"`
}

function writeCredentials(buyers, authUsers) {
  const rows = [
    "buyer_name,email,password,registration_date,auth_user_id",
    ...buyers.map((buyer) =>
      [
        buyer.name,
        buyer.email,
        buyer.password,
        iso(buyer.registeredAt),
        authUsers.get(buyer.email)?.id ?? "",
      ]
        .map(csvValue)
        .join(","),
    ),
  ]
  writeFileSync(CREDENTIALS_PATH, `${rows.join("\n")}\n`, "utf8")
}

function pickOrderDate(buyer, random, usedDates) {
  const earliest = buyer.registeredAt + 86_400_000
  const latest = CUTOFF
  if (earliest > latest) return buyer.registeredAt

  const candidates = []
  let cursor = new Date(earliest)
  cursor.setUTCDate(1)
  cursor.setUTCHours(0, 0, 0, 0)

  while (cursor.getTime() <= latest) {
    const year = cursor.getUTCFullYear()
    const month = cursor.getUTCMonth()
    const monthStart = Date.UTC(year, month, 1)
    const monthEnd = Date.UTC(
      year,
      month,
      daysInMonth(year, month),
      23,
      59,
      59,
    )
    const start = Math.max(monthStart, earliest)
    const end = Math.min(monthEnd, latest)
    if (start <= end) {
      candidates.push({ month, weight: MONTH_WEIGHTS[month], start, end })
    }
    cursor = new Date(Date.UTC(year, month + 1, 1))
  }

  const selected = candidates[weightedIndex(candidates.map((item) => item.weight), random)]
  let timestamp = Math.floor(selected.start + random() * (selected.end - selected.start))
  let dateKey = iso(timestamp).slice(0, 10)
  let attempts = 0
  while (usedDates.has(dateKey) && attempts < 7) {
    timestamp = Math.min(selected.end, timestamp + 86_400_000)
    dateKey = iso(timestamp).slice(0, 10)
    attempts += 1
  }
  return timestamp
}

function selectItems(products, variantsByProduct, random) {
  const itemCount = random() < 0.54 ? 1 : random() < 0.82 ? 2 : 3
  const selectedProducts = []
  const available = [...products]

  for (let index = 0; index < itemCount; index += 1) {
    const productIndex = Math.floor(random() * available.length)
    const product = available.splice(productIndex, 1)[0]
    const variants = variantsByProduct.get(product.id) ?? []
    if (!variants.length) continue
    const variant = variants[Math.floor(random() * variants.length)]
    const quantity = random() < 0.77 ? 1 : 2
    const colors = Array.isArray(product.colors) ? product.colors : []
    selectedProducts.push({
      product,
      variant,
      quantity,
      color: colors.length ? colors[Math.floor(random() * colors.length)] : "Default",
    })
  }

  return selectedProducts
}

function orderLifecycle(createdAt) {
  const ageDays = (CUTOFF - createdAt) / 86_400_000
  const hash = createHash("sha256").update(iso(createdAt)).digest("hex")
  const chance = (Number.parseInt(hash.slice(0, 8), 16) % 10000) / 10000

  if (ageDays < 2) {
    return {
      status: "pending",
      paymentStatus: "pending",
      updatedAt: createdAt,
    }
  }
  if (ageDays < 7) {
    if (chance < 0.92) {
      return {
        status: "processing",
        paymentStatus: "paid",
        updatedAt: Math.min(CUTOFF, createdAt + 86_400_000),
      }
    }
    return {
      status: "cancelled",
      paymentStatus: "failed",
      updatedAt: Math.min(CUTOFF, createdAt + 86_400_000),
    }
  }
  if (ageDays < 21) {
    if (chance < 0.52) {
      return {
        status: "shipped",
        paymentStatus: "paid",
        updatedAt: Math.min(CUTOFF, createdAt + 3 * 86_400_000),
      }
    }
    return {
      status: "delivered",
      paymentStatus: "paid",
      updatedAt: Math.min(CUTOFF, createdAt + 7 * 86_400_000),
    }
  }
  if (chance < 0.92) {
    return {
      status: "delivered",
      paymentStatus: "paid",
      updatedAt: Math.min(CUTOFF, createdAt + 7 * 86_400_000),
    }
  }
  return {
    status: "cancelled",
    paymentStatus: "refunded",
    updatedAt: Math.min(CUTOFF, createdAt + 5 * 86_400_000),
  }
}

function generateOrders(buyers, products, variants) {
  const random = createRandom(20261211)
  const variantsByProduct = new Map()
  for (const variant of variants) {
    const productVariants = variantsByProduct.get(variant.product_id) ?? []
    productVariants.push(variant)
    variantsByProduct.set(variant.product_id, productVariants)
  }

  const orders = []
  const orderItems = []
  let orderSequence = 0

  for (const buyer of buyers) {
    const usedDates = new Set()
    for (let orderIndex = 0; orderIndex < buyer.targetOrders; orderIndex += 1) {
      const createdAt = pickOrderDate(buyer, random, usedDates)
      usedDates.add(iso(createdAt).slice(0, 10))
      const items = selectItems(products, variantsByProduct, random)
      if (!items.length) throw new Error(`No valid variants found for ${buyer.email}.`)

      const subtotal = items.reduce(
        (sum, item) => sum + Number(item.product.price) * item.quantity,
        0,
      )
      const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0)
      const teeQuantity = items.reduce(
        (sum, item) =>
          sum + (item.product.category === "T-Shirts" ? item.quantity : 0),
        0,
      )
      const discount = teeQuantity >= 2 ? 10 : totalQuantity >= 3 ? 15 : 0
      const deliveryMethod = random() < 0.84 ? "standard" : "express"
      const shippingCost =
        deliveryMethod === "express" ? 16 : subtotal <= 54 ? 8 : 0
      const total = subtotal - discount + shippingCost
      const lifecycle = orderLifecycle(createdAt)
      const orderNumber =
        `LX-SEED-${new Date(createdAt).getUTCFullYear()}-${String(orderSequence + 1).padStart(4, "0")}`
      const orderId = uuidFromKey(`order:${orderNumber}`)
      const [address, barangay, city, province, zip] = buyer.location
      const firstName = buyer.name.split(" ")[0]
      const lastName = buyer.name.split(" ").slice(1).join(" ")
      const paymentMethod = random() < 0.68 ? "gcash" : "cod"

      orders.push({
        id: orderId,
        order_number: orderNumber,
        checkout_request_id: uuidFromKey(`checkout:${orderNumber}`),
        user_id: null,
        email: buyer.email,
        status: lifecycle.status,
        payment_status: lifecycle.paymentStatus,
        payment_method: paymentMethod,
        currency: "USD",
        subtotal,
        discount,
        shipping_cost: shippingCost,
        total,
        delivery_method: deliveryMethod,
        shipping_address: {
          firstName,
          lastName,
          email: buyer.email,
          address,
          barangay,
          city,
          province,
          zip,
          country: "Philippines",
        },
        payment_reference: `DEV-SEED-${orderNumber}`,
        created_at: iso(createdAt),
        updated_at: iso(lifecycle.updatedAt),
      })

      items.forEach((item, itemIndex) => {
        orderItems.push({
          id: uuidFromKey(`item:${orderNumber}:${itemIndex + 1}`),
          order_id: orderId,
          product_id: item.product.id,
          product_name: item.product.name,
          unit_price: Number(item.product.price),
          quantity: item.quantity,
          selected_size: item.variant.size,
          selected_color: item.color,
          created_at: iso(createdAt),
        })
      })
      orderSequence += 1
    }
  }

  return { orders, orderItems }
}

function assertDataset(buyers, orders, orderItems) {
  if (buyers.length !== 120) throw new Error(`Expected 120 buyers, got ${buyers.length}.`)
  if (new Set(buyers.map((buyer) => buyer.email)).size !== buyers.length) {
    throw new Error("Buyer emails are not unique.")
  }
  if (new Set(buyers.map((buyer) => buyer.name)).size !== buyers.length) {
    throw new Error("Buyer names are not unique.")
  }
  if (new Set(orders.map((order) => order.order_number)).size !== orders.length) {
    throw new Error("Order numbers are not unique.")
  }
  if (new Set(orderItems.map((item) => item.id)).size !== orderItems.length) {
    throw new Error("Order item IDs are not unique.")
  }
  for (const order of orders) {
    const items = orderItems.filter((item) => item.order_id === order.id)
    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.unit_price) * item.quantity,
      0,
    )
    if (subtotal !== order.subtotal) {
      throw new Error(`Order ${order.order_number} has an inconsistent subtotal.`)
    }
    if (order.total !== order.subtotal - order.discount + order.shipping_cost) {
      throw new Error(`Order ${order.order_number} has an inconsistent total.`)
    }
  }
}

function countBy(values, field) {
  return values.reduce((counts, value) => {
    const key = value[field]
    counts[key] = (counts[key] ?? 0) + 1
    return counts
  }, {})
}

function chunk(values, size) {
  const chunks = []
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size))
  }
  return chunks
}

async function fetchAllProducts(client) {
  const { data, error } = await client
    .from("products")
    .select("id, name, price, category, colors")
    .eq("is_active", true)
    .order("id")
  if (error) throw error
  if (!data?.length) throw new Error("No active products are available.")
  return data
}

async function fetchAllVariants(client) {
  const { data, error } = await client
    .from("product_variants")
    .select("id, product_id, size")
    .order("product_id")
  if (error) throw error
  if (!data?.length) throw new Error("No product variants are available.")
  return data
}

async function ensureAuthUsers(client, buyers) {
  const authUsers = new Map()
  const existingCredentials = readExistingCredentials()
  const existingUsers = []
  let page = 1

  while (true) {
    const { data, error } = await client.auth.admin.listUsers({
      page,
      perPage: 1000,
    })
    if (error) throw error
    existingUsers.push(...data.users)
    if (!data.nextPage) break
    page = data.nextPage
  }

  for (const buyer of buyers) {
    const storedPassword = existingCredentials.get(buyer.email)
    if (storedPassword) buyer.password = storedPassword

    const existing = existingUsers.find((user) => user.email === buyer.email)

    if (existing) {
      if (existing.app_metadata?.seed_key !== SEED_KEY) {
        throw new Error(
          `${buyer.email} already exists without the development seed marker.`,
        )
      }
      const { data: updated, error: updateError } =
        await client.auth.admin.updateUserById(existing.id, {
          password: buyer.password,
          email_confirm: true,
          user_metadata: {
            full_name: buyer.name,
            seed_registered_at: iso(buyer.registeredAt),
          },
          app_metadata: {
            seed_key: SEED_KEY,
            seed_type: "development_buyer",
          },
        })
      if (updateError) throw updateError
      authUsers.set(buyer.email, updated.user)
      continue
    }

    const { data: created, error: createError } =
      await client.auth.admin.createUser({
        email: buyer.email,
        password: buyer.password,
        email_confirm: true,
        user_metadata: {
          full_name: buyer.name,
          seed_registered_at: iso(buyer.registeredAt),
        },
        app_metadata: {
          seed_key: SEED_KEY,
          seed_type: "development_buyer",
        },
      })
    if (createError) throw createError
    if (!created.user) throw new Error(`Auth user was not returned for ${buyer.email}.`)
    authUsers.set(buyer.email, created.user)
  }

  return authUsers
}

async function upsertProfiles(client, buyers, authUsers) {
  const profiles = buyers.map((buyer) => {
    const user = authUsers.get(buyer.email)
    if (!user) throw new Error(`Missing auth user for ${buyer.email}.`)
    return {
      id: user.id,
      full_name: buyer.name,
      role: "customer",
      phone: buyer.phone,
      preferred_theme: buyer.preferredTheme,
      preferred_currency: buyer.preferredCurrency,
      created_at: iso(buyer.registeredAt),
      updated_at: iso(buyer.registeredAt),
    }
  })

  for (const batch of chunk(profiles, 40)) {
    const { error } = await client
      .from("profiles")
      .upsert(batch, { onConflict: "id" })
    if (error) throw error
  }
}

async function upsertOrders(client, buyers, authUsers, orders, orderItems) {
  const buyerByEmail = new Map(buyers.map((buyer) => [buyer.email, buyer]))
  const ordersWithUsers = orders.map((order) => {
    const user = authUsers.get(order.email)
    if (!user) throw new Error(`Missing auth user for ${order.email}.`)
    const buyer = buyerByEmail.get(order.email)
    if (!buyer || new Date(order.created_at).getTime() < buyer.registeredAt) {
      throw new Error(`Order ${order.order_number} predates its buyer registration.`)
    }
    return { ...order, user_id: user.id }
  })

  for (const batch of chunk(ordersWithUsers, 80)) {
    const { error } = await client
      .from("orders")
      .upsert(batch, { onConflict: "order_number" })
    if (error) throw error
  }

  for (const batch of chunk(orderItems, 200)) {
    const { error } = await client
      .from("order_items")
      .upsert(batch, { onConflict: "id" })
    if (error) throw error
  }
}

async function main() {
  const buyers = generateBuyers()
  const existingCredentials = readExistingCredentials()
  for (const buyer of buyers) {
    const storedPassword = existingCredentials.get(buyer.email)
    if (storedPassword) buyer.password = storedPassword
  }

  if (DRY_RUN) {
    const products = await fetchAllProducts(
      createClient(
        process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY ??
          process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        { auth: { persistSession: false } },
      ),
    )
    const variants = await fetchAllVariants(
      createClient(
        process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY ??
          process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        { auth: { persistSession: false } },
      ),
    )
    const { orders, orderItems } = generateOrders(buyers, products, variants)
    assertDataset(buyers, orders, orderItems)
    writeCredentials(buyers, new Map())
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          buyers: buyers.length,
          orders: orders.length,
          orderItems: orderItems.length,
          years: Object.fromEntries(
            [2024, 2025, 2026].map((year) => [
              year,
              {
                buyers: buyers.filter(
                  (buyer) => new Date(buyer.registeredAt).getUTCFullYear() === year,
                ).length,
                orders: orders.filter(
                  (order) => new Date(order.created_at).getUTCFullYear() === year,
                ).length,
              },
            ]),
          ),
          orderStatus: countBy(orders, "status"),
          paymentStatus: countBy(orders, "payment_status"),
        },
        null,
        2,
      ),
    )
    return
  }

  const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running the seed.",
    )
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const products = await fetchAllProducts(client)
  const variants = await fetchAllVariants(client)
  const { orders, orderItems } = generateOrders(buyers, products, variants)
  assertDataset(buyers, orders, orderItems)
  writeCredentials(buyers, new Map())
  const authUsers = await ensureAuthUsers(client, buyers)
  writeCredentials(buyers, authUsers)
  await upsertProfiles(client, buyers, authUsers)
  await upsertOrders(client, buyers, authUsers, orders, orderItems)

  console.log(
    JSON.stringify(
      {
        mode: "applied",
        buyers: buyers.length,
        orders: orders.length,
        orderItems: orderItems.length,
        credentialsFile: CREDENTIALS_PATH,
      },
      null,
      2,
    ),
  )
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

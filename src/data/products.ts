import { getSupabaseClient } from "../lib/supabase"
import originalCatalogData from "./originalCatalog.json"
import {
  ANIME_PRODUCTS,
  ANIME_SERIES,
  ANIME_SERIES_STORIES,
} from "./animeCatalog"

export type Size = "XS" | "S" | "M" | "L" | "XL" | "One Size" | "Standard" | "Deluxe"
export type Category = "All" | "Hoodies" | "T-Shirts" | "Jackets" | "Knitwear" | "Bottoms" | "Accessories" | "Figurines" | "Collectibles" | "Home & Print"
export type Audience = "Men" | "Women"

export interface Product {
  id: number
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
  isPlaceholder?: boolean
}

export function getDefaultProductOption(product: Product): Size {
  if (product.department === "Merchandise") return product.sizes[0]
  return product.sizes.includes("M") ? "M" : product.sizes[0]
}

export function hasAvailableStock(product: Product, size?: Size): boolean {
  if (size) return (product.stock[size] ?? 0) > 0
  return product.sizes.some((option) => (product.stock[option] ?? 0) > 0)
}

const LEGACY_REVIEWS: Record<number, {
  author: string
  rating: number
  text: string
  date: string
}[]> = {
  1: [
    {
      author: "Kenji M.",
      rating: 5,
      text: "Heavyweight and perfectly oversized. The Kaneda graphic is subtle but unmistakable. Washed three times and it still looks crisp.",
      date: "2026-08-14",
    },
    {
      author: "Sara T.",
      rating: 4,
      text: "Love the quality. Runs a touch large — sized down from L to M and it fits perfectly.",
      date: "2026-07-22",
    },
    {
      author: "Akira_fan88",
      rating: 5,
      text: "Best anime merch I've owned. No cheap screen-print peeling. This is built to last.",
      date: "2026-06-05",
    },
  ],
  2: [
    {
      author: "Motoko_00",
      rating: 5,
      text: "The thermochromic print is insane — shifts with temperature. Section 9 embroidery is flawless.",
      date: "2026-09-01",
    },
    {
      author: "JL Weiss",
      rating: 4,
      text: "Great fit, great quality. Slightly thinner than expected but the print is museum quality.",
      date: "2026-08-18",
    },
  ],
  3: [
    {
      author: "NervPilot01",
      rating: 5,
      text: "Limited edition and it shows. Construction is military-grade. YKK zippers, clean seams, perfect patches.",
      date: "2026-08-30",
    },
    {
      author: "Asuka_fan",
      rating: 5,
      text: "Ordered two. One to wear, one to archive. Arrived in two days.",
      date: "2026-07-11",
    },
    {
      author: "TokyoStreetStyle",
      rating: 4,
      text: "Slightly boxy but that's intentional. The NERV patch is woven, not printed — huge difference.",
      date: "2026-06-29",
    },
  ],
  4: [
    {
      author: "Ghibli_Hana",
      rating: 5,
      text: "Softest hoodie I've ever worn. Catbus embroidery is tiny and perfect. Pre-wash gives it that lived-in feel.",
      date: "2026-09-10",
    },
    {
      author: "Totoro_daily",
      rating: 5,
      text: "Bought as a gift and immediately ordered one for myself.",
      date: "2026-08-03",
    },
  ],
  5: [
    {
      author: "SpaceCowboy_",
      rating: 5,
      text: "3-2-1 let's jam. This tee is everything. Garment dye is deep and even. Great boxy fit.",
      date: "2026-09-12",
    },
    {
      author: "Faye_Valentine",
      rating: 4,
      text: "Love it. Wish it came in more colors but the charcoal is perfect.",
      date: "2026-08-25",
    },
  ],
  6: [
    {
      author: "ForestSpirit",
      rating: 5,
      text: "Heavier than I expected — real merino weight. The jacquard pattern is incredibly detailed.",
      date: "2026-07-30",
    },
  ],
  7: [
    {
      author: "SurveyCorp_",
      rating: 5,
      text: "Wings of Freedom embroidery is massive and clean. This is the collab we deserved.",
      date: "2026-09-08",
    },
    {
      author: "ErenY",
      rating: 4,
      text: "Satin feels premium. Size up — I took a M and it fits slim.",
      date: "2026-08-16",
    },
  ],
  8: [
    {
      author: "DemonHunter_TJ",
      rating: 5,
      text: "Perfect fit, great embroidery depth. Looks exactly like the promotional images.",
      date: "2026-09-15",
    },
  ],
  9: [
    {
      author: "ChihiroFan",
      rating: 5,
      text: "Packs into its own pocket — took it to Tokyo last month. Lightweight and water-resistant.",
      date: "2026-08-01",
    },
  ],
  10: [
    {
      author: "Konoha_official",
      rating: 4,
      text: "Hidden Leaf embroidery is clean. Slightly runs large.",
      date: "2026-09-03",
    },
    {
      author: "NarutoRun_IRL",
      rating: 5,
      text: "Heavy fleece, great construction. Running in it is optional.",
      date: "2026-07-19",
    },
  ],
  11: [
    {
      author: "StrawHatCrew",
      rating: 5,
      text: "Oversized and perfectly printed. Crew emblem is sharp at any distance.",
      date: "2026-08-22",
    },
  ],
  12: [
    {
      author: "SoulReaper_XV",
      rating: 4,
      text: "Structured brim holds its shape. Patch is woven, not embroidered — very premium.",
      date: "2026-09-06",
    },
  ],
  13: [
    {
      author: "LimitlessFit",
      rating: 5,
      text: "The jacquard only appears when the light hits it. Dense, soft, and genuinely feels like a designer knit.",
      date: "2026-09-18",
    },
    {
      author: "Maki_Z",
      rating: 5,
      text: "Relaxed without swallowing the frame. The mock neck holds its shape perfectly.",
      date: "2026-09-14",
    },
  ],
  14: [
    {
      author: "TokyoLiveHouse",
      rating: 5,
      text: "The pleats move beautifully and the removable chain makes it easy to dress up or down.",
      date: "2026-09-20",
    },
    {
      author: "NanaOsaki7",
      rating: 4,
      text: "Waist runs true to the chart. Excellent lining and no static cling.",
      date: "2026-09-17",
    },
  ],
  15: [
    {
      author: "LunarArchive",
      rating: 5,
      text: "Compact fit, soft rib, and the crystal detail is subtle in daylight.",
      date: "2026-09-21",
    },
  ],
  16: [
    {
      author: "NeoTokyoRider",
      rating: 5,
      text: "Best cargos I own. The knee articulation makes a real difference and every pocket is usable.",
      date: "2026-09-22",
    },
    {
      author: "Capsule_01",
      rating: 4,
      text: "Relaxed through the thigh with a clean taper. Reflective markings look incredible at night.",
      date: "2026-09-19",
    },
  ],
  17: [
    {
      author: "GrandLineShelf",
      rating: 5,
      text: "The pose reads beautifully from every angle and the interchangeable parts fit securely.",
      date: "2026-10-02",
    },
  ],
  18: [
    {
      author: "NERV_Archive",
      rating: 5,
      text: "Heavy, precise, and the illuminated base is subtle rather than gimmicky.",
      date: "2026-10-01",
    },
  ],
  19: [
    {
      author: "ForestCommute",
      rating: 5,
      text: "Structured enough for a laptop and the lining detail is excellent.",
      date: "2026-09-29",
    },
  ],
  20: [
    {
      author: "GojoDaily",
      rating: 4,
      text: "Compact but organized. Passport pocket and coated zip are genuinely useful.",
      date: "2026-09-30",
    },
  ],
  21: [
    {
      author: "ThreeTwoOneJam",
      rating: 5,
      text: "Quiet pressing, beautiful gatefold, and the liner notes are worth reading.",
      date: "2026-10-03",
    },
  ],
  22: [
    {
      author: "Room707",
      rating: 5,
      text: "Paper stock feels archival and the risograph texture makes every print slightly unique.",
      date: "2026-09-28",
    },
  ],
  23: [
    {
      author: "MoonPrismHome",
      rating: 4,
      text: "Beautiful glaze and a comfortable handle. The metallic interior detail catches the light.",
      date: "2026-10-04",
    },
  ],
  24: [
    {
      author: "WingsCollector",
      rating: 5,
      text: "Crisp enamel, secure locking backs, and a presentation box worth keeping.",
      date: "2026-10-02",
    },
  ],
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

const editorialImage = (photoId: string) =>
  `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=900&h=1125&q=85`

const HOODIE_IMAGES = [
  editorialImage("photo-1614214191247-5b2d3a734f1b"),
  editorialImage("photo-1652823780977-b22c0ed84c97"),
  editorialImage("photo-1732475530155-90158f3b5f79"),
  editorialImage("photo-1633292750937-120a94f5c2bb"),
  editorialImage("photo-1677538537484-324385aff147"),
  editorialImage("photo-1559697242-a465f2578a95"),
  editorialImage("photo-1579883180654-695b7f038d4c"),
  editorialImage("photo-1618924250113-e162305ac8cd"),
]

const TEE_IMAGES = [
  editorialImage("photo-1571455786673-9d9d6c194f90"),
  editorialImage("photo-1660486044177-45cd45bb5e99"),
  editorialImage("photo-1535487958887-032fb5767ade"),
  editorialImage("photo-1559697242-a465f2578a95"),
  editorialImage("photo-1683737082838-cdc2286dff91"),
  editorialImage("photo-1714249090984-cbc595b0f3b8"),
  editorialImage("photo-1594035795435-be3b09601d40"),
  editorialImage("photo-1518590713842-629f89f09c9f"),
]

const JACKET_IMAGES = [
  editorialImage("photo-1603189343302-e603f7add05a"),
  editorialImage("photo-1532332248682-206cc786359f"),
  editorialImage("photo-1576775068668-c147f14c36f7"),
  editorialImage("photo-1613915617430-8ab0fd7c6baf"),
  editorialImage("photo-1532074198010-97d0c3700b7a"),
  editorialImage("photo-1586231912972-d0970f9ce787"),
]

const WORLD_IMAGES = {
  neoTokyo: editorialImage("photo-1663512405561-6ca1e7289b6b"),
  cyberCity: editorialImage("photo-1732704895089-ec0e78d7ce91"),
  tokyoRain: editorialImage("photo-1665712638676-ff7045551805"),
  spiritForest: editorialImage("photo-1610338732118-09d3b6fd030c"),
  fogForest: editorialImage("photo-1444724334165-e7050f2229a1"),
  redGate: editorialImage("photo-1771893351803-f1d244961c76"),
  spaceJazz: editorialImage("photo-1779384570690-c9665e4e07ed"),
  shrine: editorialImage("photo-1753164717773-2a876ce888ba"),
  ocean: editorialImage("photo-1724001637941-3b4e91555c35"),
}

const EXPANDED_PRODUCT_IMAGES = {
  knitMen: editorialImage("photo-1713392899774-5f1c261c4a77"),
  knitWomen: editorialImage("photo-1700150662401-9b96a5fedfbb"),
  skirt: editorialImage("photo-1631902143354-17e7031c7422"),
  skirtDetail: editorialImage("photo-1663126960431-ed92d1dd4cd6"),
  fittedTee: editorialImage("photo-1599255068390-206e0d068539"),
  fittedTeeDetail: editorialImage("photo-1604520164966-8ca929961ebe"),
  cargo: editorialImage("photo-1660486044177-45cd45bb5e99"),
  cargoDetail: editorialImage("photo-1552902865-b72c031ac5ea"),
}

const MERCH_IMAGES = {
  figureShelf: editorialImage("photo-1621478374422-35206faeddfb"),
  figureSolo: editorialImage("photo-1714537076751-f3955b5578a7"),
  figureDisplay: editorialImage("photo-1765633358993-c8a68fd47d6f"),
  figureArt: editorialImage("photo-1770116119301-87ff10661443"),
  tote: editorialImage("photo-1654707634802-a8282d72950e"),
  toteDetail: editorialImage("photo-1654707635472-15b150245847"),
  vinyl: editorialImage("photo-1669801158950-f663cf15298c"),
  turntable: editorialImage("photo-1603048588665-791ca8aea617"),
  poster: editorialImage("photo-1595419909375-acd5e8a25f52"),
  posterWall: editorialImage("photo-1786946332635-16f75eb058dd"),
  mug: editorialImage("photo-1794135334807-0eeccfd63158"),
  mugLifestyle: editorialImage("photo-1764531051778-353a0bf750cf"),
  pins: editorialImage("photo-1574097638739-725b61f511a5"),
  pinsDetail: editorialImage("photo-1574097639425-d1dce599e9f3"),
}

interface OriginalCollection {
  name: string
  slug: string
  imageKey: string
  label: string
  story: string
  mood: string
}

interface OriginalProductSpec {
  id: number
  seriesSlug: string
}

interface OriginalCatalog {
  collections: OriginalCollection[]
  placeholderCategoryCounts: Record<Exclude<Category, "All">, number>
  products: OriginalProductSpec[]
}

const ORIGINAL_CATALOG: OriginalCatalog = originalCatalogData

const ORIGINAL_COLLECTION_IMAGES: Record<string, string> = {
  tokyoRain: WORLD_IMAGES.tokyoRain,
  cyberCity: WORLD_IMAGES.cyberCity,
  spiritForest: WORLD_IMAGES.spiritForest,
  neoTokyo: WORLD_IMAGES.neoTokyo,
  spaceJazz: WORLD_IMAGES.spaceJazz,
  redGate: WORLD_IMAGES.redGate,
  shrine: WORLD_IMAGES.shrine,
  ocean: WORLD_IMAGES.ocean,
}

function buildOriginalProducts(): Product[] {
  const collections = new Map(
    ORIGINAL_CATALOG.collections.map((collection) => [
      collection.slug,
      collection,
    ]),
  )
  const categorySlots: Exclude<Category, "All">[] = [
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
  const remainingSlots = { ...ORIGINAL_CATALOG.placeholderCategoryCounts }
  const totalPlaceholderSlots = Object.values(remainingSlots).reduce(
    (total, count) => total + count,
    0,
  )
  if (totalPlaceholderSlots !== ORIGINAL_CATALOG.products.length) {
    throw new Error(
      "Placeholder category counts must match the number of catalog slots.",
    )
  }
  const balancedCategories: Exclude<Category, "All">[] = []
  while (balancedCategories.length < ORIGINAL_CATALOG.products.length) {
    for (const category of categorySlots) {
      if (remainingSlots[category] <= 0) continue
      balancedCategories.push(category)
      remainingSlots[category] -= 1
    }
  }
  const categorySlotNumber = new Map<string, number>()

  return ORIGINAL_CATALOG.products.map((spec, index) => {
    const collection = collections.get(spec.seriesSlug)
    if (!collection) {
      throw new Error(
        `Original product ${spec.id} references an unknown collection.`,
      )
    }

    const category = balancedCategories[index]
    if (!category) {
      throw new Error(`Missing placeholder category for product ${spec.id}.`)
    }
    const isApparel = [
      "Hoodies",
      "T-Shirts",
      "Jackets",
      "Knitwear",
      "Bottoms",
    ].includes(category)
    const slotNumber = (categorySlotNumber.get(category) ?? 0) + 1
    categorySlotNumber.set(category, slotNumber)
    const sizes: Size[] = isApparel
      ? ["XS", "S", "M", "L", "XL"]
      : category === "Figurines" || category === "Collectibles"
        ? ["Standard", "Deluxe"]
        : ["One Size"]
    const stock: Partial<Record<Size, number>> = {}
    for (const size of sizes) stock[size] = 0

    const collectionImage = ORIGINAL_COLLECTION_IMAGES[collection.imageKey]
    if (!collectionImage) {
      throw new Error(
        `Original collection ${collection.slug} has an unknown image key.`,
      )
    }

    return {
      id: spec.id,
      name: `${category} - Product slot ${String(slotNumber).padStart(2, "0")}`,
      series: collection.name,
      seriesSlug: collection.slug,
      price: 0,
      category,
      images: [collectionImage],
      tag: "PLACEHOLDER",
      isPlaceholder: true,
      sizes,
      stock,
      description: `Placeholder listing for a future ${category.toLowerCase()} product. Product name, images, options, price, and specifications will be added after you provide the approved details.`,
      details: [
        "Product details will be supplied by the store owner.",
        "This placeholder is not a real product and is not available for purchase.",
        "Inventory: zero.",
      ],
      materials: "To be supplied.",
      audience: isApparel ? ["Men", "Women"] : [],
      fit: "To be supplied.",
      modelInfo: isApparel
        ? "Sizing and fit details to be supplied."
        : "Product dimensions and imagery to be supplied.",
      weight: "To be supplied.",
      origin: "To be supplied.",
      artwork: "To be supplied.",
      care: ["To be supplied."],
      colors: undefined,
      department: isApparel ? "Apparel" : "Merchandise",
      optionLabel: isApparel
        ? "Size"
        : category === "Figurines" || category === "Collectibles"
          ? "Edition"
          : category === "Home & Print"
            ? "Format"
            : "Size",
      colorLabel: isApparel ? "Color" : "Finish",
    }
  })
}

const ORIGINAL_PRODUCTS = buildOriginalProducts()
const ORIGINAL_PRODUCTS_BY_ID = new Map(
  ORIGINAL_PRODUCTS.map((product) => [product.id, product]),
)

const LEGACY_SERIES_STORIES: Record<string, {
  label: string
  story: string
  mood: string
}> = {
  "akira-1988": {
    label: "Neo-Tokyo / 2019",
    story:
      "Engine noise, concrete heat, and the electric red of rebellion translated into heavyweight urban uniforms.",
    mood: "Speed · Rebellion · Megacity",
  },
  "stand-alone-complex": {
    label: "Section 9 / Network",
    story:
      "Precision layers inspired by cybernetic bodies, information warfare, and the reflective glow of a city that never disconnects.",
    mood: "Cybernetics · Surveillance · Rain",
  },
  "nerv-division": {
    label: "Tokyo-3 / Operations",
    story:
      "Utilitarian field pieces built around warning graphics, armored geometry, and the quiet tension before impact.",
    mood: "Defense · Geometry · Signal",
  },
  "studio-ghibli": {
    label: "Spirit world / Passage",
    story:
      "Soft structures and practical layers shaped by moss, wind, quiet trains, and the wonder hidden beside everyday life.",
    mood: "Wonder · Nature · Memory",
  },
  "cowboy-bebop": {
    label: "Solar system / 2071",
    story:
      "Garment-dyed essentials carrying the rhythm of late-night jazz, worn spacecraft, and unfinished goodbyes.",
    mood: "Jazz · Orbit · Noir",
  },
  "attack-on-titan": {
    label: "Beyond the wall / Recon",
    story:
      "Regiment-inspired outerwear engineered around movement, resolve, and insignia designed to be seen at distance.",
    mood: "Freedom · Regiment · Horizon",
  },
  "naruto-shippuden": {
    label: "Hidden Leaf / Field",
    story:
      "Durable fleece and quiet symbols drawn from training uniforms, village allegiance, and movement through the forest.",
    mood: "Chakra · Village · Motion",
  },
  "one-piece": {
    label: "Grand Line / Open sea",
    story:
      "Easy silhouettes for long journeys, built around crew identity, salt air, and the freedom of an unknown horizon.",
    mood: "Crew · Ocean · Freedom",
  },
  "jujutsu-kaisen": {
    label: "Tokyo Jujutsu High / Void",
    story:
      "Dense monochrome knits with shadow textures inspired by cursed energy and the impossible depth of an expanded domain.",
    mood: "Void · Energy · Shadow",
  },
  nana: {
    label: "Tokyo / After midnight",
    story:
      "Sharp black separates informed by live-house stages, punk tailoring, silver hardware, and friendships under pressure.",
    mood: "Punk · Romance · Tokyo",
  },
  "sailor-moon": {
    label: "Moon Kingdom / Eclipse",
    story:
      "Fitted essentials balancing celestial symbolism with the clean confidence of Tokyo street style after dark.",
    mood: "Moonlight · Orbit · Transformation",
  },
}

for (const collection of ORIGINAL_CATALOG.collections) {
  LEGACY_SERIES_STORIES[collection.slug] = {
    label: collection.label,
    story: collection.story,
    mood: collection.mood,
  }
}

const LEGACY_PRODUCTS: Product[] = [
  {
    id: 1,
    name: "Akira Neo Hoodie",
    series: "AKIRA 1988",
    seriesSlug: "akira-1988",
    price: 89,
    category: "Hoodies",
    images: [HOODIE_IMAGES[0], HOODIE_IMAGES[1], WORLD_IMAGES.neoTokyo],
    tag: "NEW",
    sizes: ["S", "M", "L", "XL"],
    stock: { S: 8, M: 3, L: 12, XL: 6 },
    description:
      "Heavyweight fleece with neo-Tokyo graphic. 400gsm brushed cotton interior with a clean exterior face.",
    details: [
      "400gsm brushed cotton fleece",
      "Embroidered Akira kaneda graphic",
      "Kangaroo pocket with hidden zip",
      "Ribbed cuffs and hem",
      "Unisex oversized fit",
    ],
    materials: "80% Cotton, 20% Polyester",
    audience: ["Men", "Women"],
    fit: "Oversized / dropped shoulder",
    modelInfo: "Kenji is 183cm, wearing M",
    weight: "400gsm heavyweight",
    origin: "Cut and sewn in Osaka, Japan",
    artwork: "High-density embroidery + water-based back print",
    care: [
      "Machine wash cold, inside out",
      "Do not bleach",
      "Lay flat to dry",
      "Do not iron artwork",
    ],
  },
  {
    id: 2,
    name: "Ghost in the Shell Tee",
    series: "STAND ALONE COMPLEX",
    seriesSlug: "stand-alone-complex",
    price: 42,
    category: "T-Shirts",
    images: [TEE_IMAGES[0], TEE_IMAGES[4], WORLD_IMAGES.cyberCity],
    tag: "COLLAB",
    sizes: ["XS", "S", "M", "L", "XL"],
    stock: { XS: 14, S: 9, M: 2, L: 18, XL: 11 },
    description:
      "100% ringspun cotton boxy tee with thermochromic Motoko print. Section 9 back embroidery included.",
    details: [
      "190gsm ringspun cotton",
      "Thermochromic front graphic",
      "Section 9 embroidery at back collar",
      "Pre-washed for vintage feel",
      "Boxy relaxed fit",
    ],
    materials: "100% Ringspun Cotton",
    audience: ["Women", "Men"],
    fit: "Boxy / cropped-at-hip",
    modelInfo: "Mika is 172cm, wearing S",
    weight: "190gsm midweight",
    origin: "Knitted in Wakayama, Japan",
    artwork: "Thermochromic chest print + collar embroidery",
    care: [
      "Cold wash only",
      "Wash with similar colors",
      "Hang dry in shade",
      "Do not dry clean",
    ],
  },
  {
    id: 3,
    name: "Evangelion Field Jacket",
    series: "NERV DIVISION",
    seriesSlug: "nerv-division",
    price: 148,
    category: "Jackets",
    images: [JACKET_IMAGES[0], JACKET_IMAGES[5], WORLD_IMAGES.tokyoRain],
    tag: "LIMITED",
    sizes: ["S", "M", "L"],
    stock: { S: 2, M: 1, L: 4 },
    description:
      "Military-grade nylon shell with NERV patch embroidery. 6-pocket utilitarian design built for Tokyo-3.",
    details: [
      "Ripstop nylon outer shell",
      "NERV woven patch at chest",
      "6 utility pockets",
      "Drawstring hem",
      "YKK zippers throughout",
    ],
    materials: "100% Ripstop Nylon",
    audience: ["Men"],
    fit: "Structured / relaxed utility",
    modelInfo: "Ren is 186cm, wearing L",
    weight: "280gsm lined shell",
    origin: "Assembled in Tokyo, Japan",
    artwork: "Woven NERV patches + tonal embroidery",
    care: [
      "Spot clean when possible",
      "Machine wash gentle",
      "Close all zips before wash",
      "Air dry only",
    ],
  },
  {
    id: 4,
    name: "Totoro Forest Hoodie",
    series: "STUDIO GHIBLI",
    seriesSlug: "studio-ghibli",
    price: 94,
    category: "Hoodies",
    images: [HOODIE_IMAGES[3], HOODIE_IMAGES[2], WORLD_IMAGES.spiritForest],
    sizes: ["XS", "S", "M", "L", "XL"],
    stock: { XS: 7, S: 12, M: 15, L: 9, XL: 5 },
    description:
      "Oversized silhouette with embroidered catbus detail. Pre-washed for vintage feel.",
    details: [
      "350gsm fleece",
      "Embroidered catbus at left chest",
      "Double-lined hood",
      "Kangaroo pocket",
      "Garment washed",
    ],
    materials: "75% Cotton, 25% Polyester",
    audience: ["Women", "Men"],
    fit: "Relaxed / cocoon silhouette",
    modelInfo: "Hana is 168cm, wearing S",
    weight: "350gsm heavyweight",
    origin: "Cut and sewn in Nagoya, Japan",
    artwork: "Micro-embroidered Catbus chest motif",
    care: [
      "Machine wash cold",
      "Use mild detergent",
      "Tumble dry low",
      "Steam to reshape",
    ],
  },
  {
    id: 5,
    name: "Bebop Crew Tee",
    series: "COWBOY BEBOP",
    seriesSlug: "cowboy-bebop",
    price: 38,
    category: "T-Shirts",
    images: [TEE_IMAGES[6], TEE_IMAGES[2], WORLD_IMAGES.spaceJazz],
    tag: "NEW",
    sizes: ["XS", "S", "M", "L"],
    stock: { XS: 10, S: 6, M: 4, L: 8 },
    description:
      "3-2-1 Let's jam. Space cowboy boxy fit. Garment dyed charcoal with screen-printed Bebop logo.",
    details: [
      "200gsm jersey cotton",
      "Screen-printed Bebop logo",
      "Garment dyed",
      "Dropped shoulder",
      "Boxy fit",
    ],
    materials: "100% Cotton",
    audience: ["Men", "Women"],
    fit: "Boxy / wide sleeve",
    modelInfo: "Spike is 181cm, wearing M",
    weight: "200gsm jersey",
    origin: "Garment dyed in Kyoto, Japan",
    artwork: "Cracked-ink Bebop screen print",
    care: [
      "Wash cold with dark colors",
      "Turn inside out",
      "Hang dry",
      "Expect natural dye variation",
    ],
  },
  {
    id: 7,
    name: "Survey Corps Coach Jacket",
    series: "ATTACK ON TITAN",
    seriesSlug: "attack-on-titan",
    price: 128,
    category: "Jackets",
    images: [JACKET_IMAGES[1], JACKET_IMAGES[4], WORLD_IMAGES.redGate],
    tag: "COLLAB",
    sizes: ["S", "M", "L", "XL"],
    stock: { S: 5, M: 3, L: 8, XL: 2 },
    description:
      "Wings of Freedom back print on satin shell coach jacket. Survey Corps regiment patch at chest.",
    details: [
      "Satin polyester shell",
      "Mesh lining",
      "Wings of Freedom back embroidery",
      "Woven regiment patch",
      "Snap button closure",
    ],
    materials: "100% Polyester Satin",
    audience: ["Men"],
    fit: "Athletic / size up for layering",
    modelInfo: "Eren is 184cm, wearing L",
    weight: "240gsm satin shell",
    origin: "Constructed in Kobe, Japan",
    artwork: "Overscale Wings of Freedom embroidery",
    care: [
      "Professional dry clean preferred",
      "Do not bleach",
      "Cool iron from reverse",
      "Store on broad hanger",
    ],
  },
  {
    id: 9,
    name: "Spirited Away Windbreaker",
    series: "STUDIO GHIBLI",
    seriesSlug: "studio-ghibli",
    price: 118,
    category: "Jackets",
    images: [JACKET_IMAGES[2], JACKET_IMAGES[0], WORLD_IMAGES.spiritForest],
    sizes: ["XS", "S", "M", "L", "XL"],
    stock: { XS: 9, S: 7, M: 5, L: 3, XL: 1 },
    description:
      "Lightweight packable windbreaker with Chihiro embroidery. Packs into chest pocket.",
    details: [
      "Packable into chest pocket",
      "Chihiro embroidery at back",
      "Taped seams",
      "Elastic cuffs and hem",
      "Water resistant",
    ],
    materials: "100% Recycled Nylon",
    audience: ["Women", "Men"],
    fit: "Relaxed / packable",
    modelInfo: "Chihiro is 170cm, wearing S",
    weight: "110gsm ultralight shell",
    origin: "Made from recycled nylon in Japan",
    artwork: "Tonal Chihiro silhouette embroidery",
    care: [
      "Machine wash gentle at 30°C",
      "Do not use softener",
      "Air dry",
      "Cool iron if needed",
    ],
  },
  {
    id: 10,
    name: "Naruto Village Hoodie",
    series: "NARUTO SHIPPUDEN",
    seriesSlug: "naruto-shippuden",
    price: 82,
    category: "Hoodies",
    images: [HOODIE_IMAGES[5], HOODIE_IMAGES[6], WORLD_IMAGES.shrine],
    tag: "NEW",
    sizes: ["S", "M", "L", "XL"],
    stock: { S: 8, M: 11, L: 9, XL: 4 },
    description:
      "Hidden Leaf Village symbol embroidered at chest. Heavyweight pullover hoodie with double-lined hood.",
    details: [
      "380gsm cotton fleece",
      "Hidden Leaf embroidery",
      "Double-lined hood",
      "Ribbed cuffs and hem",
      "Regular fit",
    ],
    materials: "80% Cotton, 20% Polyester",
    audience: ["Men"],
    fit: "Regular / easy layering",
    modelInfo: "Daichi is 180cm, wearing M",
    weight: "380gsm heavyweight",
    origin: "Cut and sewn in Osaka, Japan",
    artwork: "Satin-stitch Hidden Leaf embroidery",
    care: [
      "Machine wash cold",
      "Wash inside out",
      "Tumble dry low",
      "Do not iron embroidery",
    ],
  },
  {
    id: 11,
    name: "One Piece Straw Hat Tee",
    series: "ONE PIECE",
    seriesSlug: "one-piece",
    price: 40,
    category: "T-Shirts",
    images: [TEE_IMAGES[5], TEE_IMAGES[1], WORLD_IMAGES.ocean],
    sizes: ["XS", "S", "M", "L", "XL"],
    stock: { XS: 13, S: 10, M: 8, L: 6, XL: 3 },
    description:
      "Straw Hat Pirates crew emblem. Oversized boxy cut in 200gsm jersey cotton.",
    details: [
      "200gsm jersey",
      "Crew emblem print",
      "Oversized fit",
      "Drop shoulder",
      "Unisex sizing",
    ],
    materials: "100% Cotton",
    audience: ["Men", "Women"],
    fit: "Oversized / drop shoulder",
    modelInfo: "Luca is 178cm, wearing M",
    weight: "200gsm compact jersey",
    origin: "Printed and finished in Tokyo, Japan",
    artwork: "Discharge-print Straw Hat crew emblem",
    care: [
      "Machine wash cold",
      "Wash print inside out",
      "Do not bleach",
      "Line dry",
    ],
  },
  {
    id: 13,
    name: "Jujutsu Void Knit",
    series: "JUJUTSU KAISEN",
    seriesSlug: "jujutsu-kaisen",
    price: 112,
    category: "Knitwear",
    images: [
      EXPANDED_PRODUCT_IMAGES.knitMen,
      EXPANDED_PRODUCT_IMAGES.knitWomen,
      WORLD_IMAGES.cyberCity,
    ],
    tag: "NEW",
    sizes: ["XS", "S", "M", "L", "XL"],
    stock: { XS: 4, S: 8, M: 12, L: 7, XL: 3 },
    description:
      "Dense cotton-merino knit with a tonal Infinite Void jacquard that emerges under directional light.",
    details: [
      "12-gauge double jacquard",
      "Ribbed mock neck",
      "Dropped shoulder",
      "Tonal domain motif",
      "Fully fashioned seams",
    ],
    materials: "70% Cotton, 30% Merino Wool",
    audience: ["Men", "Women"],
    fit: "Relaxed / architectural",
    modelInfo: "Akio is 182cm, wearing M; Mei is 171cm, wearing S",
    weight: "420gsm dense knit",
    origin: "Fully fashioned in Bishu, Japan",
    artwork: "Reversible Infinite Void jacquard",
    care: [
      "Hand wash cold",
      "Use wool-safe detergent",
      "Dry flat",
      "Store folded",
    ],
    colors: ["Void Black", "Cursed Charcoal"],
    fitScale: 4,
  },
  {
    id: 14,
    name: "NANA Tokyo Pleated Skirt",
    series: "NANA",
    seriesSlug: "nana",
    price: 86,
    category: "Bottoms",
    images: [
      EXPANDED_PRODUCT_IMAGES.skirt,
      EXPANDED_PRODUCT_IMAGES.skirtDetail,
      WORLD_IMAGES.tokyoRain,
    ],
    tag: "LIMITED",
    sizes: ["XS", "S", "M", "L"],
    stock: { XS: 5, S: 9, M: 6, L: 2 },
    description:
      "Knife-pleated midi skirt with removable chain hardware and a stage-ready asymmetric wrap panel.",
    details: [
      "Permanent knife pleats",
      "Removable nickel-free chain",
      "Hidden side zip",
      "Asymmetric overlay",
      "Soft cupro lining",
    ],
    materials: "65% Recycled Polyester, 35% Viscose",
    audience: ["Women"],
    fit: "High rise / fluid A-line",
    modelInfo: "Ren is 169cm, wearing S",
    weight: "260gsm draped twill",
    origin: "Pleated and assembled in Tokyo, Japan",
    artwork: "Laser-etched rose hardware",
    care: [
      "Dry clean only",
      "Remove chain before cleaning",
      "Steam pleats lightly",
      "Hang from waist tabs",
    ],
    colors: ["Stage Black", "Smoke Plaid"],
    fitScale: 2,
  },
  {
    id: 15,
    name: "Moon Eclipse Baby Tee",
    series: "SAILOR MOON",
    seriesSlug: "sailor-moon",
    price: 46,
    category: "T-Shirts",
    images: [
      EXPANDED_PRODUCT_IMAGES.fittedTee,
      EXPANDED_PRODUCT_IMAGES.fittedTeeDetail,
      WORLD_IMAGES.shrine,
    ],
    tag: "NEW",
    sizes: ["XS", "S", "M", "L"],
    stock: { XS: 8, S: 14, M: 9, L: 4 },
    description:
      "Compact rib baby tee with a micro crystal moon mark and contrast eclipse binding.",
    details: [
      "2×2 compact rib",
      "Micro crystal moon emblem",
      "Contrast neckline binding",
      "Coverstitched hem",
      "Pre-shrunk finish",
    ],
    materials: "95% Cotton, 5% Elastane",
    audience: ["Women"],
    fit: "Fitted / cropped",
    modelInfo: "Usagi is 167cm, wearing S",
    weight: "220gsm stretch rib",
    origin: "Knitted and finished in Wakayama, Japan",
    artwork: "Heat-set crystal moon constellation",
    care: [
      "Machine wash cold",
      "Use a wash bag",
      "Lay flat to dry",
      "Do not iron crystals",
    ],
    colors: ["Eclipse Black", "Lunar White"],
    fitScale: 1,
  },
  {
    id: 16,
    name: "Akira Utility Cargo",
    series: "AKIRA 1988",
    seriesSlug: "akira-1988",
    price: 124,
    category: "Bottoms",
    images: [
      EXPANDED_PRODUCT_IMAGES.cargo,
      EXPANDED_PRODUCT_IMAGES.cargoDetail,
      WORLD_IMAGES.neoTokyo,
    ],
    tag: "COLLAB",
    sizes: ["XS", "S", "M", "L", "XL"],
    stock: { XS: 3, S: 7, M: 11, L: 8, XL: 4 },
    description:
      "Articulated cargo trouser with modular pockets and reflective Neo-Tokyo route markings.",
    details: [
      "Water-resistant cotton nylon",
      "Articulated knee panels",
      "Six functional pockets",
      "Adjustable hem tabs",
      "Reflective route print",
    ],
    materials: "62% Cotton, 38% Recycled Nylon",
    audience: ["Men", "Women"],
    fit: "Relaxed taper / mid rise",
    modelInfo: "Tetsuo is 179cm, wearing M",
    weight: "300gsm utility weave",
    origin: "Cut and sewn in Kojima, Japan",
    artwork: "Reflective Neo-Tokyo route transfer",
    care: [
      "Machine wash cold",
      "Fasten all hardware",
      "Line dry",
      "Do not iron reflective print",
    ],
    colors: ["Asphalt Black", "Concrete Grey"],
    fitScale: 3,
  },
  {
    id: 17,
    name: "Grand Line Luffy Figure",
    series: "ONE PIECE",
    seriesSlug: "one-piece",
    price: 96,
    category: "Figurines",
    images: [
      MERCH_IMAGES.figureShelf,
      MERCH_IMAGES.figureSolo,
      WORLD_IMAGES.ocean,
    ],
    tag: "LIMITED",
    sizes: ["Standard", "Deluxe"],
    stock: { Standard: 12, Deluxe: 4 },
    description:
      "A dynamic Grand Line display figure with interchangeable expression and arm parts.",
    details: [
      "1/8 scale display figure",
      "Interchangeable face and arm parts",
      "Numbered display base",
      "PVC and ABS construction",
      "Collector window box",
    ],
    materials: "PVC, ABS, acrylic display base",
    audience: [],
    fit: "Standard or Deluxe edition",
    modelInfo: "28cm high × 18cm wide",
    weight: "1.1kg boxed",
    origin: "Sculpted in Tokyo, produced in Japan",
    artwork: "Hand-finished gradient paint and weathering",
    care: [
      "Display away from direct sun",
      "Dust with a soft brush",
      "Do not use solvents",
      "Adult collectible, age 15+",
    ],
    colors: ["Classic Finish", "Weathered Finish"],
    department: "Merchandise",
    optionLabel: "Edition",
    colorLabel: "Finish",
  },
  {
    id: 18,
    name: "NERV Unit-01 Display Bust",
    series: "NERV DIVISION",
    seriesSlug: "nerv-division",
    price: 138,
    category: "Figurines",
    images: [
      MERCH_IMAGES.figureArt,
      MERCH_IMAGES.figureDisplay,
      WORLD_IMAGES.tokyoRain,
    ],
    tag: "COLLAB",
    sizes: ["Standard", "Deluxe"],
    stock: { Standard: 8, Deluxe: 2 },
    description:
      "Architectural Unit-01 bust with translucent armor inserts and an illuminated NERV base.",
    details: [
      "24cm polystone bust",
      "Translucent armor panels",
      "USB-C illuminated base",
      "Magnetic shoulder pylons",
      "Serialized authenticity card",
    ],
    materials: "Polystone, ABS, LED components",
    audience: [],
    fit: "Standard or illuminated Deluxe",
    modelInfo: "24cm high × 20cm deep",
    weight: "2.4kg boxed",
    origin: "Designed and assembled in Tokyo, Japan",
    artwork: "Multi-layer metallic and matte armor finish",
    care: [
      "Indoor display only",
      "Use supplied USB cable",
      "Dust with microfiber cloth",
      "Handle by the base",
    ],
    colors: ["Unit-01 Finish", "Monochrome Test Type"],
    department: "Merchandise",
    optionLabel: "Edition",
    colorLabel: "Finish",
  },
  {
    id: 19,
    name: "Spirit Forest Utility Tote",
    series: "STUDIO GHIBLI",
    seriesSlug: "studio-ghibli",
    price: 48,
    category: "Accessories",
    images: [
      MERCH_IMAGES.tote,
      MERCH_IMAGES.toteDetail,
      WORLD_IMAGES.spiritForest,
    ],
    tag: "NEW",
    sizes: ["One Size"],
    stock: { "One Size": 24 },
    description:
      "Structured utility tote with forest-spirit jacquard lining and convertible shoulder straps.",
    details: [
      "14L everyday capacity",
      "Padded internal laptop sleeve",
      "Two exterior utility pockets",
      "Convertible carry straps",
      "Reinforced base panel",
    ],
    materials: "Recycled cotton canvas, nylon lining",
    audience: [],
    fit: "One size / adjustable carry",
    modelInfo: "42 × 34 × 10cm",
    weight: "620g",
    origin: "Sewn in Kurashiki, Japan",
    artwork: "Tonal forest-spirit embroidery",
    care: ["Spot clean", "Do not machine wash", "Air dry open", "Store flat"],
    colors: ["Soot Black", "Moss Charcoal"],
    department: "Merchandise",
    optionLabel: "Format",
  },
  {
    id: 20,
    name: "Cursed Energy Crossbody",
    series: "JUJUTSU KAISEN",
    seriesSlug: "jujutsu-kaisen",
    price: 64,
    category: "Accessories",
    images: [
      MERCH_IMAGES.toteDetail,
      MERCH_IMAGES.tote,
      WORLD_IMAGES.cyberCity,
    ],
    sizes: ["One Size"],
    stock: { "One Size": 15 },
    description:
      "Compact technical crossbody with modular webbing and a reflective cursed-energy seal.",
    details: [
      "3.5L capacity",
      "Water-resistant coated canvas",
      "Adjustable quick-release strap",
      "Hidden passport pocket",
      "YKK AquaGuard zip",
    ],
    materials: "Recycled nylon, coated canvas",
    audience: [],
    fit: "One size / adjustable strap",
    modelInfo: "26 × 18 × 8cm",
    weight: "380g",
    origin: "Assembled in Osaka, Japan",
    artwork: "Reflective cursed-energy transfer",
    care: [
      "Wipe clean",
      "Do not soak",
      "Air dry",
      "Keep hardware free of sand",
    ],
    colors: ["Void Black", "Seal Grey"],
    department: "Merchandise",
    optionLabel: "Format",
  },
  {
    id: 21,
    name: "Bebop Sessions Vinyl",
    series: "COWBOY BEBOP",
    seriesSlug: "cowboy-bebop",
    price: 52,
    category: "Collectibles",
    images: [
      MERCH_IMAGES.vinyl,
      MERCH_IMAGES.turntable,
      WORLD_IMAGES.spaceJazz,
    ],
    tag: "LIMITED",
    sizes: ["Standard", "Deluxe"],
    stock: { Standard: 18, Deluxe: 6 },
    description:
      "A double-LP jazz session pressing with gatefold liner notes and archival spacecraft artwork.",
    details: [
      "Two 180g vinyl records",
      "Remastered session sequence",
      "Gatefold sleeve",
      "12-page liner booklet",
      "Anti-static inner sleeves",
    ],
    materials: "180g vinyl, FSC-certified paper",
    audience: [],
    fit: "Standard black or Deluxe red pressing",
    modelInfo: "12-inch double LP",
    weight: "720g",
    origin: "Pressed in Yokohama, Japan",
    artwork: "Archival Bebop schematics and session notes",
    care: [
      "Store vertically",
      "Use anti-static brush",
      "Keep away from heat",
      "Handle by edges",
    ],
    colors: ["Jet Black Pressing", "Red Tail Pressing"],
    department: "Merchandise",
    optionLabel: "Edition",
    colorLabel: "Edition",
  },
  {
    id: 22,
    name: "NANA Live House Print Set",
    series: "NANA",
    seriesSlug: "nana",
    price: 38,
    category: "Home & Print",
    images: [
      MERCH_IMAGES.poster,
      MERCH_IMAGES.posterWall,
      WORLD_IMAGES.tokyoRain,
    ],
    sizes: ["One Size"],
    stock: { "One Size": 30 },
    description:
      "A numbered set of three monochrome live-house prints on museum-grade uncoated stock.",
    details: [
      "Three A3 art prints",
      "250gsm archival paper",
      "Individually numbered",
      "Blind-embossed LOXADA mark",
      "Rigid protective mailer",
    ],
    materials: "FSC archival paper, soy-based ink",
    audience: [],
    fit: "A3 print set",
    modelInfo: "29.7 × 42cm each",
    weight: "420g packed",
    origin: "Printed in Tokyo, Japan",
    artwork: "Two-color risograph live-house series",
    care: [
      "Frame behind UV glass",
      "Keep dry",
      "Handle with clean hands",
      "Ships unframed",
    ],
    colors: ["Black / Bone", "Black / Signal Red"],
    department: "Merchandise",
    optionLabel: "Format",
  },
  {
    id: 23,
    name: "Moon Kingdom Ceramic Mug",
    series: "SAILOR MOON",
    seriesSlug: "sailor-moon",
    price: 32,
    category: "Home & Print",
    images: [MERCH_IMAGES.mug, MERCH_IMAGES.mugLifestyle, WORLD_IMAGES.shrine],
    tag: "NEW",
    sizes: ["One Size"],
    stock: { "One Size": 22 },
    description:
      "Hand-glazed stoneware mug with a subtle moon-phase relief and metallic crescent interior.",
    details: [
      "360ml capacity",
      "Hand-glazed stoneware",
      "Embossed moon phases",
      "Metallic crescent detail",
      "Gift-ready rigid box",
    ],
    materials: "Japanese stoneware, food-safe glaze",
    audience: [],
    fit: "360ml vessel",
    modelInfo: "9cm high × 8.5cm diameter",
    weight: "410g",
    origin: "Fired in Seto, Japan",
    artwork: "Relief moon phases with metallic glaze",
    care: [
      "Hand wash recommended",
      "Not microwave safe",
      "Avoid abrasive cleaners",
      "Dry before storing",
    ],
    colors: ["Eclipse Black", "Lunar White"],
    department: "Merchandise",
    optionLabel: "Format",
  },
  {
    id: 24,
    name: "Scout Regiment Pin Set",
    series: "ATTACK ON TITAN",
    seriesSlug: "attack-on-titan",
    price: 28,
    category: "Collectibles",
    images: [MERCH_IMAGES.pins, MERCH_IMAGES.pinsDetail, WORLD_IMAGES.redGate],
    sizes: ["Standard", "Deluxe"],
    stock: { Standard: 26, Deluxe: 9 },
    description:
      "Hard-enamel regiment insignia set with locking backs and a numbered archive card.",
    details: [
      "Four hard-enamel pins",
      "Polished black-nickel finish",
      "Locking metal backs",
      "Numbered archive card",
      "Deluxe adds display pennant",
    ],
    materials: "Black nickel, hard enamel, card stock",
    audience: [],
    fit: "Four-pin set",
    modelInfo: "Pins range from 24–38mm",
    weight: "160g boxed",
    origin: "Finished in Kyoto, Japan",
    artwork: "Recessed enamel regiment insignia",
    care: [
      "Keep dry",
      "Polish with soft cloth",
      "Store with backs attached",
      "Contains small parts",
    ],
    colors: ["Black Nickel", "Antique Silver"],
    department: "Merchandise",
    optionLabel: "Edition",
    colorLabel: "Finish",
  },
  ...ORIGINAL_PRODUCTS,
]

const LEGACY_SERIES_LIST = [
  ...ORIGINAL_CATALOG.collections.map((collection) => {
    const image = ORIGINAL_COLLECTION_IMAGES[collection.imageKey]
    if (!image) {
      throw new Error(
        `Original collection ${collection.slug} has an unknown image key.`,
      )
    }
    return {
      name: collection.name,
      slug: collection.slug,
      image,
      count: ORIGINAL_CATALOG.products.filter(
        (product) => product.seriesSlug === collection.slug,
      ).length,
    }
  }),
  {
    name: "AKIRA 1988",
    slug: "akira-1988",
    image: WORLD_IMAGES.neoTokyo,
    count: 2,
  },
  {
    name: "STAND ALONE COMPLEX",
    slug: "stand-alone-complex",
    image: WORLD_IMAGES.cyberCity,
    count: 1,
  },
  {
    name: "STUDIO GHIBLI",
    slug: "studio-ghibli",
    image: WORLD_IMAGES.spiritForest,
    count: 3,
  },
  {
    name: "NERV DIVISION",
    slug: "nerv-division",
    image: WORLD_IMAGES.tokyoRain,
    count: 2,
  },
  {
    name: "COWBOY BEBOP",
    slug: "cowboy-bebop",
    image: WORLD_IMAGES.spaceJazz,
    count: 2,
  },
  {
    name: "ATTACK ON TITAN",
    slug: "attack-on-titan",
    image: WORLD_IMAGES.redGate,
    count: 2,
  },
  {
    name: "NARUTO SHIPPUDEN",
    slug: "naruto-shippuden",
    image: WORLD_IMAGES.shrine,
    count: 1,
  },
  { name: "ONE PIECE", slug: "one-piece", image: WORLD_IMAGES.ocean, count: 2 },
  {
    name: "JUJUTSU KAISEN",
    slug: "jujutsu-kaisen",
    image: WORLD_IMAGES.cyberCity,
    count: 1,
  },
  { name: "NANA", slug: "nana", image: WORLD_IMAGES.tokyoRain, count: 2 },
  {
    name: "SAILOR MOON",
    slug: "sailor-moon",
    image: WORLD_IMAGES.shrine,
    count: 2,
  },
]

export const PRODUCTS: Product[] = [...ANIME_PRODUCTS]
export const SERIES_LIST = ANIME_SERIES
export const SERIES_STORIES = ANIME_SERIES_STORIES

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

export function mergeProductCatalog(databaseProducts: Product[]): Product[] {
  const databaseProductsById = new Map(
    databaseProducts.map((product) => [product.id, product]),
  )

  return ANIME_PRODUCTS.map((product) => {
    const databaseProduct = databaseProductsById.get(product.id)
    const inventoryMatchesCatalog =
      databaseProduct?.seriesSlug === product.seriesSlug &&
      databaseProduct.category === product.category &&
      product.sizes.every((size) =>
        Object.prototype.hasOwnProperty.call(databaseProduct.stock, size),
      )

    return inventoryMatchesCatalog && databaseProduct
      ? { ...product, stock: databaseProduct.stock }
      : product
  })
}

export async function hydrateProductCatalog(): Promise<void> {
  const client = getSupabaseClient()
  const { data: productData, error: productsError } = await client
    .from("products")
    .select("*")
    .order("id")

  if (productsError) throw productsError
  const productRows = readRows(productData, isProductRow, "product catalog")
  if (productRows.length === 0) {
    throw new Error(
      "The Supabase catalog is empty. Run the storefront migration first.",
    )
  }

  const { data: variantData, error: variantsError } = await client
    .from("product_variants")
    .select("product_id, size, stock")

  if (variantsError) throw variantsError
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
    if (!stock) {
      throw new Error(
        `Inventory references missing product ${variant.product_id}.`,
      )
    }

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

  PRODUCTS.splice(0, PRODUCTS.length, ...mergeProductCatalog(databaseProducts))
}

import type { Product, Size } from "./products"

const image = (photoId: string) =>
  `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=1000&h=1250&q=85`

const productImage = (folder: string, name: string) =>
  `${import.meta.env.BASE_URL}product-images/${encodeURIComponent(folder)}/${encodeURIComponent(name)}.webp`

const SERIES = [
  {
    name: "POKÉMON",

    slug: "pokemon",

    motif: "Kanto Field",

    imageFolder: "Kanto Field (Pokemon)",

    image: "photo-1724001637941-3b4e91555c35",

    officialUrl: "https://www.pokemon.com/us/",

    story:
      "A field-guide capsule for trainers, built around discovery, type charts, and the thrill of setting out with a new companion.",
  },

  {
    name: "DRAGON BALL / Z",

    slug: "dragon-ball",

    motif: "Saiyan Era",

    imageFolder: "Saiyan Era (Dragon Ball Z)",

    image: "photo-1663512405561-6ca1e7289b6b",

    officialUrl: "https://dragon-ball-official.com/",

    story:
      "A high-energy collection translating the long-running Dragon Ball saga into training-ready graphics and collectible display pieces.",
  },

  {
    name: "ONE PIECE",

    slug: "one-piece",

    motif: "Grand Line",

    imageFolder: "Grand Line (One Piece)",

    image: "photo-1724001637941-3b4e91555c35",

    officialUrl: "https://one-piece.com/",

    story:
      "Crew insignia, open-sea palettes, and keepsakes for an adventure that follows Luffy and his crew in search of the ultimate treasure.",
  },

  {
    name: "NARUTO / SHIPPUDEN",

    slug: "naruto",

    motif: "Hidden Leaf",

    imageFolder: "Hidden Leaf (Naruto)",

    image: "photo-1753164717773-2a876ce888ba",

    officialUrl: "https://naruto-official.com/en",

    story:
      "A shinobi field kit spanning Naruto and Shippuden, with village-inspired symbols, training layers, and archive objects.",
  },

  {
    name: "ATTACK ON TITAN",

    slug: "attack-on-titan",

    motif: "Survey Corps",

    imageFolder: "Survey Corps (Attack On Titan)",

    image: "photo-1771893351803-f1d244961c76",

    officialUrl: "https://kodansha.us/series/attack-on-titan/",

    story:
      "A stark, utilitarian capsule shaped by the Survey Corps, its emblem, and the series' drive toward freedom beyond the walls.",
  },

  {
    name: "DEATH NOTE",

    slug: "death-note",

    motif: "Kira Investigation",

    imageFolder: "Kira Investigation (Death Note)",

    image: "photo-1665712638676-ff7045551805",

    officialUrl: "https://www.viz.com/death-note",

    story:
      "A noir archive of stark contrast, handwritten case notes, and the moral duel at the center of the supernatural thriller.",
  },

  {
    name: "DEMON SLAYER: KIMETSU NO YAIBA",

    slug: "demon-slayer",

    motif: "Demon Corps",

    imageFolder: "Demon Corps (Demon Slayer)",

    image: "photo-1610338732118-09d3b6fd030c",

    officialUrl: "https://kimetsu.com/",

    story:
      "A blade-era capsule inspired by the Demon Slayer Corps, traditional pattern language, and the resolve of Tanjiro's journey.",
  },

  {
    name: "FULLMETAL ALCHEMIST: BROTHERHOOD",

    slug: "fullmetal-alchemist-brotherhood",

    motif: "Amestrian Alchemy",

    imageFolder: "Amesterian Alchemy (Full Metal Alchemist)",

    image: "photo-1732704895089-ec0e78d7ce91",

    officialUrl: "https://www.viz.com/fullmetal-alchemist",

    story:
      "A study in exchange, transmutation circles, and the Elric brothers' search for a way to restore what was lost.",
  },

  {
    name: "MY HERO ACADEMIA",

    slug: "my-hero-academia",

    motif: "U.A. Hero",

    imageFolder: "UA Academy (My Hero Academia)",

    image: "photo-1732475530155-90158f3b5f79",

    officialUrl: "https://heroaca.com/",

    story:
      "A campus-to-city collection celebrating the next generation of heroes, their training, and the courage to keep moving forward.",
  },

  {
    name: "ONE-PUNCH MAN",

    slug: "one-punch-man",

    motif: "Hero Association",

    imageFolder: "Hero Association (One Punch Man)",

    image: "photo-1779384570690-c9665e4e07ed",

    officialUrl: "https://onepunchman-anime.net/",

    story:
      "A punchy, self-aware capsule drawn from the Hero Association and Saitama's quietly absurd search for a worthy challenge.",
  },
] as const

const PRODUCT_TYPES = [
  {
    category: "Hoodies",

    name: "Heavyweight Crest Hoodie",

    price: 2499,
  },

  {
    category: "T-Shirts",

    name: "Archive Graphic Tee",

    price: 599,
  },

  {
    category: "Figurines",

    name: "Collector Display Figure",

    price: 4999,
  },

  {
    category: "Collectibles",

    name: "Enamel Insignia Pin Set",

    price: 599,
  },

  {
    category: "Home & Print",

    name: "Numbered Archive Print Set",

    price: 1299,
  },
] as const

const APPAREL_SIZES: Size[] = ["XS", "S", "M", "L", "XL"]

const sourceNote =
  "LOXADA A.C.M. fan-inspired merchandise. Franchise trademarks and copyrights remain with their respective owners."

export const ANIME_SERIES = SERIES.map((series) => ({
  name: series.name,

  slug: series.slug,

  image: image(series.image),

  count: 5,

  officialUrl: series.officialUrl,

  story: series.story,
}))

export const ANIME_SERIES_STORIES = Object.fromEntries(
  SERIES.map((series) => [
    series.slug,

    {
      label: "LOXADA A.C.M. · SERIES ARCHIVE",

      story: series.story,

      mood: `${series.motif} · Archive · Collect`,
    },
  ]),
)

export const ANIME_PRODUCTS: Product[] = SERIES.flatMap((series, seriesIndex) =>
  PRODUCT_TYPES.map((type, productIndex) => {
    const isApparel = productIndex < 2

    const isFigure = productIndex === 2

    const sizes: Size[] = isApparel
      ? [...APPAREL_SIZES]
      : isFigure || productIndex === 3
        ? ["Standard", "Deluxe"]
        : ["One Size"]

    const stock: Partial<Record<Size, number>> = Object.fromEntries(
      sizes.map((size, sizeIndex) => [
        size,

        isApparel ? [5, 9, 14, 11, 6][sizeIndex] : sizeIndex === 0 ? 12 : 5,
      ]),
    )

    const productName = `${series.motif} ${type.name}`

    const seriesPremium =
      seriesIndex % 3 === 0 ? 300 : seriesIndex % 3 === 1 ? 150 : 0

    const price =
      productIndex === 1
        ? 599
        : productIndex === 2
          ? Math.min(5999, type.price + seriesPremium)
          : Math.max(599, type.price + seriesPremium)

    const description =
      productIndex === 0
        ? `A substantial, relaxed-fit hoodie built for everyday wear, featuring a raised ${series.motif} chest emblem, tonal back artwork, and a double-layer hood. Its dense brushed interior keeps the silhouette warm without feeling overly rigid.`
        : productIndex === 1
          ? `A softly structured everyday tee with original ${series.motif} archive artwork on the front and back. The slightly relaxed cut, reinforced neckline, and durable screen print make it an easy rotation piece for collectors and casual wear.`
          : productIndex === 2
            ? `A display-ready collector figure inspired by ${series.name}, with a detailed sculpt, layered paint finish, and a stable display base. The Deluxe edition includes an upgraded backdrop and premium collector packaging.`
            : productIndex === 3
              ? `A four-piece set of ${series.motif} insignia pins crafted with crisp raised lines and polished metal edging. Locking backs keep each piece secure, while the Deluxe edition adds an archival display card.`
              : `A numbered three-print collection interpreting ${series.motif} through original A3 artwork. Each print uses archival-grade stock with a matte finish and arrives protected in a rigid, unframed mailer.`

    const details =
      productIndex === 0
        ? [
            "420 GSM brushed cotton fleece with a relaxed, everyday silhouette.",

            `Original ${series.motif} chest emblem and tonal back graphic.`,

            "Double-layer hood, reinforced seams, and ribbed cuffs and hem.",

            "Sizes XS–XL; check the fit guide before ordering.",

            sourceNote,
          ]
        : productIndex === 1
          ? [
              "220 GSM combed cotton jersey with a relaxed unisex cut.",

              `Original ${series.motif} archive artwork, front and back.`,

              "Water-based screen print with a soft hand and colorfast finish.",

              "Sizes XS–XL; check the fit guide before ordering.",

              sourceNote,
            ]
          : productIndex === 2
            ? [
                `Detailed ${series.name} collector sculpt with layered paint work.`,

                "Two finish options: Standard and Deluxe.",

                "Stable display base and collector box included.",

                "Final character sculpt, materials, and dimensions require licensing approval.",

                sourceNote,
              ]
            : productIndex === 3
              ? [
                  `Four-piece ${series.motif} emblem set.`,

                  "Hard-enamel fill, polished metal edging, and locking backs.",

                  "Deluxe edition adds a small display card.",

                  "Keep away from small children; contains small parts.",

                  sourceNote,
                ]
              : [
                  `Three-print ${series.motif} art collection.`,

                  "A3-format prints on 250 GSM archival matte stock.",

                  "Ships unframed in a protective mailer.",

                  "Artwork is original fan-inspired work; official series art is not included.",

                  sourceNote,
                ]

    const category = type.category

    const department = isApparel ? "Apparel" : "Merchandise"

    return {
      id: seriesIndex * PRODUCT_TYPES.length + productIndex + 1,

      name: productName,

      series: series.name,

      seriesSlug: series.slug,

      price,

      category,

      images: [productImage(series.imageFolder, productName)],

      tag: ["FEATURED", "NEW", "COLLECTOR", "LIMITED", "ART DROP"][
        productIndex
      ],

      sizes,

      stock,

      description,

      details,

      materials:
        productIndex === 0
          ? "420 GSM cotton-polyester fleece; brushed interior; ribbed cotton blend trims."
          : productIndex === 1
            ? "220 GSM combed cotton; water-based graphic inks; ribbed cotton neckline."
            : productIndex === 2
              ? "PVC/ABS collector figure; hand-applied paint finish; acrylic display base."
              : productIndex === 3
                ? "Hard enamel, zinc alloy body, polished metal edging, and rubber locking backs."
                : "250 GSM acid-free matte art stock with archival pigment inks.",

      audience: isApparel ? ["Men", "Women"] : [],

      fit: isApparel
        ? "Relaxed unisex fit; size run XS–XL."
        : isFigure
          ? "Standard or Deluxe collector edition."
          : "One-size display or collection format.",

      modelInfo: isApparel
        ? "Garment measurements follow the size guide below."
        : isFigure
          ? "Approx. 18 cm Standard; 24 cm Deluxe."
          : "Three A3 prints, each 29.7 × 42 cm.",

      weight:
        productIndex === 0
          ? "Approx. 1.1 kg packed"
          : productIndex === 1
            ? "Approx. 0.35 kg packed"
            : productIndex === 2
              ? "Approx. 1.4 kg packed"
              : productIndex === 3
                ? "Approx. 0.12 kg packed"
                : "Approx. 0.8 kg packed",

      origin:
        "LOXADA A.C.M. original design; manufacturing location to be confirmed.",

      artwork: `Original fan-inspired ${series.motif} artwork.`,

      care: isApparel
        ? [
            "Wash inside out with similar colors.",

            "Use cold water and a gentle cycle.",

            "Do not iron directly over artwork.",

            "Dry flat to preserve the garment shape.",
          ]
        : [
            "Keep away from direct sunlight and moisture.",

            "Dust with a soft, dry cloth.",

            "Handle small parts with care.",

            "Store in the original protective packaging.",
          ],

      colors: isApparel
        ? ["Ink Black", "Washed Bone"]
        : productIndex === 2
          ? ["Standard Finish", "Deluxe Finish"]
          : ["Archive Black", "Signal Color"],

      fitScale: isApparel ? (productIndex === 0 ? 4 : 3) : undefined,

      department,

      optionLabel: isApparel
        ? "Size"
        : isFigure || productIndex === 3
          ? "Edition"
          : "Format",

      colorLabel: isApparel ? "Color" : "Finish",
    }
  }),
)

export const IMAGE_LICENSE_URL = "https://unsplash.com/license"

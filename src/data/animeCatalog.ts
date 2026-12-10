import type { Product, Size } from "./products"

const image = (photoId: string) =>
  `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=1000&h=1250&q=85`

const SERIES = [
  {
    name: "POKÉMON",

    slug: "pokemon",

    motif: "Kanto Field",

    image: "photo-1724001637941-3b4e91555c35",

    officialUrl: "https://www.pokemon.com/us/",

    story:
      "A field-guide capsule for trainers, built around discovery, type charts, and the thrill of setting out with a new companion.",
  },

  {
    name: "DRAGON BALL / Z",

    slug: "dragon-ball",

    motif: "Saiyan Era",

    image: "photo-1663512405561-6ca1e7289b6b",

    officialUrl: "https://dragon-ball-official.com/",

    story:
      "A high-energy collection translating the long-running Dragon Ball saga into training-ready graphics and collectible display pieces.",
  },

  {
    name: "ONE PIECE",

    slug: "one-piece",

    motif: "Grand Line",

    image: "photo-1724001637941-3b4e91555c35",

    officialUrl: "https://one-piece.com/",

    story:
      "Crew insignia, open-sea palettes, and keepsakes for an adventure that follows Luffy and his crew in search of the ultimate treasure.",
  },

  {
    name: "NARUTO / SHIPPUDEN",

    slug: "naruto",

    motif: "Hidden Leaf",

    image: "photo-1753164717773-2a876ce888ba",

    officialUrl: "https://naruto-official.com/en",

    story:
      "A shinobi field kit spanning Naruto and Shippuden, with village-inspired symbols, training layers, and archive objects.",
  },

  {
    name: "ATTACK ON TITAN",

    slug: "attack-on-titan",

    motif: "Survey Corps",

    image: "photo-1771893351803-f1d244961c76",

    officialUrl: "https://kodansha.us/series/attack-on-titan/",

    story:
      "A stark, utilitarian capsule shaped by the Survey Corps, its emblem, and the series' drive toward freedom beyond the walls.",
  },

  {
    name: "DEATH NOTE",

    slug: "death-note",

    motif: "Kira Investigation",

    image: "photo-1665712638676-ff7045551805",

    officialUrl: "https://www.viz.com/death-note",

    story:
      "A noir archive of stark contrast, handwritten case notes, and the moral duel at the center of the supernatural thriller.",
  },

  {
    name: "DEMON SLAYER: KIMETSU NO YAIBA",

    slug: "demon-slayer",

    motif: "Demon Corps",

    image: "photo-1610338732118-09d3b6fd030c",

    officialUrl: "https://kimetsu.com/",

    story:
      "A blade-era capsule inspired by the Demon Slayer Corps, traditional pattern language, and the resolve of Tanjiro's journey.",
  },

  {
    name: "FULLMETAL ALCHEMIST: BROTHERHOOD",

    slug: "fullmetal-alchemist-brotherhood",

    motif: "Amestrian Alchemy",

    image: "photo-1732704895089-ec0e78d7ce91",

    officialUrl: "https://www.viz.com/fullmetal-alchemist",

    story:
      "A study in exchange, transmutation circles, and the Elric brothers' search for a way to restore what was lost.",
  },

  {
    name: "MY HERO ACADEMIA",

    slug: "my-hero-academia",

    motif: "U.A. Hero",

    image: "photo-1732475530155-90158f3b5f79",

    officialUrl: "https://heroaca.com/",

    story:
      "A campus-to-city collection celebrating the next generation of heroes, their training, and the courage to keep moving forward.",
  },

  {
    name: "ONE-PUNCH MAN",

    slug: "one-punch-man",

    motif: "Hero Association",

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

    price: 88,

    images: [
      "photo-1614214191247-5b2d3a734f1b",

      "photo-1652823780977-b22c0ed84c97",
    ],
  },

  {
    category: "T-Shirts",

    name: "Archive Graphic Tee",

    price: 42,

    images: [
      "photo-1571455786673-9d9d6c194f90",

      "photo-1660486044177-45cd45bb5e99",
    ],
  },

  {
    category: "Figurines",

    name: "Collector Display Figure",

    price: 96,

    images: [
      "photo-1621478374422-35206faeddfb",

      "photo-1714537076751-f3955b5578a7",
    ],
  },

  {
    category: "Collectibles",

    name: "Enamel Insignia Pin Set",

    price: 28,

    images: [
      "photo-1574097638739-725b61f511a5",

      "photo-1574097639425-d1dce599e9f3",
    ],
  },

  {
    category: "Home & Print",

    name: "Numbered Archive Print Set",

    price: 36,

    images: [
      "photo-1595419909375-acd5e8a25f52",

      "photo-1786946332635-16f75eb058dd",
    ],
  },
] as const

const APPAREL_SIZES: Size[] = ["XS", "S", "M", "L", "XL"]

const sourceNote =
  "LOXADA A.C.M. concept listing; not official or licensed franchise merchandise. Final production and licensing are subject to confirmation."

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

    const conceptName = `${series.motif} ${type.name}`

    const description =
      productIndex === 0
        ? `A heavyweight hoodie with a relaxed profile, a ${series.motif} chest emblem, and a tonal back graphic, designed for easy everyday layering.`
        : productIndex === 1
          ? `A relaxed graphic tee featuring original ${series.motif} archive artwork across the front and back, finished with a clean, versatile silhouette.`
          : productIndex === 2
            ? `A display-ready figure for the ${series.name} collection, offered in Standard and Deluxe finishes with a collector box and display base.`
            : productIndex === 3
              ? `A four-piece ${series.motif} enamel insignia set with locking backs; the Deluxe edition adds a display card for your collection.`
              : `A numbered three-print set presenting ${series.motif} through original A3 archive-style artwork. The prints arrive unframed, ready to display or frame.`

    const details =
      productIndex === 0
        ? [
            "Heavyweight fleece with a relaxed, everyday silhouette.",

            `Original ${series.motif} chest emblem and tonal back graphic.`,

            "Ribbed cuffs and hem with a lined hood.",

            "Sizes XS–XL; check the fit guide before ordering.",

            sourceNote,
          ]
        : productIndex === 1
          ? [
              "Mid-weight cotton jersey with a relaxed unisex cut.",

              `Original ${series.motif} archive artwork, front and back.`,

              "Printed graphic concept; production method to be confirmed.",

              "Sizes XS–XL; check the fit guide before ordering.",

              sourceNote,
            ]
          : productIndex === 2
            ? [
                `Display figure concept from the ${series.name} archive.`,

                "Two finish options: Standard and Deluxe.",

                "Collector box and display base included in the concept.",

                "Final character sculpt, materials, and dimensions require licensing approval.",

                sourceNote,
              ]
            : productIndex === 3
              ? [
                  `Four-piece ${series.motif} emblem pin concept.`,

                  "Hard-enamel finish with locking metal backs.",

                  "Deluxe edition adds a small display card.",

                  "Keep away from small children; contains small parts.",

                  sourceNote,
                ]
              : [
                  `Three-print ${series.motif} art direction set.`,

                  "A3-format concept prints on archival-style stock.",

                  "Ships unframed in a protective mailer.",

                  "Artwork is original concept work; official series art is not included.",

                  sourceNote,
                ]

    const category = type.category

    const department = isApparel ? "Apparel" : "Merchandise"

    const categoryImageIndex = (seriesIndex + productIndex) % type.images.length

    const productImages = [
      image(type.images[categoryImageIndex]),

      image(type.images[(categoryImageIndex + 1) % type.images.length]),

      image(series.image),
    ]

    return {
      id: seriesIndex * PRODUCT_TYPES.length + productIndex + 1,

      name: conceptName,

      series: series.name,

      seriesSlug: series.slug,

      price: type.price,

      category,

      images: productImages,

      tag: ["FEATURED", "NEW", "COLLECTOR", "LIMITED", "ART DROP"][
        productIndex
      ],

      sizes,

      stock,

      description,

      details,

      materials: isApparel
        ? "Proposed cotton-rich fabric; final composition to be confirmed."
        : "Concept materials; final composition to be confirmed.",

      audience: isApparel ? ["Men", "Women"] : [],

      fit: isApparel
        ? "Relaxed unisex fit; concept size run XS–XL."
        : isFigure
          ? "Standard or Deluxe display edition."
          : "One size; display or collection format.",

      modelInfo: isApparel
        ? "Model sizing and measurements to be confirmed for production."
        : isFigure
          ? "Scale and final dimensions to be confirmed."
          : "Product dimensions to be confirmed.",

      weight: "Final packed weight to be confirmed.",

      origin:
        "LOXADA A.C.M. concept design; manufacturing location unconfirmed.",

      artwork: `Original ${series.motif} concept artwork; not official franchise art.`,

      care: isApparel
        ? [
            "Wash inside out with similar colors.",

            "Use cold water and a gentle cycle.",

            "Do not iron directly over artwork.",

            "Final care label to be confirmed.",
          ]
        : [
            "Keep away from direct sunlight and moisture.",

            "Dust with a soft, dry cloth.",

            "Handle small parts with care.",

            "Final care instructions to be confirmed.",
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

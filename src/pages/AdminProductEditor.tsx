import { Link, useNavigate, useParams } from "react-router"

import ProductEditor from "../admin/ProductEditor"
import { hydrateProductCatalog, PRODUCTS } from "../data/products"
import useDocumentMetadata from "../hooks/useDocumentMetadata"

const INVENTORY_PATH = "/admin?section=inventory"

export default function AdminProductEditor() {
  useDocumentMetadata()

  const navigate = useNavigate()
  const { productId } = useParams()
  const product =
    productId === undefined
      ? null
      : /^\d+$/.test(productId)
        ? PRODUCTS.find((item) => item.id === Number(productId))
        : undefined

  if (product === undefined) {
    return (
      <main className="min-h-screen bg-[#f2f1ed] p-5 sm:p-8">
        <div className="mx-auto max-w-4xl border border-black/15 bg-white/45 p-6 sm:p-8">
          <Link
            to={INVENTORY_PATH}
            className="font-mono text-xs uppercase tracking-wider underline underline-offset-4"
          >
            Back to inventory
          </Link>
          <h1 className="mt-8 font-display text-3xl font-black uppercase">
            Product not found
          </h1>
          <p className="mt-2 text-sm leading-6 text-black/55">
            This product is not in the active catalog. Return to inventory and
            choose a current product to edit.
          </p>
        </div>
      </main>
    )
  }

  const returnToInventory = () => {
    navigate(INVENTORY_PATH)
  }

  return (
    <main className="min-h-screen bg-[#f2f1ed] p-5 sm:p-8">
      <div className="mx-auto max-w-6xl">
        <Link
          to={INVENTORY_PATH}
          className="font-mono text-xs uppercase tracking-wider underline underline-offset-4"
        >
          Back to inventory
        </Link>
        <div className="mt-5 border border-black/15 bg-white/45 p-4 sm:p-6">
          <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-black/45">
            Admin / Inventory / {product ? "Edit product" : "Add product"}
          </p>
          <ProductEditor
            product={product}
            onClose={returnToInventory}
            onSaved={async () => {
              await hydrateProductCatalog()
              navigate(INVENTORY_PATH, { replace: true })
            }}
          />
        </div>
      </div>
    </main>
  )
}

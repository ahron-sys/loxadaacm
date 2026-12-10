import { useEffect } from "react"

import { useMatches } from "react-router"

export interface RouteMetadata {
  title?: string | ((params: Record<string, string | undefined>) => string)

  description?: string
}

const DEFAULT_TITLE = "LOXADA A.C.M. — Anime Culture Market"

const DEFAULT_DESCRIPTION =
  "Explore considered apparel and collectible pieces from the LOXADA A.C.M. archive."

function isRouteMetadata(value: unknown): value is RouteMetadata {
  return typeof value === "object" && value !== null
}

export default function useDocumentMetadata() {
  const matches = useMatches()

  const metadata = matches.reduce<RouteMetadata>((resolved, match) => {
    if (!isRouteMetadata(match.handle)) return resolved

    return { ...resolved, ...match.handle }
  }, {})

  const params = matches[matches.length - 1]?.params ?? {}

  const routeTitle =
    typeof metadata.title === "function"
      ? metadata.title(params)
      : (metadata.title ?? DEFAULT_TITLE)

  const title = routeTitle.includes("LOXADA A.C.M.")
    ? routeTitle
    : `${routeTitle} | LOXADA A.C.M.`

  const description = metadata.description ?? DEFAULT_DESCRIPTION

  useEffect(() => {
    document.title = title

    let descriptionElement = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    )

    if (!descriptionElement) {
      descriptionElement = document.createElement("meta")

      descriptionElement.name = "description"

      document.head.append(descriptionElement)
    }

    descriptionElement.content = description
  }, [title, description])
}

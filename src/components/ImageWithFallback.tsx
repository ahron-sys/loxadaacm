import { useState, type ImgHTMLAttributes } from "react"

type ImageWithFallbackProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string
}

const FALLBACK_IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 800'%3E%3Crect width='640' height='800' fill='%23e8e7e1'/%3E%3Cpath d='M240 350h160v120H240z' fill='none' stroke='%23888880' stroke-width='8'/%3E%3Cpath d='m250 450 45-45 35 35 25-25 35 35' fill='none' stroke='%23888880' stroke-width='8'/%3E%3Ctext x='320' y='530' text-anchor='middle' fill='%23888880' font-family='sans-serif' font-size='24'%3EImage unavailable%3C/text%3E%3C/svg%3E"

export default function ImageWithFallback({
  src,

  alt,

  className = "",

  loading = "lazy",

  decoding = "async",

  onLoad,

  onError,

  ...props
}: ImageWithFallbackProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null)

  const [loadedSource, setLoadedSource] = useState<string | null>(null)

  const isFallback = failedSource === src

  const isLoading = !isFallback && loadedSource !== src

  return (
    <img
      {...props}
      src={isFallback ? FALLBACK_IMAGE : src}
      alt={alt}
      loading={loading}
      decoding={decoding}
      className={`${className}${
        isLoading ? " motion-safe:animate-skeleton bg-site-card" : ""
      }`}
      onLoad={(event) => {
        setLoadedSource(src)

        onLoad?.(event)
      }}
      onError={(event) => {
        onError?.(event)

        if (!isFallback) setFailedSource(src)
      }}
    />
  )
}

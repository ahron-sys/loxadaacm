import { useState, type PointerEvent } from "react"

import ImageWithFallback from "./ImageWithFallback"

interface ImageZoomProps {
  src: string

  alt: string

  className?: string
}

const ZOOM = 2.2

export default function ImageZoom({
  src,

  alt,

  className = "",
}: ImageZoomProps) {
  const [zoomed, setZoomed] = useState(false)

  const [origin, setOrigin] = useState({ x: 50, y: 50 })

  const updateOrigin = (event: PointerEvent<HTMLImageElement>) => {
    if (event.pointerType === "touch") return

    const rect = event.currentTarget.getBoundingClientRect()

    const x = ((event.clientX - rect.left) / rect.width) * 100

    const y = ((event.clientY - rect.top) / rect.height) * 100

    setOrigin({
      x: Math.max(0, Math.min(100, x)),

      y: Math.max(0, Math.min(100, y)),
    })
  }

  return (
    <div className={`relative select-none overflow-hidden ${className}`}>
      <ImageWithFallback
        src={src}
        alt={alt}
        className="h-full w-full object-contain transition-transform duration-300 ease-out"
        onPointerMove={updateOrigin}
        style={{
          transform: zoomed ? `scale(${ZOOM})` : "scale(1)",

          transformOrigin: `${origin.x}% ${origin.y}%`,
        }}
        draggable={false}
      />
      <button
        type="button"
        onClick={() => setZoomed((current) => !current)}
        aria-label={zoomed ? "Zoom out" : "Zoom in"}
        aria-pressed={zoomed}
        className="absolute right-3 top-3 z-10 inline-flex items-center gap-2 border border-black/10 bg-white/95 px-3 py-2 font-mono text-xs uppercase tracking-wider text-black shadow-sm transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4"
        >
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m16 16 4 4M8 10.5h5" />
          {!zoomed && <path d="M10.5 8v5" />}
        </svg>
        {zoomed ? "Zoom out" : "Zoom in"}
      </button>
    </div>
  )
}

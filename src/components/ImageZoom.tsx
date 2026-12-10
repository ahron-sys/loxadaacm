import { useRef, useState, useCallback } from "react"
import ImageWithFallback from "./ImageWithFallback"

interface ImageZoomProps {
  src: string
  alt: string
  className?: string
}

const ZOOM = 2.5
const LENS = 120 // lens diameter px

export default function ImageZoom({
  src,
  alt,
  className = "",
}: ImageZoomProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [lens, setLens] = useState<{ x: number; y: number } | null>(null)
  const [zoomed, setZoomed] = useState<{ bgX: number; bgY: number } | null>(null)

  const handleMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = containerRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top

      // Clamp lens to stay within container
      const lx = Math.max(LENS / 2, Math.min(x, rect.width - LENS / 2))
      const ly = Math.max(LENS / 2, Math.min(y, rect.height - LENS / 2))

      setLens({ x: lx, y: ly })

      // Background position for zoomed preview
      const bgX = (x / rect.width) * 100
      const bgY = (y / rect.height) * 100
      setZoomed({ bgX, bgY })
    },
    [],
  )

  const handleLeave = () => {
    setLens(null)
    setZoomed(null)
  }

  return (
    <div
      className={`relative select-none ${className}`}
      ref={containerRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      {/* Base image */}
      <ImageWithFallback
        src={src}
        alt={alt}
        className="w-full h-full object-cover grayscale"
        draggable={false}
      />

      {/* Lens overlay */}
      {lens && (
        <div
          className="absolute pointer-events-none border-2 border-white/60 shadow-lg overflow-hidden"
          style={{
            width: LENS,
            height: LENS,
            borderRadius: "50%",
            left: lens.x - LENS / 2,
            top: lens.y - LENS / 2,
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage: `url(${src})`,
              backgroundSize: `${ZOOM * 100}%`,
              backgroundPosition: `${zoomed!.bgX}% ${zoomed!.bgY}%`,
              backgroundRepeat: "no-repeat",
              filter: "grayscale(1)",
            }}
          />
        </div>
      )}

      {/* Zoom hint */}
      {!lens && (
        <div className="absolute bottom-3 right-3 bg-black/50 text-white font-mono text-xs px-2 py-1 pointer-events-none backdrop-blur-sm">
          Hover to zoom
        </div>
      )}

      {/* Zoomed panel — right side, full height */}
      {zoomed && (
        <div className="hidden xl:block absolute top-0 left-[calc(100%+1rem)] w-80 h-full border border-site-border bg-site-bg overflow-hidden shadow-xl z-20">
          <div
            style={{
              width: "100%",
              height: "100%",
              backgroundImage: `url(${src})`,
              backgroundSize: `${ZOOM * 100}%`,
              backgroundPosition: `${zoomed.bgX}% ${zoomed.bgY}%`,
              backgroundRepeat: "no-repeat",
              filter: "grayscale(1)",
            }}
          />
          <div className="absolute top-3 left-3 bg-black/50 text-white font-mono text-xs px-2 py-0.5 backdrop-blur-sm">
            {ZOOM}× zoom
          </div>
        </div>
      )}
    </div>
  )
}

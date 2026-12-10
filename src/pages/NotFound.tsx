import { Link } from "react-router"

const GLITCH_CHARS = "アイウエオカキクケコサシスセソタチツテトナニヌネノ"
function glitchText(seed: number) {
  return Array.from(
    { length: 3 },
    (_, index) => GLITCH_CHARS[(seed + index * 7) % GLITCH_CHARS.length],
  ).join("")
}

export default function NotFound() {
  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center px-4 text-center select-none">
      {/* Giant 404 */}
      <div className="relative mb-6">
        <span
          className="font-display font-black text-[20vw] leading-none text-site-border pointer-events-none"
          aria-hidden
        >
          404
        </span>
        <span
          className="absolute inset-0 font-display font-black text-[20vw] leading-none text-site-fg opacity-0 hover:opacity-100 transition-opacity duration-75 pointer-events-none"
          style={{ clipPath: "inset(20% 0 60% 0)" }}
        >
          404
        </span>
      </div>

      {/* Katakana decoration */}
      <p className="font-mono text-xs tracking-[0.4em] text-site-muted mb-6 uppercase">
        {glitchText(3)} · PAGE NOT FOUND · {glitchText(17)}
      </p>

      <h1 className="font-display font-black text-3xl sm:text-5xl uppercase tracking-wide text-site-fg mb-3 leading-tight">
        Lost in the Grid
      </h1>
      <p className="font-mono text-sm text-site-muted max-w-xs leading-relaxed mb-10">
        The page you were looking for has faded into static. It may have moved
        or never existed in this timeline.
      </p>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="bg-black dark:bg-white text-white dark:text-black font-display font-bold uppercase text-xs tracking-widest px-8 py-3 hover:opacity-80 transition-opacity"
        >
          Return Home
        </Link>
        <Link
          to="/shop"
          className="border border-site-border text-site-fg font-display font-bold uppercase text-xs tracking-widest px-8 py-3 hover:bg-site-overlay transition-colors"
        >
          Shop All
        </Link>
      </div>

      {/* Decorative grid */}
      <div className="mt-20 grid grid-cols-8 gap-1 opacity-10 pointer-events-none">
        {Array.from({ length: 32 }).map((_, i) => (
          <div
            key={i}
            className="w-6 h-6 border border-site-border"
            style={{ opacity: (i * 7 + 3) % 11 > 5 ? 1 : 0 }}
          />
        ))}
      </div>
    </div>
  )
}

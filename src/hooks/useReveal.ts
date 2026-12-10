import { useEffect } from "react"

export function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll("[data-reveal]")
    if (!els.length) return

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view")
          }
        })
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    )

    els.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  })
}

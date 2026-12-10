import { useState } from "react"
import type { Size } from "../data/products"

interface SizeQuizProps {
  onResult: (size: Size) => void
  onClose: () => void
  category: string
}

type HeightRange = "under163" | "163to175" | "175to185" | "over185"
type WeightRange = "under60" | "60to75" | "75to90" | "over90"
type FitPref = "slim" | "regular" | "oversized"

function getRecommendation(
  height: HeightRange,
  weight: WeightRange,
  fit: FitPref,
): Size {
  const heightScore = { under163: 0, "163to175": 1, "175to185": 2, over185: 3 }[
    height
  ]
  const weightScore = { under60: 0, "60to75": 1, "75to90": 2, over90: 3 }[
    weight
  ]
  const combined = Math.round((heightScore + weightScore) / 2)
  const sizes: Size[] = ["XS", "S", "M", "L", "XL"]
  const baseIdx = Math.min(4, combined)
  const fitOffset = fit === "slim" ? -1 : fit === "oversized" ? 1 : 0
  return sizes[Math.max(0, Math.min(4, baseIdx + fitOffset))]
}

export default function SizeQuiz({
  onResult,
  onClose,
  category,
}: SizeQuizProps) {
  const [step, setStep] = useState<1 | 2 | 3 | "result">(1)
  const [height, setHeight] = useState<HeightRange | null>(null)
  const [weight, setWeight] = useState<WeightRange | null>(null)
  const [fit, setFit] = useState<FitPref | null>(null)

  const handleFinish = (selectedFit: FitPref) => {
    if (!height || !weight) return
    const size = getRecommendation(height, weight, selectedFit)
    setStep("result")
    setFit(selectedFit)
    setTimeout(() => onResult(size), 800)
  }

  const result =
    height && weight && fit ? getRecommendation(height, weight, fit) : null

  const heightOptions: { value: HeightRange; label: string }[] = [
    { value: "under163", label: "Under 163 cm / 5'4\"" },
    { value: "163to175", label: "163–175 cm / 5'4\"–5'9\"" },
    { value: "175to185", label: "175–185 cm / 5'9\"–6'1\"" },
    { value: "over185", label: "Over 185 cm / 6'1\"" },
  ]

  const weightOptions: { value: WeightRange; label: string }[] = [
    { value: "under60", label: "Under 60 kg / 132 lbs" },
    { value: "60to75", label: "60–75 kg / 132–165 lbs" },
    { value: "75to90", label: "75–90 kg / 165–198 lbs" },
    { value: "over90", label: "Over 90 kg / 198 lbs" },
  ]

  const fitOptions: { value: FitPref; label: string; desc: string }[] = [
    { value: "slim", label: "Slim", desc: "Close to body, structured" },
    { value: "regular", label: "Regular", desc: "True to size, relaxed" },
    { value: "oversized", label: "Oversized", desc: "Baggy, streetwear feel" },
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div className="relative bg-site-bg border border-site-border w-full max-w-md shadow-2xl animate-fade-up">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-site-border">
          <div>
            <h2 className="font-display font-black uppercase text-2xl text-site-fg">
              Size Finder
            </h2>
            <p className="font-mono text-xs text-site-muted">
              {step === "result"
                ? "Your recommendation"
                : `Step ${step} of 3 — ${["", "Height", "Weight", "Fit preference"][(step as number)] || ""}`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center hover:bg-site-overlay transition-colors text-site-muted hover:text-site-fg font-mono"
          >
            ×
          </button>
        </div>

        {/* Progress bar */}
        {step !== "result" && (
          <div className="h-0.5 bg-site-border">
            <div
              className="h-full bg-site-fg transition-all duration-400"
              style={{ width: `${(Number(step) / 3) * 100}%` }}
            />
          </div>
        )}

        <div className="p-6">
          {step === 1 && (
            <div>
              <p className="font-display font-bold uppercase text-sm mb-4 text-site-fg">
                What is your height?
              </p>
              <div className="space-y-2">
                {heightOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      setHeight(opt.value)
                      setStep(2)
                    }}
                    className={`w-full text-left px-4 py-3 border transition-colors font-mono text-sm ${
                      height === opt.value
                        ? "border-site-fg bg-site-overlay text-site-fg"
                        : "border-site-border text-site-muted hover:border-site-fg hover:text-site-fg"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <p className="font-display font-bold uppercase text-sm mb-4 text-site-fg">
                What is your weight?
              </p>
              <div className="space-y-2">
                {weightOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => {
                      setWeight(opt.value)
                      setStep(3)
                    }}
                    className={`w-full text-left px-4 py-3 border transition-colors font-mono text-sm ${
                      weight === opt.value
                        ? "border-site-fg bg-site-overlay text-site-fg"
                        : "border-site-border text-site-muted hover:border-site-fg hover:text-site-fg"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setStep(1)}
                className="mt-4 font-mono text-xs text-site-muted hover:text-site-fg underline"
              >
                ← Back
              </button>
            </div>
          )}

          {step === 3 && (
            <div>
              <p className="font-display font-bold uppercase text-sm mb-4 text-site-fg">
                How do you like your {category.toLowerCase()} to fit?
              </p>
              <div className="space-y-2">
                {fitOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleFinish(opt.value)}
                    className="w-full text-left px-4 py-3 border border-site-border hover:border-site-fg transition-colors group"
                  >
                    <p className="font-display font-bold uppercase text-sm text-site-fg">
                      {opt.label}
                    </p>
                    <p className="font-mono text-xs text-site-muted">
                      {opt.desc}
                    </p>
                  </button>
                ))}
              </div>
              <button
                onClick={() => setStep(2)}
                className="mt-4 font-mono text-xs text-site-muted hover:text-site-fg underline"
              >
                ← Back
              </button>
            </div>
          )}

          {step === "result" && result && (
            <div className="text-center py-4">
              <p className="font-mono text-xs tracking-[0.3em] text-site-muted mb-3">
                YOUR RECOMMENDED SIZE
              </p>
              <div className="w-24 h-24 border-2 border-site-fg flex items-center justify-center mx-auto mb-4">
                <span className="font-display font-black text-4xl text-site-fg">
                  {result}
                </span>
              </div>
              <p className="font-mono text-sm text-site-muted mb-4">
                Based on your measurements and {fit} fit preference for{" "}
                {category.toLowerCase()}s.
              </p>
              <p className="font-mono text-xs text-site-muted">
                Selecting size for you…
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

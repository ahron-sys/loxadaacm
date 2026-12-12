import { useState } from "react"
import type { Size } from "../data/products"

interface SizeQuizProps {
  onResult: (size: Size) => void
  onClose: () => void
  category: string
  presentation?: "modal" | "page"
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
  presentation = "modal",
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
    <div
      role={presentation === "modal" ? "dialog" : "region"}
      aria-modal={presentation === "modal" ? true : undefined}
      aria-labelledby="size-finder-title"
      className={
        presentation === "modal"
          ? "fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-8"
          : "w-full"
      }
    >
      {presentation === "modal" && (
        <div
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          onClick={onClose}
        />
      )}
      <div
        className={
          presentation === "modal"
            ? "relative max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto border border-[#d0cfc8] bg-[#f5f4f0] text-[#111] shadow-2xl animate-fade-up sm:max-h-[calc(100vh-4rem)]"
            : "relative w-full bg-[#f5f4f0] text-[#111]"
        }
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d0cfc8] px-6 py-5">
          <div>
            <h2
              id="size-finder-title"
              className="font-display text-2xl font-black uppercase text-[#111]"
            >
              Size Finder
            </h2>
            <p className="font-mono text-xs text-[#666660]">
              {step === "result"
                ? "Your recommendation"
                : `Step ${step} of 3 — ${["", "Height", "Weight", "Fit preference"][(step as number)] || ""}`}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close size finder"
            className="flex h-10 w-10 items-center justify-center border border-[#d0cfc8] font-mono text-lg text-[#666660] transition-colors hover:border-[#111] hover:bg-[#111] hover:text-white"
          >
            ×
          </button>
        </div>

        {/* Progress bar */}
        {step !== "result" && (
          <div className="h-0.5 bg-[#d0cfc8]">
            <div
              className="h-full bg-[#111] transition-all duration-200"
              style={{ width: `${(Number(step) / 3) * 100}%` }}
            />
          </div>
        )}

        <div className="p-6">
          {step === 1 && (
            <div>
              <p className="mb-4 font-display text-sm font-bold uppercase text-[#111]">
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
                    className={`w-full border px-4 py-3 text-left font-mono text-sm transition-colors ${
                      height === opt.value
                        ? "border-[#111] bg-[#e8e7e1] text-[#111]"
                        : "border-[#d0cfc8] text-[#666660] hover:border-[#111] hover:text-[#111]"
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
              <p className="mb-4 font-display text-sm font-bold uppercase text-[#111]">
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
                    className={`w-full border px-4 py-3 text-left font-mono text-sm transition-colors ${
                      weight === opt.value
                        ? "border-[#111] bg-[#e8e7e1] text-[#111]"
                        : "border-[#d0cfc8] text-[#666660] hover:border-[#111] hover:text-[#111]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setStep(1)}
                className="mt-4 font-mono text-xs text-[#666660] underline hover:text-[#111]"
              >
                ← Back
              </button>
            </div>
          )}

          {step === 3 && (
            <div>
              <p className="mb-4 font-display text-sm font-bold uppercase text-[#111]">
                How do you like your {category.toLowerCase()} to fit?
              </p>
              <div className="space-y-2">
                {fitOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleFinish(opt.value)}
                    className="group w-full border border-[#d0cfc8] px-4 py-3 text-left transition-colors hover:border-[#111]"
                  >
                    <p className="font-display text-sm font-bold uppercase text-[#111]">
                      {opt.label}
                    </p>
                    <p className="font-mono text-xs text-[#666660]">
                      {opt.desc}
                    </p>
                  </button>
                ))}
              </div>
              <button
                onClick={() => setStep(2)}
                className="mt-4 font-mono text-xs text-[#666660] underline hover:text-[#111]"
              >
                ← Back
              </button>
            </div>
          )}

          {step === "result" && result && (
            <div className="text-center py-4">
              <p className="mb-3 font-mono text-xs tracking-[0.3em] text-[#666660]">
                YOUR RECOMMENDED SIZE
              </p>
              <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center border-2 border-[#111]">
                <span className="font-display text-4xl font-black text-[#111]">
                  {result}
                </span>
              </div>
              <p className="mb-4 font-mono text-sm text-[#666660]">
                Based on your measurements and {fit} fit preference for{" "}
                {category.toLowerCase()}s.
              </p>
              <button
                type="button"
                onClick={() => {
                  if (result) onResult(result)
                }}
                className="border border-[#111] bg-[#111] px-5 py-3 font-mono text-xs uppercase tracking-wider text-white transition-colors hover:bg-[#333]"
              >
                Continue with size {result}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

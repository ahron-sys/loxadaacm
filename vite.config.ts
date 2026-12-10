import tailwindcss from "@tailwindcss/vite"

import react from "@vitejs/plugin-react"

import path from "node:path"

import { defineConfig } from "vite"

const port = parseInt(process.env.PORT || "8443", 10)

const configuredBase = process.env.BASE_PATH?.trim()

const normalizedBase = configuredBase?.replace(/^\/+|\/+$/g, "")

const base = normalizedBase ? `/${normalizedBase}/` : "/"

export default defineConfig({
  base,

  plugins: [react(), tailwindcss()],

  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },

  server: {
    host: "0.0.0.0",

    port,

    strictPort: true,
  },

  preview: {
    host: "0.0.0.0",

    port,
  },
})

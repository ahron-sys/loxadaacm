import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  readJson,
  readStorage,
  removeStorage,
  writeJson,
  writeStorage,
  type StorageAdapter,
} from "./storage"

function createMemoryStorage(
  initial: Record<string, string> = {},
): StorageAdapter {
  const values = new Map(Object.entries(initial))

  return {
    getItem: (key) => values.get(key) ?? null,

    setItem: (key, value) => {
      values.set(key, value)
    },

    removeItem: (key) => {
      values.delete(key)
    },
  }
}

describe("storage helpers", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("reads JSON only when it passes the supplied validator", () => {
    const storage = createMemoryStorage({
      count: '"3"',
      invalid: '"wrong"',
      malformed: "{not json",
    })

    const isNumber = (value: unknown): value is number =>
      typeof value === "number"

    expect(readJson("count", 0, isNumber, storage)).toBe(0)

    expect(readJson("invalid", 0, isNumber, storage)).toBe(0)

    expect(readJson("malformed", 0, isNumber, storage)).toBe(0)

    expect(console.warn).toHaveBeenCalledTimes(3)
  })

  it("persists and removes values through the guarded helpers", () => {
    const storage = createMemoryStorage()

    expect(writeJson("cart", [{ id: 1 }], storage)).toBe(true)

    expect(readJson("cart", [], Array.isArray, storage)).toEqual([{ id: 1 }])

    expect(removeStorage("cart", storage)).toBe(true)

    expect(readStorage("cart", storage)).toBeNull()
  })

  it("reports storage failures without throwing into the app", () => {
    const storage: StorageAdapter = {
      getItem: () => {
        throw new Error("blocked")
      },

      setItem: () => {
        throw new Error("quota")
      },

      removeItem: () => {
        throw new Error("blocked")
      },
    }

    expect(readStorage("cart", storage)).toBeNull()

    expect(writeStorage("cart", "[]", storage)).toBe(false)

    expect(removeStorage("cart", storage)).toBe(false)

    expect(console.warn).toHaveBeenCalledTimes(3)
  })

  it("reports JSON values that cannot be serialized", () => {
    const cyclic: { self?: unknown } = {}
    cyclic.self = cyclic

    expect(writeJson("cyclic", cyclic, createMemoryStorage())).toBe(false)

    expect(console.warn).toHaveBeenCalledOnce()
  })
})

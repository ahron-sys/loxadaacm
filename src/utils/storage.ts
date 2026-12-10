export interface StorageAdapter {
  getItem(key: string): string | null

  setItem(key: string, value: string): void

  removeItem(key: string): void
}

function getLocalStorage(): StorageAdapter | null {
  if (typeof window === "undefined") return null

  try {
    return window.localStorage
  } catch (error) {
    console.warn("[storage] unable to access browser storage", error)

    return null
  }
}

export function readStorage(
  key: string,
  storage = getLocalStorage(),
): string | null {
  if (!storage) return null

  try {
    return storage.getItem(key)
  } catch (error) {
    console.warn(`[storage] unable to read "${key}"`, error)

    return null
  }
}

export function readJson<T>(
  key: string,

  fallback: T,

  isValid: (value: unknown) => value is T,

  storage?: StorageAdapter | null,
): T {
  const raw = readStorage(key, storage)

  if (raw === null) return fallback

  try {
    const value: unknown = JSON.parse(raw)

    if (isValid(value)) return value

    console.warn(`[storage] invalid data for "${key}"`)
  } catch (error) {
    console.warn(`[storage] unable to parse "${key}"`, error)
  }

  return fallback
}

export function writeStorage(
  key: string,
  value: string,
  storage = getLocalStorage(),
): boolean {
  if (!storage) return false

  try {
    storage.setItem(key, value)

    return true
  } catch (error) {
    console.warn(`[storage] unable to write "${key}"`, error)

    return false
  }
}

export function writeJson(
  key: string,
  value: unknown,
  storage?: StorageAdapter | null,
): boolean {
  try {
    const serialized = JSON.stringify(value)

    if (typeof serialized !== "string") {
      console.warn(`[storage] unable to serialize "${key}"`)

      return false
    }

    return writeStorage(key, serialized, storage)
  } catch (error) {
    console.warn(`[storage] unable to serialize "${key}"`, error)

    return false
  }
}

export function removeStorage(
  key: string,
  storage = getLocalStorage(),
): boolean {
  if (!storage) return false

  try {
    storage.removeItem(key)

    return true
  } catch (error) {
    console.warn(`[storage] unable to remove "${key}"`, error)

    return false
  }
}

/** What the phone's engine lacks and our code needs. Loaded before anything else. */
import { getRandomValues } from 'expo-crypto'
import './browser/window.ts'
import './browser/numbers.ts'

if (!globalThis.crypto?.getRandomValues)
  Object.defineProperty(globalThis, 'crypto', { value: { ...globalThis.crypto, getRandomValues } })

// What every browser has, under its own name.
Array.prototype.toSorted ??= function (by) {
  return [...this].sort(by)
}

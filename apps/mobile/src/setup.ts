/** What the phone's engine lacks and our code needs. Loaded before anything else. */
import { getRandomValues } from 'expo-crypto'

if (!globalThis.crypto?.getRandomValues)
  Object.defineProperty(globalThis, 'crypto', { value: { ...globalThis.crypto, getRandomValues } })

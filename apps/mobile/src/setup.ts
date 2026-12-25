/** What the phone's engine lacks and our code needs. Loaded before anything else. */
import { readAsWritten } from '@stillmine/core/plain'
import { getRandomValues } from 'expo-crypto'

readAsWritten()

if (!globalThis.crypto?.getRandomValues)
  Object.defineProperty(globalThis, 'crypto', { value: { ...globalThis.crypto, getRandomValues } })

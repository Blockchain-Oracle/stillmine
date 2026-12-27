/**
 * Only in test builds: keys that stand in for passkeys, kept on the phone in plain sight. A real one belongs to our web
 * address, and until that names this app no phone lets the app use one. `metro.config.js` puts this file in place of
 * `passkeys.ts`, and never in a build anyone else gets.
 */
import { PasskeyError, type Passkeys } from '@stillmine/core/keys/passkey'
import { phonePasskeys as real } from './passkeys.ts'

const KEPT = 'stillmine-test-keys'
const all = (): Record<string, string> => JSON.parse(localStorage.getItem(KEPT) ?? '{}')
const hex = (b: Uint8Array) => Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('')
const bytes = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => Number.parseInt(x, 16))
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

const standIns: Passkeys = {
  available: async () => true,
  async create() {
    const [id, secret] = [hex(random(16)), random(32)]
    localStorage.setItem(KEPT, JSON.stringify({ ...all(), [id]: hex(secret) }))
    return { id, secret }
  },
  async read(id) {
    const [which, secret] = Object.entries(all()).findLast(([k]) => !id || k === id) ?? []
    if (!which || !secret) throw new PasskeyError('cancelled')
    return { id: which, secret: bytes(secret) }
  },
}
export const phonePasskeys = process.env.EXPO_PUBLIC_REAL_PASSKEYS ? real : standIns

/** From recovery words to a normal Stellar key, by Stellar's own standard (SEP-5). */
import { hmac } from '@noble/hashes/hmac.js'
import { sha512 } from '@noble/hashes/sha2.js'
import { utf8ToBytes } from '@noble/hashes/utils.js'
import { mnemonicToSeed } from '@scure/bip39'

/** m/44'/148'/n'. 148 is Stellar's number. */
const PATH = [44, 148]
const HARD = 0x8000_0000

/** The secret 32 bytes of addresses 0, 1, 2… behind the same words. Wipe them after use. */
export async function secretsOf(words: string, count: number): Promise<Uint8Array[]> {
  const seed = await mnemonicToSeed(words)
  const top = hmac(sha512, utf8ToBytes('ed25519 seed'), seed)
  const parent = PATH.reduce<Uint8Array>((node, n) => child(node, n), top)
  const all = Array.from({ length: count }, (_, n) => {
    const node = child(parent, n)
    const secret = node.slice(0, 32)
    node.fill(0)
    return secret
  })
  for (const b of [seed, top, parent]) b.fill(0)
  return all
}

/** One step down (SLIP-0010). The first half is the key, the second what the next step needs. */
function child(node: Uint8Array, n: number): Uint8Array {
  const data = new Uint8Array(37)
  data.set(node.subarray(0, 32), 1)
  new DataView(data.buffer).setUint32(33, n + HARD)
  const next = hmac(sha512, node.subarray(32), data)
  data.fill(0)
  return next
}

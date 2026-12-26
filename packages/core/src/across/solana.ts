/**
 * Solana. Its addresses carry no check: with one letter wrong, it's still somebody's, or nobody's. Dollars there don't
 * lie at the address itself, but in an account worked out from it. So little of it is needed that no library is loaded.
 */
import { sha256 } from '@noble/hashes/sha2.js'

import { fromLetters } from './letters.ts'

/** The programs that keep coins there, the older and the newer one. Circle's dollar is in the first. */
export const COINS = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
export const COINS_TOO = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
/** What an ordinary address belongs to. */
export const PLAIN = '1'.repeat(32)
/** Circle's two programs: one carries words between networks, and one the money. The same on the test network. */
export const WORDS = 'CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC'
export const MONEY = 'CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe'
/** The one that says which account is whose. */
export const ACCOUNTS = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'

const P = 2n ** 255n - 19n
function power(base: bigint, times: bigint): bigint {
  let [b, all] = [base % P, 1n]
  for (let e = times; e; e >>= 1n) {
    if (e & 1n) all = (all * b) % P
    b = (b * b) % P
  }
  return all
}
const D = P - ((121_665n * power(121_666n, P - 2n)) % P)
/** Whether some key can sign for these bytes. An account that belongs to a program is one that no key can. */
export function hasKey(bytes: Uint8Array): boolean {
  const y = bytes.reduceRight((a, b, i) => a * 256n + BigInt(i === 31 ? b & 127 : b), 0n)
  if (y >= P) return false
  const yy = (y * y) % P
  const xx = ((yy + P - 1n) * power((D * yy + 1n) % P, P - 2n)) % P
  return xx === 0n || power(xx, (P - 1n) / 2n) === 1n
}

const text = (t: string) => new TextEncoder().encode(t)
/** The address a program has for something of its own. */
export function ofProgram(program: string, ...parts: (Uint8Array | string)[]): Uint8Array {
  const [mine, end] = [fromLetters(program), text('ProgramDerivedAddress')]
  if (!mine) throw new Error(`Not a program: ${program}`)
  const start = parts.flatMap((p) => [...(typeof p === 'string' ? text(p) : p)])
  for (let last = 255; last >= 0; last--) {
    const bytes = sha256(Uint8Array.from([...start, last, ...mine, ...end]))
    if (!hasKey(bytes)) return bytes
  }
  throw new Error('No such address')
}
/** Where somebody's coins of one kind lie. */
export function accountFor(owner: string, coin: string): Uint8Array {
  const [who, what, coins] = [owner, coin, COINS].map((a) => fromLetters(a))
  if (!who || !what || !coins) throw new Error('Not an address on Solana')
  return ofProgram(ACCOUNTS, who, coins, what)
}

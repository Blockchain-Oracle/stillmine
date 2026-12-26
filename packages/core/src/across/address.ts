/**
 * Addresses on Ethereum and the networks like it. They carry a check too, but only in which of their letters are large.
 * One typed all in small letters says nothing about itself, so it's shown back with its check in it.
 */
import { keccak_256 } from '@noble/hashes/sha3.js'
import type { NetworkId } from '../config/index.ts'
import { CIRCLE, PLACES } from '../config/others.ts'

const WHOLE = /^0x[0-9a-fA-F]{40}$/

/** The way it's written with its check in it. */
export function written(address: string): `0x${string}` {
  const plain = address.slice(2).toLowerCase()
  const sum = keccak_256(new TextEncoder().encode(plain))
  const large = (i: number) => (((sum[i >> 1] ?? 0) >> (i % 2 ? 0 : 4)) & 15) > 7
  return `0x${Array.from(plain, (c, i) => (large(i) ? c.toUpperCase() : c)).join('')}`
}

/** `part`: it could still become one. `wrong`: it's as long as one, or longer, and it isn't one. */
export function readOther(text: string): { to: `0x${string}` } | { part: true; wrong: boolean } | undefined {
  const plain = text.replace(/\s/g, '').replace(/^0X/, '0x')
  if (!/^0x/.test(plain)) return undefined
  if (!WHOLE.test(plain)) return { part: true, wrong: plain.length >= 42 || !/^0x[0-9a-fA-F]*$/.test(plain) }
  const letters = plain.slice(2)
  const checked = letters !== letters.toLowerCase() && letters !== letters.toUpperCase()
  const to = written(plain)
  return checked && to !== plain ? { part: true, wrong: true } : { to }
}
export const isOther = (text: string): text is `0x${string}` => {
  const is = readOther(text)
  return !!is && 'to' in is
}

/** Letters somebody checks when they compare two of them. Two that share these by chance: one in four billion. */
const ENDS = 4
/** The one they know that this one only looks like. Thieves make addresses that share both ends with a real one. */
export function likeOther(address: string, known: Iterable<string>): `0x${string}` | undefined {
  const ends = (a: string) => a.toLowerCase().slice(2, 2 + ENDS) + a.toLowerCase().slice(-ENDS)
  const all = [...known]
  if (all.some((k) => k.toLowerCase() === address.toLowerCase())) return undefined
  const one = all.find((k) => ends(k) === ends(address))
  return one ? written(one) : undefined
}

/** Nobody has these: money sent there is gone. The first are Ethereum's own, the others are the coin and the bridge. */
export function isNobody(network: NetworkId, address: string): boolean {
  const it = address.toLowerCase()
  const contracts = [CIRCLE[network].takes, ...PLACES[network].map((o) => o.usdc)]
  return /^0x0{32}/.test(it) || contracts.some((c) => c.toLowerCase() === it)
}

/** The 32 bytes Circle's bridge writes any address in, in hex. */
export const wide = (address: string) => address.slice(2).toLowerCase().padStart(64, '0')
export const narrow = (bytes: string): `0x${string}` => written(`0x${bytes.slice(-40)}`)

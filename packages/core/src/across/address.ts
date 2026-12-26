/**
 * Addresses that aren't Stellar's. On Ethereum and the networks like it they carry a check, but only in which of their
 * letters are large. One typed all in small letters says nothing about itself, so it's shown back with its check in it.
 * On Solana they carry none at all.
 */
import { keccak_256 } from '@noble/hashes/sha3.js'
import type { NetworkId, OtherId } from '../config/index.ts'
import { CIRCLE, PLACES, placeAt, SOLANA } from '../config/others.ts'
import { fromHex, fromLetters, inHex, inLetters, isSolana } from './letters.ts'
import { ACCOUNTS, accountFor, COINS, COINS_TOO, MONEY, PLAIN, WORDS } from './solana.ts'

const WHOLE = /^0x[0-9a-fA-F]{40}$/

/** The way it's written with its check in it. */
function checked(address: string): `0x${string}` {
  const plain = address.slice(2).toLowerCase()
  const sum = keccak_256(new TextEncoder().encode(plain))
  const large = (i: number) => (((sum[i >> 1] ?? 0) >> (i % 2 ? 0 : 4)) & 15) > 7
  return `0x${Array.from(plain, (c, i) => (large(i) ? c.toUpperCase() : c)).join('')}`
}

const isKin = (address: string) => /^0x/i.test(address)
/** The way its own network writes it. */
export function written(address: `0x${string}`): `0x${string}`
export function written(address: string): string
export function written(address: string) {
  return isKin(address) ? checked(address) : address
}
/** On Ethereum's family, large letters and small ones are the same address. On Solana they're two people. */
const plainly = (address: string) => (isKin(address) ? address.toLowerCase() : address)
export const isSame = (a: string, b: string) => plainly(a) === plainly(b)

/** Real ones there are 43 or 44 letters long, but for a few. */
const LONG = 44
const LETTERS = /^[1-9A-HJ-NP-Za-km-z]*$/
/** `on`: the only network it can be for. `part`: it could still become one. `wrong`: it's long enough, and isn't one. */
export function readOther(
  text: string,
): { to: `0x${string}` } | { to: string; on: 'solana' } | { part: true; wrong: boolean } | undefined {
  const plain = text.replace(/\s/g, '').replace(/^0X/, '0x')
  if (isSolana(plain)) return { to: plain, on: 'solana' }
  if (!isKin(plain)) {
    // The start of one. Stellar's are longer, and use letters that these never do.
    const could = plain.length >= LONG / 2 && plain.length < 56 && /\d/.test(plain) && LETTERS.test(plain)
    return could ? { part: true, wrong: plain.length >= LONG } : undefined
  }
  if (!WHOLE.test(plain)) return { part: true, wrong: plain.length >= 42 || !/^0x[0-9a-fA-F]*$/.test(plain) }
  const letters = plain.slice(2)
  const checks = letters !== letters.toLowerCase() && letters !== letters.toUpperCase()
  const to = checked(plain)
  return checks && to !== plain ? { part: true, wrong: true } : { to }
}
export const isOther = (text: string): text is `0x${string}` => {
  const is = readOther(text)
  return !!is && 'to' in is && !('on' in is)
}
/** Whether it's an address on that one. */
export const isOn = (there: OtherId, text: string) => (there === 'solana' ? isSolana(text) : isOther(text))

/** Letters somebody checks when they compare two of them. Two that share these by chance: one in four billion. */
const ENDS = 4
/** The one they know that this one only looks like. Thieves make addresses that share both ends with a real one. */
export function likeOther(address: string, known: Iterable<string>): string | undefined {
  const ends = (a: string) => plainly(a).slice(0, isKin(a) ? 2 + ENDS : ENDS) + plainly(a).slice(-ENDS)
  const all = [...known]
  if (all.some((k) => isSame(k, address))) return undefined
  const one = all.find((k) => ends(k) === ends(address))
  return one ? written(one) : undefined
}

/** Nobody has these: money sent there is gone. The first are Ethereum's own, the others are the coin and the bridge. */
export function isNobody(network: NetworkId, address: string): boolean {
  if (!isKin(address))
    return [SOLANA[network].usdc, COINS, COINS_TOO, ACCOUNTS, PLAIN, WORDS, MONEY].includes(address)
  const it = address.toLowerCase()
  const contracts = [CIRCLE[network].takes, ...PLACES[network].map((o) => o.usdc)]
  return /^0x0{32}/.test(it) || contracts.some((c) => c.toLowerCase() === it)
}

/** The 32 bytes Circle's bridge writes any address in, in hex. */
export const wide = (address: string) => address.slice(2).toLowerCase().padStart(64, '0')
export const narrow = (bytes: string): `0x${string}` => checked(`0x${bytes.slice(-40)}`)
/** The same 32 bytes, for where dollars land: on Solana that's an account of theirs, and not their address. */
export const landsAt = (network: NetworkId, there: OtherId, to: string) =>
  there === 'solana' ? inHex(accountFor(to, SOLANA[network].usdc)) : wide(to)
/** And for Circle's own there: what takes the dollars in, and the dollar itself. */
export const takesAt = (network: NetworkId, from: OtherId) =>
  from === 'solana' ? inHex(fromLetters(MONEY) as Uint8Array) : wide(CIRCLE[network].takes)
export const coinAt = (network: NetworkId, from: OtherId) =>
  from === 'solana'
    ? inHex(fromLetters(SOLANA[network].usdc) as Uint8Array)
    : wide(placeAt(network, from).usdc)
/** An address somewhere, out of those 32 bytes. */
export const outOf = (at: OtherId, bytes: string): string =>
  at === 'solana' ? inLetters(fromHex(bytes)) : narrow(bytes)

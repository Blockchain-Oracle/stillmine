/** What can be said about a swap without asking anyone. */
import { EXCHANGE, type NetworkId, OUR_POOLS, SWAP, USDC } from '../config/index.ts'

/** Both stand in our own market, where a coin costs what it costs on Mainnet. */
export const inOurs = (network: NetworkId, ...coins: readonly string[]): boolean =>
  coins.every((id) => id === USDC[network] || !!OUR_POOLS[network]?.[id])
/** Whether what the two are worth says anything about a swap. On Testnet anybody else's pool stands at any price. */
export const isFair = (network: NetworkId, give: string, get: string): boolean =>
  network === 'mainnet' || inOurs(network, give, get)

/** The coins on a way through the exchange from one to the other, by their contracts. Nothing if it isn't one we take. */
export function waysThrough(
  network: NetworkId,
  way: unknown,
  from: string,
  to: string,
): string[] | undefined {
  if (!Array.isArray(way) || way.length > Math.max(...EXCHANGE[network].pools)) return undefined
  const all = way.map((pool) => (Array.isArray(pool) ? String(pool[2]) : ''))
  return all.at(-1) === to && from !== to ? all : undefined
}

const WHOLE = 10_000n
/** The least they agree to, rounded up so it's never below what the screen says. At least the smallest unit there is. */
export const atLeast = (gets: bigint, moves: number): bigint => {
  const least = (gets * (WHOLE - BigInt(moves)) + WHOLE - 1n) / WHOLE
  return least > 0n ? least : 1n
}

/** The most they agree to pay, rounded down so it's never above what the screen says. */
export const atMost = (costs: bigint, moves: number): bigint => (costs * (WHOLE + BigInt(moves))) / WHOLE

/** Fewer smallest units than this say too little about a price. */
const ENOUGH = 1_000n
/** A hundredth of it hardly moves the price, so it shows what the price was before. Nothing if it's too little to tell. */
export const sample = (units: bigint): bigint | undefined => {
  const part = units / 100n
  return part >= ENOUGH ? part : undefined
}

/**
 * The part of their money that the price takes, from 0 to 1. Three things tell: a hundredth of the same swap, what both
 * coins are worth on the market, and what the same amount brings on Stellar's own. The worst counts.
 */
export function loses(p: {
  gives: bigint
  gets: bigint
  small?: { gives: bigint; gets: bigint }
  /** In dollars, for one of each. */
  worth?: { give: number; get: number }
  /** What the same amount brings on Stellar's own market. */
  there?: bigint
}): number {
  const [gives, gets] = [Number(p.gives), Number(p.gets)]
  if (!gives) return 0
  const { small: s, worth: w } = p
  const alone = s && s.gets >= ENOUGH ? 1 - gets / gives / (Number(s.gets) / Number(s.gives)) : 0
  const market = w && w.give > 0 && w.get > 0 ? 1 - (gets * w.get) / (gives * w.give) : 0
  const stellar = p.there ? 1 - gets / Number(p.there) : 0
  return Math.max(0, alone, market, stellar)
}

export const tells = (lost: number): 'says' | 'asks' | undefined =>
  lost >= SWAP.asks ? 'asks' : lost >= SWAP.warns ? 'says' : undefined

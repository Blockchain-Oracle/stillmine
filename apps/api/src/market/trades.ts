/**
 * What people paid on Stellar's Mainnet. Every trade of everybody is read once, and all candles, volumes and large
 * swaps are made from that one reading. No questions here, only sums.
 */

import { Asset } from '@stellar/stellar-sdk'
import { NETWORKS, USDC } from '@stillmine/core/config'
import type { Candle, Swap } from './store.ts'
import { onStellar, THINGS } from './things.ts'

const DOLLAR = USDC.mainnet
/** What's priced from its own trades here. Bitcoin, Ether and Lumens have a book of their own that's far deeper. */
export const HERE = THINGS.filter((t) => t.on && !t.book && t.id !== DOLLAR)
/** Priced elsewhere. What changes hands of them on Stellar is counted beside it. */
export const ALSO = THINGS.filter((t) => t.on && (t.book || t.id === DOLLAR))
/** Under which name each one's trades are kept. */
const PRICED = new Map([
  ...HERE.map((t) => [t.on as string, t.on as string] as const),
  ...ALSO.filter((t) => t.book && t.on !== 'native').map(
    (t) => [t.on as string, onStellar(t.on as string)] as const,
  ),
])
/** Every coin of the list that lives on Stellar. */
const LISTED = new Set(THINGS.flatMap((t) => t.on ?? []))

const contractOf = (id: string) => {
  const [code, issuer] = id.split(':')
  return (id === 'native' ? Asset.native() : new Asset(code as string, issuer)).contractId(
    NETWORKS.mainnet.passphrase,
  )
}
/** The address a coin has as a contract, and back. */
export const BY_CONTRACT = new Map([...LISTED].map((id) => [contractOf(id), id]))

/** One exchange of two coins. What went out of somebody's hands, and what came in. */
export interface Hop {
  op: bigint
  at: number
  who: string
  sold: string
  bought: string
  gave: bigint
  got: bigint
  hash?: string
}

export interface Trade {
  paging_token: string
  ledger_close_time: string
  base_account?: string
  counter_account?: string
  base_amount: string
  counter_amount: string
  base_asset_type: string
  base_asset_code?: string
  base_asset_issuer?: string
  counter_asset_type: string
  counter_asset_code?: string
  counter_asset_issuer?: string
  base_is_seller: boolean
}
const units = (text: string) => {
  const [whole = '0', part = ''] = text.split('.')
  return BigInt(whole + part.padEnd(7, '0').slice(0, 7))
}
const idOf = (t: Trade, s: 'base' | 'counter') =>
  t[`${s}_asset_type`] === 'native' ? 'native' : `${t[`${s}_asset_code`]}:${t[`${s}_asset_issuer`]}`

/** The side whose offer lay there is called the seller. The other one came and took it, so it's their swap. */
export function hopOf(t: Trade): Hop | undefined {
  const [mine, theirs] = t.base_is_seller ? (['counter', 'base'] as const) : (['base', 'counter'] as const)
  const who = t[`${mine}_account`]
  const [gave, got] = [units(t[`${mine}_amount`]), units(t[`${theirs}_amount`])]
  if (!who || gave <= 0n || got <= 0n) return undefined
  return {
    ...{
      op: BigInt(t.paging_token.split('-')[0] as string),
      at: Date.parse(t.ledger_close_time) / 1_000,
      who,
    },
    ...{ sold: idOf(t, mine), bought: idOf(t, theirs), gave, got },
  }
}

/** One thing somebody did can go through several coins. What's left when it's added up is what they swapped. */
export function swapsOf(
  hops: readonly Hop[],
  usd: (coin: string) => number | undefined,
  least: number,
): Swap[] {
  const each = new Map<bigint, Hop[]>()
  for (const h of hops) each.set(h.op, [...(each.get(h.op) ?? []), h])
  const all: Swap[] = []
  for (const [op, list] of each) {
    const [first] = list
    if (!first) continue
    const left = new Map<string, bigint>()
    const add = (coin: string, n: bigint) => left.set(coin, (left.get(coin) ?? 0n) + n)
    for (const h of list) {
      add(h.sold, -h.gave)
      add(h.bought, h.got)
    }
    const worth = [...left].map(([coin, n]) => ({ coin, n, usd: (Number(n) / 1e7) * (usd(coin) ?? 0) }))
    const [out] = worth.filter((w) => w.n < 0n).sort((a, b) => a.usd - b.usd)
    const [come] = worth.filter((w) => w.n > 0n).sort((a, b) => b.usd - a.usd)
    if (!out || !come || !LISTED.has(out.coin) || !LISTED.has(come.coin)) continue
    // The lower of the two: one side alone can be given any price somebody likes.
    const cents = Math.floor(Math.min(-out.usd, come.usd) * 100)
    if (cents < least) continue
    all.push({
      ...{ op, at: first.at, who: first.who, sold: out.coin, bought: come.coin },
      ...{ gave: -out.n, got: come.n, cents, hash: first.hash },
    })
  }
  return all
}

/** Smaller than this, the rounding of seven decimals is already a price of its own. */
const TINY = { usd: 0.1, units: 1_000n }
const NEAR = 1.15
/**
 * What was paid for each coin of the list. A trade at a silly price is left out: it has to be close to what most of the
 * last few paid. When a price really moves, the next few say the same, and then it counts.
 */
export function prices() {
  const lately = new Map<string, number[]>()
  return (hops: readonly Hop[], xlm: number) => {
    const money = (coin: string) => (coin === DOLLAR ? 1 : coin === 'native' ? xlm : undefined)
    const found: { asset: string; at: number; usd: number; volume: number }[] = []
    for (const h of hops)
      for (const [coin, n, other, m] of [
        [h.sold, h.gave, h.bought, h.got],
        [h.bought, h.got, h.sold, h.gave],
      ] as const) {
        const one = money(other)
        const asset = PRICED.get(coin)
        if (!one || !asset) continue
        const volume = (Number(m) / 1e7) * one
        if (volume < TINY.usd || n < TINY.units || m < TINY.units) continue
        const usd = volume / (Number(n) / 1e7)
        const near = lately.get(coin) ?? []
        const middle = [...near].sort((a, b) => a - b)[near.length >> 1]
        lately.set(coin, [...near.slice(-8), usd])
        if (middle && (usd > middle * NEAR || usd < middle / NEAR)) continue
        found.push({ asset, at: h.at, usd, volume })
      }
    // These two are what everything else is priced in, so here it's only counted how much of them changed hands.
    for (const h of hops) {
      if (!LISTED.has(h.sold) || !LISTED.has(h.bought)) continue
      for (const [coin, n] of [
        [h.sold, h.gave],
        [h.bought, h.got],
      ] as const) {
        const usd = money(coin)
        const volume = (Number(n) / 1e7) * (usd ?? 0)
        if (usd && volume >= TINY.usd) found.push({ asset: onStellar(coin), at: h.at, usd, volume })
      }
    }
    return found
  }
}

/** One step of Stellar's own counting. */
export interface Counted {
  timestamp: string
  trade_count: string
  base_volume: string
  counter_volume: string
  open: string
  high: string
  low: string
  close: string
}
/**
 * One coin's trades for dollars and for XLM, as one. Where most of the money changed hands, that market says the price.
 * The highest and the lowest are kept near what most paid: a single trade of a few cents can be at any price.
 */
export function joined(
  dollars: Counted[],
  xlms: Counted[],
  xlm: (at: number) => number | undefined,
): Candle[] {
  const each = new Map<number, Candle>()
  const take = (list: Counted[], worth: (at: number) => number | undefined) => {
    for (const c of list) {
      const at = Number(c.timestamp) / 1_000
      const one = worth(at)
      const [coins, volume] = [Number(c.base_volume), Number(c.counter_volume) * (one ?? 0)]
      if (!one || !(coins > 0) || volume < TINY.usd) continue
      const middle = volume / coins
      const near = (p: string) => Math.min(middle * NEAR, Math.max(middle / NEAR, Number(p) * one))
      const [open, close] = [near(c.open), near(c.close)]
      const mine: Candle = {
        ...{ at, open, close, volume, trades: Number(c.trade_count) },
        ...{ high: Math.max(open, close, near(c.high)), low: Math.min(open, close, near(c.low)) },
      }
      const other = each.get(at)
      const more = other && other.volume > volume ? other : mine
      each.set(at, {
        ...more,
        volume: volume + (other?.volume ?? 0),
        trades: mine.trades + (other?.trades ?? 0),
      })
    }
  }
  take(dollars, () => 1)
  take(xlms, xlm)
  const all = [...each.values()].sort((a, b) => a.at - b.at)
  // A whole step at a price nobody else paid before or after it is one trade of somebody with themselves.
  return all.filter((c, i) => {
    const near = all.slice(Math.max(0, i - 2), i + 3).map((x) => x.close)
    const middle = near.sort((a, b) => a - b)[near.length >> 1] ?? c.close
    return near.length < 3 || (c.close <= middle * 2 && c.close >= middle / 2)
  })
}

/**
 * The one list. Our server makes it once a minute from real trades on Mainnet, and it's the same for everybody: Home,
 * Explore, the watchlist and search all read this. Nobody's question says who they are or what they look at.
 */

import { MARKET, type NetworkId } from '../config/index.ts'

/** What a thing is, so Explore knows where it stands. The first two are coins, the others are real assets. */
export const KINDS = ['coin', 'meme', 'bill', 'cash', 'metal', 'stock', 'fund', 'index', 'pre'] as const
export type Kind = (typeof KINDS)[number]
export const isCoinKind = (k: Kind) => k === 'coin' || k === 'meme'

/** How long ago each change is counted from: an hour, a day, a week, a month, a year. */
export const AGO = ['1H', '1D', '1W', '1M', '1Y'] as const
export type Ago = (typeof AGO)[number]

export interface Thing {
  /** 'native', 'CODE:ISSUER' for a coin of Stellar's, or a short name of ours for what's priced elsewhere: 'BTC', 'TSLA'. */
  id: string
  name: string
  code: string
  kind: Kind
  /** Its logo's own colour. */
  tint: string
  /** The coin on Stellar's Mainnet that is this. Missing: it can only be looked at. */
  on?: string
  /** Who made that coin: their site. */
  by?: string
  /** Its maker says a real one lies behind each. */
  one?: true
  /** When the first one was given out on Stellar, in seconds. */
  since?: number
  usd: number
  /** What it cost at each of `AGO`. Nothing where nobody knows. */
  ago: (number | null)[]
  /** The last day, an hour apart, oldest first. */
  line: number[]
  /** Dollars that changed hands in a day. */
  volume: number
  /** Addresses that hold it on Stellar. */
  holders?: number
  /** What lending or holding it brings in a year, as a part of one, and the coin that's counted in. */
  rate?: { own: number; more?: number; in: string; how: 'lent' | 'held' }
  /** Hardly anybody trades it, so a change means nothing. */
  thin?: true
  /** On Stellar for less than a month. */
  fresh?: true
}

/** Somebody's large swap, from Stellar's public record. */
export interface Big {
  at: number
  who: string
  sold: string
  bought: string
  gave: number
  got: number
  usd: number
  hash: string
}

export interface MarketList {
  /** When it was made, in milliseconds. */
  at: number
  things: Thing[]
  big: Big[]
}

/** What the widget on a phone's home screen draws. The lines are paths: 164 by 66 for `line`, 76 by 30 for `row`. */
export interface Glance {
  at: number
  coins: {
    id: string
    name: string
    code: string
    tint: string
    price: string
    /** Since a day ago. Missing: nobody knows. */
    change?: string
    up?: boolean
    row?: string
    line?: string
    under?: { d: string; pale: number }[]
  }[]
}

/** How far a price came since then, as a part of one. */
export function moved(t: Thing, since: Ago): number | undefined {
  const from = t.ago[AGO.indexOf(since)]
  return from && t.usd > 0 ? t.usd / from - 1 : undefined
}

/** Money that's meant to stand still: a country's own, a bill, and whatever kept to a dollar the whole time. */
export const isSteady = (t: Thing) =>
  t.kind === 'cash' ||
  t.kind === 'bill' ||
  [t.usd, ...t.ago].every((v) => v === null || Math.abs(v - 1) < DOLLAR_KEPT)
/** So far from a dollar and it still counts as one. */
const DOLLAR_KEPT = 0.02

/** The thing a coin of theirs is, so Bitcoin on Stellar and Bitcoin in the list are one row. */
export const thingOf = (things: readonly Thing[], coin: string) =>
  things.find((t) => t.id === coin || t.on === coin)

/** Where a link to a coin leads, on our website and in the app. */
export const COIN_LINK = '/c/'
/** What a link calls it: its short code where only it has that one, and else its whole name. */
export const inLink = (things: readonly Thing[], { id, code }: Pick<Thing, 'id' | 'code'>) =>
  things.find((t) => t.code === code)?.id === id ? code : id
/** What a link means by that. People type it too, so small letters are as good. */
export const linked = (things: readonly Thing[], said: string) =>
  thingOf(things, said) ?? things.find((t) => t.code.toLowerCase() === said.toLowerCase())

/**
 * What Buy brings on that network: the coin's own address there. 'elsewhere': only Mainnet has it, so on Testnet it can be
 * watched. Nothing: it isn't on Stellar at all. Every screen asks this one, so no two of them say different things.
 */
export function buyOf(t: Thing, network: NetworkId): string | undefined {
  if (!t.on || t.on === 'native' || network === 'mainnet') return t.on
  return Object.entries(MARKET.same).find(([, real]) => real === t.on)?.[0] ?? 'elsewhere'
}

export type Order = 'price' | 'change' | 'volume' | 'held'
/** Most first. What hardly anybody trades never leads a list of changes. */
export function inOrder(things: readonly Thing[], by: Order, since: Ago = '1D'): Thing[] {
  const change = (t: Thing) => (t.thin ? 0 : Math.abs(moved(t, since) ?? 0))
  const of = {
    price: (t: Thing) => t.usd,
    change,
    volume: (t: Thing) => t.volume,
    held: (t: Thing) => t.holders ?? 0,
  }
  return [...things].sort((a, b) => of[by](b) - of[by](a))
}

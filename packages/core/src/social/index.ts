/** What's said about people who trade, by our server and on the page. Money is in whole cents, times in seconds. */
import { type NetworkId, USDC } from '../config/index.ts'
import type { Trade } from '../market/results.ts'

export * from './names.ts'

/** From so many dollars a swap is shown at all. */
export const LIVE_FROM = [10, 100, 1_000] as const
/** People there have to be before anybody has a place. */
export const OPENS_WITH = 10
export const BOARD_DAYS = [7, 30] as const
export type BoardDays = (typeof BOARD_DAYS)[number]
export const PERSON_LINK = '/p/'

/** One swap of somebody on Stellar's Mainnet, as the public record has it. */
export interface Lately {
  /** Stellar's own number for it. */
  id: string
  at: number
  who: string
  /** By its name on the one list. */
  coin: string
  bought: boolean
  units: number
  usd: number
  hash?: string
}
export interface LiveNow {
  /** When this was so, in seconds, by our clock. */
  at: number
  /** The newest first. */
  list: Lately[]
}
export interface Stranger {
  /** Since when they're on Stellar, in seconds. */
  since?: number
  list: Lately[]
}

/** Somebody's place on the board. */
export interface Place {
  address: string
  name?: string
  fans: number
  won: number
  well: number
  many: number
  /** What each of their finished trades brought, the oldest first. */
  line: number[]
  /** Why somebody could follow them is worked out on the device, from these. */
  holds: number
  coins: string[]
  kinds: Trade['kind'][]
}
export interface Board {
  /** Changes when the places do, so page two still fits page one. */
  version: number
  days: BoardDays
  /** People whose page can be seen, with a place or without. */
  people: number
  places: Place[]
}

export interface Person {
  address: string
  name?: string
  fans: number
  /** Since when their page can be seen, in seconds. */
  since: number
  /** Finished in the last thirty days, the oldest first. */
  done: Trade[]
  open: Trade[]
  /** Coins they sold that they were sent. */
  sent: number
  /** How often each trade was copied, by its number. */
  copied: Record<string, number>
}
/** What only they are told about their own page. */
export interface Own extends Omit<Person, 'since'> {
  /** Missing while nobody can see it. */
  since?: number
}
/** What the people with a page did in the last week, the newest first. One answer for everybody. */
export interface Did {
  address: string
  name?: string
  trade: Trade
}

/** `gone`: their page is off, or was never on. */
export type AtPerson = Person | 'gone'

/** The dollars a swap is counted in, and what's as good as those. */
export const isMoney = (coin: string) => coin === USDC.mainnet
export const networkOfLive: NetworkId = 'mainnet'

/** Which of the two coins a swap is about, and whether that one was bought. Dollars never are, and Lumens only then. */
export function aboutOf(sold: string, bought: string): { coin: string; bought: boolean } {
  const rank = (c: string) => (isMoney(c) ? 0 : c === 'native' ? 1 : 2)
  return rank(bought) >= rank(sold) ? { coin: bought, bought: true } : { coin: sold, bought: false }
}

/**
 * The places money can lie and grow, beside each other. What never changes stands here: whose it is, what goes in, and
 * who can change its rules, read from Stellar on the day below. What each brings is asked of our server, which writes it
 * down every day, because none of them keeps its own past.
 */
import type { NetworkId } from '../config/index.ts'

export type WayId =
  | 'blend'
  | 'blend-xlm'
  | 'blend-eur'
  | 'gami'
  | 'gami-xlm'
  | 'bills'
  | 'brazil'
  | 'mexico'
  | 'pot'
export type By = 'blend' | 'gami' | 'etherfuse' | 'zenex' | 'noether'

const USDC = 'USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'
const EURC = 'EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2'
const ETHERFUSE = 'GCRYUGD5NVARGXT56XEZI5CIFCQETYHAPQQTHO2O3IQZTHDH4LATMYWC'
const POOL = 'CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO'

export interface Way {
  by: By
  /** What goes in, as Mainnet names it. */
  coin: string
  /** Bought and held instead: it's worth more every day by itself. */
  holds?: string
  /** So many of so many keys can change its rules. One of one is somebody alone. */
  keys: readonly [needs: number, of: number]
  /** Where it is on Stellar's public record. */
  at: string
}
/** When `keys` was read. */
export const KEYS_READ = Date.UTC(2026, 11, 29)
const blend = { by: 'blend', keys: [4, 7], at: POOL } as const
const gami = { by: 'gami', keys: [1, 1] } as const
const bond = (code: string) =>
  ({
    by: 'etherfuse',
    coin: USDC,
    holds: `${code}:${ETHERFUSE}`,
    keys: [3, 5],
    at: `${code}:${ETHERFUSE}`,
  }) as const
export const WAYS: Record<WayId, Way> = {
  blend: { ...blend, coin: USDC },
  'blend-xlm': { ...blend, coin: 'native' },
  'blend-eur': { ...blend, coin: EURC },
  gami: { ...gami, coin: USDC, at: 'CCL3WITWFFXIHV2I52ECV5DPIEOFSTU3PBPR53ILPLF2IP5KHECXRUTY' },
  'gami-xlm': { ...gami, coin: 'native', at: 'CC6TRAPQD3NK7THUKWPV5SL2JHKQGNXZVB6S6MVYFSLRWAKEFUWZKZ7J' },
  bills: bond('USTRY'),
  brazil: bond('TESOURO'),
  mexico: bond('CETES'),
  pot: {
    by: 'zenex',
    coin: USDC,
    keys: [1, 1],
    at: 'CBUVUGE7HY7AEBCYWG2GV5XCGP7D3THKR7VWCOPQEXYV2N45WWYCHTLD',
  },
}
/** Noether’s own pot is the one on Testnet, and it works there. */
export const POT_THERE: Way = {
  ...{ by: 'noether', coin: USDC, keys: [1, 1] },
  at: 'CBSWA5P75NGV2LP5KOY7A7LOAX2CENI5OYBSJ5IVLHENKQJF2I3ZBSYE',
}
export const wayOn = (id: WayId, network: NetworkId): Way =>
  id === 'pot' && network === 'testnet' ? POT_THERE : WAYS[id]

/** Beside each other, for dollars and for Lumens. The others stand under them, one below the other. */
export const BESIDE = {
  dollars: ['bills', 'blend', 'gami'],
  lumens: ['blend-xlm', 'gami-xlm'],
} as const satisfies Record<string, readonly WayId[]>
export const OTHERS = ['brazil', 'mexico', 'blend-eur'] as const satisfies readonly WayId[]

/** Where the money of a way lies, the part that can come out now first. */
export type Lies = 'free' | 'waits' | 'lent' | 'templar' | 'spectra' | 'other'
/** What one brings and has brought, as our server wrote it down. Parts of one, and days since 1970. */
export interface WayNow {
  /** When it was read, in milliseconds. */
  at: number
  /** In a year, by itself. Nothing, while our own record of it is too young to say. */
  own?: number
  /** Paid on top by somebody, until that second. */
  more?: number
  until?: number
  /** Day by day, the oldest first: what it brought, or what one share or one bill was worth. */
  days: [day: number, stood: number][]
  /** What `days` counts. `weeks`: what each week made of one dollar, by the day it began. */
  counts: 'rate' | 'worth' | 'weeks'
  /** The day it opened. */
  since?: number
  /** In dollars. */
  where?: [Lies, number][]
  /** Everything in it, in dollars. */
  all?: number
  /** People and trades on the other side of a pot. */
  traders?: number
  trades?: number
  /** So many dollars bought and sold again lose so many, the way our own swap goes. */
  costs?: [usd: number, loses: number][]
}
export interface WaysNow {
  at: number
  ways: Partial<Record<WayId, WayNow>>
  /** What works on Testnet has rates of its own there. */
  testnet: Partial<Record<WayId, WayNow>>
}
/** All of it in a year: its own, and what's paid on top while that lasts. */
export const bringsOf = (w: WayNow, now = Date.now()) =>
  (w.own ?? 0) + (w.more && (!w.until || w.until * 1_000 > now) ? w.more : 0)

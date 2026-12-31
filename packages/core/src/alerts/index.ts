/**
 * One price somebody wants to hear about. It's kept on their device, and our server gets the coin, the price and where to
 * send the message: no name and no address. It goes off once.
 */
import { type Currency, moneyIn, type Prefs, placesOf, priceIn, type Rates } from '../prefs/index.ts'
import type { Language } from '../say.ts'
import type { PhoneKind } from '../server/phone.ts'

export interface Alert {
  /** Chance. Whoever doesn't know it can't change it. */
  id: string
  /** A thing of the one list. */
  coin: string
  /** What it's called in their language, for the message. */
  name: string
  up: boolean
  /** Dollars. That's what our server holds the price against. */
  usd: number
  /** What they typed, in the money they had then. The message says that back to them. */
  said: number
  in: Currency
}
/** `told`: a message has reached their device, so nothing has to say it again. */
export interface Went {
  at: number
  usd: number
  told?: true
}
/** All they're waiting for, each time. Our server forgets the ones that aren't in it. */
export interface Waits {
  /** What this device calls itself, only for this. */
  device: string
  language: Language
  all: Alert[]
  /** Where a message goes. Missing: it's only said inside the app. */
  to?: { kind: PhoneKind; token: string }
}

/** Enough to follow what they own, and still a list somebody can read. */
export const MOST = 20
/** Closer to today's price than this it would go off at once, as a part of it. */
const HERE = 5e-4
/** Twenty times today's price is a slip of the finger, and nothing costs less than nothing. */
const [LEAST, FARTHEST] = [0.02, 20]

/** Sixteen bytes of chance: the name of an alert, and of a device. */
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

/** Which way the price has to go from now, and how far, as a part of it. Nothing: it's there already. */
export function aimAt(now: number, to: number): { up: boolean; far: number } | undefined {
  const far = to / now - 1
  return Number.isFinite(far) && Math.abs(far) >= HERE ? { up: far > 0, far } : undefined
}
/** Somebody drags it past the end of the graph, or types a nought too many. */
export const inReach = (now: number, to: number) => Math.min(now * FARTHEST, Math.max(now * LEAST, to))
export const isReach = (now: number, to: number) => to >= now * LEAST && to <= now * FARTHEST

/** Whether it goes off at this price. */
export const isThere = ({ up, usd }: Pick<Alert, 'up' | 'usd'>, price: number) =>
  up ? price >= usd : price <= usd

/** A price nobody typed: with as many digits as say something about one like it. */
export const tidy = (n: number) => Number(n.toFixed(placesOf(n)))
/** How many digits their price is written with. All they typed, and cents are never half. */
export const digitsOf = (said: number) => {
  const typed =
    said
      .toFixed(12)
      .replace(/\.?0+$/, '')
      .split('.')[1]?.length ?? 0
  return typed === 1 ? 2 : typed
}
/** How the price they asked for is written, in the money they asked in. */
export const saidOf = ({ said, in: money }: Pick<Alert, 'said' | 'in'>, locale: string) =>
  priceIn(said, moneyIn(0, money, { day: '', by: '', of: { [money]: 1 } }).format, locale, digitsOf(said))
/** What it costs now, in the same money. In dollars when nobody knows the rate. */
export const nowIn = (
  { in: money }: Pick<Alert, 'in'>,
  usd: number,
  rates: Rates | undefined,
  locale: string,
) => {
  const { format, used } = moneyIn(usd, money, rates)
  return priceIn(usd * (used === 'USD' ? 1 : (rates?.of[used] ?? 1)), format, locale)
}

/** What messages can be about. */
export const ABOUT = ['money', 'price', 'round', 'trade', 'loan', 'site'] as const
export type About = (typeof ABOUT)[number]
/** Whether they want to hear about it while the app is closed. A price was asked for on its own, after the others. */
export const wants = (p: Pick<Prefs, 'told' | 'tells'>, what: About) =>
  p.tells?.[what] ?? (what !== 'price' && p.told === 'on')

/** The one that takes its place stays where it was in the list. A new one goes last. */
export const withAlert = (all: readonly Alert[] = [], one: Alert): Alert[] =>
  all.some((a) => a.id === one.id) ? all.map((a) => (a.id === one.id ? one : a)) : [...all, one]
export const without = (all: readonly Alert[] = [], ids: readonly string[]): Alert[] =>
  all.filter((a) => !ids.includes(a.id))

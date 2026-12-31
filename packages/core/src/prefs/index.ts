/** What somebody chose. Kept with their wallets on this device, and shared by every window that's open. */
import type { About, Alert } from '../alerts/index.ts'
import type { NetworkId } from '../config/index.ts'
import type { Servers } from '../reach.ts'
import { isLanguage, type Language } from '../say.ts'

export interface Prefs {
  /** What amounts are also shown in. The coin's own amount is always there too. */
  currency: Currency
  theme: 'device' | 'light' | 'dark'
  language: 'device' | Language
  /** The eye on Home: what they have isn't shown to whoever looks along. What a payment does always is. */
  hidden: boolean
  /** Unused this long, it locks itself. Milliseconds. */
  lock: number
  /** `network coin`. */
  hiddenCoins: string[]
  /**
   * What they keep an eye on, whether they own any or not, the oldest star first: things of the one list, which are the
   * same on both networks. A coin that isn't on it is `network coin`. Missing until a star was pressed.
   */
  stars?: string[]
  /** What they opened last from the market or a search, the newest first. Kept here and nowhere else, until they clear it. */
  seen?: string[]
  /** What they lay over a graph of candles. */
  studies?: string[]
  /** What was explained to them with something to try. It isn't shown by itself again. */
  taught?: string[]
  /** Whom they follow, as `network address`, the newest last. Only this device knows. */
  follows?: string[]
  /** People they don't want to see anymore, by address. */
  unseen?: string[]
  /** What this device may do small things with in public, for each wallet, as `network address`. Never anything with money. */
  passes?: Record<string, Pass>
  /** Trades of others they did too, the newest last. Our server isn't told whose device it was. */
  copies?: Copy[]
  /** `network collection id`: ones somebody sent that they want to see, and ones they don't. */
  keptItems: string[]
  hiddenItems: string[]
  /** Testnet or the real one, when there's no wallet on screen to say. */
  network?: NetworkId
  /** Hearing about money, a loan or a site while the app is closed. Missing until they've been asked. */
  told?: 'on' | 'off'
  /** What they chose for each. Missing: as they answered then. */
  tells?: Partial<Record<About, boolean>>
  /** Prices they want to hear about, the oldest first. */
  alerts?: Alert[]
  /** What this device calls itself to our server, only for its alerts. Chance, made with the first one. */
  bell?: string
  servers?: Partial<Record<NetworkId, Servers>>
}

export interface Pass {
  pass: string
  /** When it was signed for, in milliseconds. */
  at: number
}
export interface Copy {
  network: NetworkId
  /** Whose it was, and which. */
  person: string
  trade: string
  /** What they paid for theirs, in cents, and what it cost then. */
  put: number
  from: number
  at: number
}

const [MINUTE, HOUR] = [60_000, 3_600_000]
export const LOCKS = [MINUTE, 15 * MINUTE, HOUR, 12 * HOUR] as const

/** The ones every source of ours has, so one of them going missing can't lose a currency. Checked 2026-12-24. */
export const CURRENCIES = [
  ...(['USD', 'EUR', 'GBP', 'NGN', 'KES', 'GHS', 'ZAR', 'INR', 'BRL', 'MXN'] as const),
  ...(['ARS', 'PHP', 'IDR', 'TRY', 'JPY', 'CNY', 'CAD', 'AUD', 'CHF', 'AED'] as const),
] as const
export type Currency = (typeof CURRENCIES)[number]

export const PREFS: Prefs = {
  currency: 'USD',
  theme: 'light',
  language: 'device',
  hidden: false,
  lock: 12 * HOUR,
  hiddenCoins: [],
  keptItems: [],
  hiddenItems: [],
}
/** Missing ones, and ones from an older version, become what a new wallet has. */
export function withDefaults(p: Partial<Prefs> = {}): Prefs {
  const all = { ...PREFS, ...p }
  return {
    ...all,
    currency: CURRENCIES.includes(all.currency) ? all.currency : PREFS.currency,
    language: isLanguage(all.language) ? all.language : PREFS.language,
    lock: (LOCKS as readonly number[]).includes(all.lock) ? all.lock : PREFS.lock,
  }
}

/** Enough to follow, and still quick to read. */
export const STARS = 100
/** What a wallet that never pressed a star keeps an eye on. */
const WATCHED: readonly string[] = ['BTC', 'native', 'ETH']
export const starsOf = (p: Pick<Prefs, 'stars'>): readonly string[] => p.stars ?? WATCHED
/** On, or off when it was on. The newest goes last, and past the most there can be the oldest makes room. */
export const starred = (p: Pick<Prefs, 'stars'>, what: string): string[] => {
  const all = starsOf(p)
  return all.includes(what) ? all.filter((s) => s !== what) : [...all, what].slice(-STARS)
}

/** As many as anybody reads. */
export const FOLLOWS = 200
export const followed = (p: Pick<Prefs, 'follows'>, whom: string): string[] => {
  const all = p.follows ?? []
  return all.includes(whom) ? all.filter((x) => x !== whom) : [...all, whom].slice(-FOLLOWS)
}

/** A row of small buttons: what's older than this they'd type again. */
const SEEN = 8
export const sawLast = (p: Pick<Prefs, 'seen'>, what: string): string[] =>
  [what, ...(p.seen ?? []).filter((s) => s !== what)].slice(0, SEEN)

/** What one dollar buys, from daily reference rates. */
export interface Rates {
  /** The day they're from, as `2026-12-24`. */
  day: string
  /** Whose they are, to say where they're shown. */
  by: string
  of: Partial<Record<Currency, number>>
}

/** Several currencies share this sign. Only dollars may look like dollars. */
const SHARES = new Set(['ARS', 'MXN', 'CAD', 'AUD'])
/**
 * Dollars, in the money they chose. Whole cents, always down, so nothing shows more than there is. In dollars when the
 * rate is missing, never a guess.
 */
export function showMoney(usd: number, currency: Currency = 'USD', rates?: Rates, locale = 'en-US'): string {
  const { value, format } = moneyIn(usd, currency, rates)
  const short = value >= LONG && SHORT
  return new Intl.NumberFormat(locale, { ...format, ...short }).format(value)
}
/** From here on nobody reads every digit, and there's no room for them: “$11.54B”. */
const LONG = 1e9
const SHORT: Intl.NumberFormatOptions = {
  ...{ notation: 'compact', roundingMode: 'trunc' },
  ...{ minimumFractionDigits: 0, maximumFractionDigits: 2 },
}
/** A sum that only has to say how much it is, as what was traded in a day: “$2.5B”. */
export function showRough(usd: number, currency: Currency = 'USD', rates?: Rates, locale = 'en-US'): string {
  const { value, format } = moneyIn(usd, currency, rates)
  return new Intl.NumberFormat(locale, { ...format, notation: 'compact' }).format(value)
}
/** What one coin costs. Fewer digits for more money, and enough for a coin worth a crumb. */
export function showPrice(usd: number, currency: Currency = 'USD', rates?: Rates, locale = 'en-US'): string {
  const { format, used } = moneyIn(usd, currency, rates)
  return priceIn(usd * (used === 'USD' ? 1 : (rates?.of[used] ?? 1)), format, locale)
}
/** How many digits behind the point say something about a price like this one: none for a Bitcoin, four for a Lumen. */
export const placesOf = (n: number) =>
  // A dollar's coin is a dollar, and says so the way a dollar does.
  n <= 0 || Math.abs(n - 1) < 5e-4
    ? 2
    : n < 0.01
      ? Math.min(12, 2 - Math.floor(Math.log10(n)))
      : n >= 10_000
        ? 0
        : n >= 10
          ? 2
          : n >= 1
            ? 3
            : 4
/** One that's counted in their money already. */
export const priceIn = (
  n: number,
  format: Intl.NumberFormatOptions,
  locale = 'en-US',
  digits = placesOf(n),
): string =>
  new Intl.NumberFormat(locale, {
    ...format,
    ...{ minimumFractionDigits: digits, maximumFractionDigits: digits },
  }).format(n)
export function moneyIn(usd: number, currency: Currency = 'USD', rates?: Rates) {
  const rate = currency === 'USD' ? 1 : rates?.of[currency]
  const used = rate ? currency : 'USD'
  const format: Intl.NumberFormatOptions = {
    ...{ style: 'currency', currency: used },
    currencyDisplay: SHARES.has(used) ? 'code' : 'narrowSymbol',
  }
  const { maximumFractionDigits: places = 2 } = new Intl.NumberFormat('en-US', format).resolvedOptions()
  const step = 10 ** places
  // The crumb undoes what binary loses, and the last unit a pool keeps when it rounds: $9.9999999 is $10.
  return { value: Math.floor(usd * (rate ?? 1) * step + CRUMB) / step, format, used }
}

/** A little over two of a dollar's smallest units, in cents. */
const CRUMB = 2.5e-5

/** The network a new wallet goes on, and which names its settings use. */
export const inNetwork = (network: NetworkId, ...rest: string[]) => [network, ...rest].join(' ')

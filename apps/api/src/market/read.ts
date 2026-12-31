/** What the front answers about the market. It only reads what the collector made, so a question takes no time. */
import { gzipSync } from 'node:zlib'
import { type NetworkId, USDC } from '@stillmine/core/config'
import { linked, type MarketList, type Thing } from '@stillmine/core/market'
import {
  type Candles,
  type Facts,
  type Holder,
  LIVE,
  LONG,
  PERIODS,
  type Rules,
  STEP_OF,
  STEPS,
  type Step,
  type Traded,
  type Trades,
} from '@stillmine/core/market/facts'
import type { Point, Price, Span } from '@stillmine/core/read/price'
import { dollarsOf } from '@stillmine/core/rounds/read'
import { knownAddress } from '../public.ts'
import { polite } from './ask.ts'
import { bookCandles, dollarCandles } from './book.ts'
import FACES from './faces.json' with { type: 'json' }
import { lately } from './lately.ts'
import LOGOS from './logos.json' with { type: 'json' }
import MARKS from './marks.json' with { type: 'json' }
import { type Candle, type Ranked, type Reader, reader, rulesOf } from './store.ts'
import { type Known, onStellar, THINGS } from './things.ts'
import { ALSO } from './trades.ts'

let files: Reader | undefined
/** The collector makes the files the first time it runs, and we may be earlier. */
const open = () => {
  files ??= reader()
  return files
}
const LOOK = 5_000
/** Older than this, a price on it isn't today's. */
const STALE = 15 * 60_000
let kept: { looked: number; at: number; body: string; small: Buffer; things: Map<string, Thing> } | undefined
function look() {
  const now = Date.now()
  if (kept && now - kept.looked < LOOK) return kept
  const said = open()?.list('all')
  if (!said) return kept
  if (kept?.at === said.at) kept.looked = now
  else {
    const { things } = JSON.parse(said.body) as MarketList
    kept = {
      looked: now,
      ...said,
      small: gzipSync(said.body),
      things: new Map(things.flatMap((t) => [[t.id, t] as const, ...(t.on ? [[t.on, t] as const] : [])])),
    }
  }
  return kept
}

/** The one list, as it's sent. Squeezed once a minute, and not once for everybody who asks. */
export const theList = (squeezed: boolean): Uint8Array<ArrayBuffer> | string | undefined => {
  const k = look()
  return squeezed ? (k?.small as Uint8Array<ArrayBuffer> | undefined) : k?.body
}

/** What each place brings that money can lie at. Made by the collector too, and squeezed once. */
let ways: { looked: number; at: number; body: string; small: Buffer } | undefined
export const theWays = (squeezed: boolean): Uint8Array<ArrayBuffer> | string | undefined => {
  const now = Date.now()
  if (!ways || now - ways.looked >= LOOK) {
    const said = open()?.list('ways')
    if (said && said.at !== ways?.at) ways = { looked: now, ...said, small: gzipSync(said.body) }
    else if (ways) ways.looked = now
  }
  return squeezed ? (ways?.small as Uint8Array<ArrayBuffer> | undefined) : ways?.body
}

/** How old the list is, in seconds. Nothing when there's none yet. */
export const listAge = () => {
  const k = look()
  return k && Math.round((Date.now() - k.at) / 1_000)
}

/** When it was made. A new time means new prices. */
export const listedAt = () => look()?.at
/** How long ago our own market on Testnet was looked after, in seconds. Nothing when another server does it. */
export const oursAge = () => {
  const at = open()?.list('ours')?.at
  return at && Math.round((Date.now() - at) / 1_000)
}
/** And how long ago our part in the rounds was. */
export const roundsAge = () => {
  const at = open()?.list('rounds')?.at
  return at && Math.round((Date.now() - at) / 1_000)
}
/** And since everything about long and short was last looked at. */
export const tradesAge = () => {
  const at = open()?.list('trades')?.at
  return at && Math.round((Date.now() - at) / 1_000)
}
/** How somebody's trades ended, the newest first. */
export const endedOf = (network: NetworkId, guard: string, most: number) =>
  open()?.ended(network, guard, most) ?? []
/** How the last rounds of a coin ended, bet on or not: when each started, and the two prices that decided it. */
export function earlierRounds(coin: string, seconds: number, most: number): [number, number, number][] {
  const all = open()?.heard(coin, seconds, most + 1) ?? []
  return all.flatMap((end, i) => {
    const from = all[i + 1]
    // One that's missing in between isn't a longer round.
    return from && end.at - from.at === seconds
      ? [[from.at, dollarsOf(from.price), dollarsOf(end.price)] as [number, number, number]]
      : []
  })
}
/** Reflector's prices between two moments, both included. */
export const pricesIn = (coin: string, from: number, to: number) =>
  (open()?.heardIn(coin, Math.ceil(from), Math.floor(to)) ?? []).map((o): [at: number, usd: number] => [
    o.at,
    dollarsOf(o.price),
  ])
/** What a coin of the list is called there, by any name it has. */
export const thingNamed = (coin: string): Thing | undefined => look()?.things.get(coin)
/** Minutes of a candle, and how many seconds before a moment one may lie to say what a coin cost then. */
const THEN = [
  [1, 600],
  [5, 3_600],
  [60, 86_400],
  [1440, 7 * 86_400],
] as const
/** What one cost at a moment, in dollars. */
export function costThen(id: string, at: number): number | undefined {
  if (id === USDC.mainnet) return 1
  for (const [step, old] of THEN) {
    const [c] = open()?.before(id, step, at + 1, 1) ?? []
    if (c && at - c.at <= old) return c.close
  }
  return undefined
}
/** Everybody's swaps, as the public record has them. */
export const recorded = () => open()
export const listedThings = (): Thing[] => [...new Set(look()?.things.values())]
/** What a shared link means, if its price is still today's. */
export const linkedThing = (said: string): Thing | undefined => {
  const now = look()
  return now && Date.now() - now.at < STALE ? linked([...now.things.values()], said) : undefined
}

/** What a coin costs, when it's on the list. The same number as everywhere else in the app. */
export function listed(coin: string): Price | undefined {
  const k = look()
  const t = k && Date.now() - k.at < STALE ? k.things.get(coin) : undefined
  if (!t || t.thin) return undefined
  const before = t.ago[1]
  return { usd: t.usd, day: before ? t.usd / before - 1 : 0, at: k?.at }
}

const LINES: Record<Span, { step: Step; back: number }> = {
  '1D': { step: 15, back: 86_400 },
  '1W': { step: 60, back: 7 * 86_400 },
  '1M': { step: 1440, back: 30 * 86_400 },
  '1Y': { step: 1440, back: 365 * 86_400 },
}
/** Its line. Nothing when it isn't on the list, or when we haven't its past yet. */
export function listedLine(coin: string, span: Span): Point[] | undefined {
  const t = look()?.things.get(coin)
  if (!t) return undefined
  const { step, back } = LINES[span]
  const now = Math.floor(Date.now() / 1_000)
  const line = open()
    ?.before(t.id, step, now, Math.ceil(back / 60 / step))
    .filter((c) => c.at > now - back)
    .map((c): Point => [Math.min(c.at + step * 60, now) * 1_000, c.close])
  return line && line.length > 2 ? line : undefined
}

const FACE = 'face:'
const PICTURES = LOGOS as Record<string, string>
const NAMED = new Map(THINGS.map((t) => [t.id, t.code]))
const MARK = 'mark:'
/**
 * Its maker's own picture. `mark:` before its name asks for what stands on that, without the disc. Those of the exchanges
 * and apps among the holders are asked for as `face:` and a name.
 */
export function listedLogo(asked: string): Buffer | undefined {
  const mark = asked.startsWith(MARK)
  const code = NAMED.get(mark ? asked.slice(MARK.length) : asked)
  const said = asked.startsWith(FACE)
    ? (FACES as Record<string, string>)[asked.slice(FACE.length)]
    : code && ((mark && (MARKS as Record<string, string>)[code]) || PICTURES[code])
  return said ? Buffer.from(said, 'base64') : undefined
}

// ---- One coin's own page ---------------------------------------------------------------------------------------------
const BY_ID = new Map(THINGS.flatMap((t) => [[t.id, t] as const, ...(t.on ? [[t.on, t] as const] : [])]))
/** As many digits as a price has that means something, so an answer stays small. */
const short = (n: number) => Number(n.toPrecision(6))
/** An answer that was just made is the same for whoever asks next. */
function shared<T>(ms: number, most: number, make: (key: string) => Promise<T> | T) {
  const kept = new Map<string, { at: number; said: Promise<T> }>()
  return (key: string): Promise<T> => {
    const now = Date.now()
    const had = kept.get(key)
    if (had && now - had.at < ms) return had.said
    const said = Promise.resolve().then(() => make(key))
    kept.delete(key)
    kept.set(key, { at: now, said })
    said.catch(() => kept.get(key)?.said === said && kept.delete(key))
    if (kept.size > most) kept.delete(kept.keys().next().value as string)
    return said
  }
}

/** How many of each length one answer has. Every period fits in it. */
const ONE = (step: Step) => Math.max(200, ...PERIODS.filter((p) => STEP_OF[p] === step).map((p) => LONG[p]))
const book = polite(60)
/** The newest of the big order book's are only asked for while somebody looks at them. */
const newest = (key: string) => {
  const [id = '', step = '1'] = key.split(' ')
  const long = Number(step) as Step
  return bookCandles(book, BY_ID.get(id) as Known, long, Math.floor(Date.now() / 1_000) - 200 * 60 * long)
}
const minutes = shared(15_000, 80, newest)
const quarters = shared(60_000, 80, newest)
/** What we keep, and over its end the ones with what was traded in them: our own say so only once an hour. */
async function upToNow(t: Known, step: Step, stored: () => Candle[], most: number) {
  const [kept, ends] = [stored(), await quarters(`${t.id} ${step}`).catch(() => [])]
  const from = ends[0]?.at ?? Number.POSITIVE_INFINITY
  return [...kept.filter((c) => c.at < from), ...ends].slice(-most)
}
/** Everything on Stellar is counted in this dollar, so what it costs itself is only known where it's sold for a bank's. */
const kraken = polite(60)
const dollars = shared(30_000, STEPS.length, (step) => dollarCandles(kraken, Number(step) as Step))
/** `to`: only those that began before it, for somebody who drags back. */
export async function candlesOf(id: string, step: Step, to?: number): Promise<Candles | undefined> {
  const t = BY_ID.get(id)
  if (!t) return undefined
  const most = ONE(step)
  const stored = () => open()?.before(t.id, step, to ?? Math.floor(Date.now() / 1_000) + 1, most) ?? []
  const small = step === 1 || step === 5
  const list: Candle[] =
    t.on === USDC.mainnet
      ? (await dollars(String(step)).catch(() => [])).filter((c) => !to || c.at < to).slice(-most)
      : t.book && small && to === undefined
        ? await minutes(`${t.id} ${step}`).catch(() => stored())
        : t.book && small
          ? []
          : t.book && step <= 60 && to === undefined
            ? await upToNow(t, step, stored, most)
            : stored()
  return {
    step,
    list: list.map((c) => [
      ...([c.at, short(c.open), short(c.high), short(c.low), short(c.close)] as const),
      Math.round(c.volume * 100) / 100,
    ]),
    ...(list.length >= most && !(t.book && small) && { more: true as const }),
  }
}
export const isLive = (step: Step) => LIVE.includes(step)

/** How the ones we have a logo for are called on Stellar's own list, where that isn't the same word. */
const CALLED: Record<string, string> = { Centre: 'Circle', GateIO: 'Gate', AQUA: 'Aquarius', SDF: 'Stellar' }
function faceOf(name: string) {
  const [first = ''] = name.split(' ')
  const is = CALLED[first] ?? first
  return is in FACES ? { logo: FACE + is } : {}
}
/** What a holder is called there, and what that says about it. */
function named({ who, kind, name }: Ranked, t: Known): Omit<Holder, 'part'> {
  if (who === 'pool') return { kind: 'pool', logo: `${FACE}Stellar` }
  if (name) return { kind, who, name, ...faceOf(name) }
  const known = kind === 'burnt' ? undefined : knownAddress(who)
  if (!known || known.stop === 'fraud') return { kind: isMaker(t, who) ? 'maker' : kind, who }
  // `sends` and a memo are only ever said of somebody who holds money for many.
  const holds = known.memo || known.stop === 'sends'
  const own = isMaker(t, who) || known.name.split(' ').includes(t.id === 'native' ? 'SDF' : t.code)
  return {
    kind: kind !== 'account' ? kind : own ? 'maker' : holds ? 'exchange' : kind,
    ...{ who, name: known.name, ...faceOf(known.name) },
  }
}
const isMaker = (t: Known, who: string) => t.on?.split(':')[1] === who
const DAY = 86_400
/** A day nobody traded ends as the one before it did. */
function everyDay(list: readonly Candle[]) {
  const all: number[] = []
  const [first] = list
  for (const c of list) {
    while (first && all.length < (c.at - first.at) / DAY) all.push(all.at(-1) as number)
    all.push(short(c.close))
  }
  return all
}
export const factsOf = shared(60_000, 200, (id): Facts | undefined => {
  const [t, files] = [BY_ID.get(id), open()]
  if (!t || !files) return undefined
  const now = Math.floor(Date.now() / 1_000)
  const usd = look()?.things.get(t.id)?.usd
  const days = files.before(t.id, 1440, now + 1, 366)
  const today = files.before(t.id, 15, now + 1, 96).filter((c) => c.at > now - DAY)
  // Where few people trade, one of them alone makes the highest and the lowest. What a step ended at says more.
  const ends = (list: Candle[]): [number, number] | undefined => {
    if (list.length < 2) return undefined
    const all = list.flatMap((c) => (t.book ? [c.low, c.high] : [c.close])).concat(usd ?? [])
    return [short(Math.min(...all)), short(Math.max(...all))]
  }
  const [day, year] = [ends(today), days.length > 300 ? ends(days) : undefined]
  const ever = t.ever && Math.max(t.ever, ...days.map((c) => (t.book ? c.high : c.close)), usd ?? 0)
  const listed = look()?.things.get(t.id)
  const round = (list: Candle[]) => list.slice(-15).map((c) => Math.round(c.volume))
  /** Priced elsewhere and on Stellar too: what changed hands on Stellar is what this page is about. */
  const own = () => {
    const mine = onStellar(t.on as string)
    const hours = files.before(mine, 60, now + 1, 25)
    // Until we counted for a whole day, a day's sum would be too small.
    if (!hours[0] || hours[0].at > now - DAY + 3_600) return undefined
    const day = hours.filter((c) => c.at > now - DAY).reduce((sum, c) => sum + c.volume, 0)
    return {
      ...{ on: 'stellar' as const, day: Math.round(day) },
      days: round(files.before(mine, 1440, now + 1, 15)),
    }
  }
  const traded: Facts['volume'] =
    (t.on && ALSO.includes(t) && own()) ||
    (listed && t.id !== USDC.mainnet
      ? {
          ...{ on: t.book ? ('hyperliquid' as const) : ('stellar' as const), day: listed.volume },
          days: round(days),
        }
      : undefined)
  const supply = t.on ? files.supply(t.on) : undefined
  const held = t.on ? files.held(t.on) : undefined
  const maker = t.on?.split(':')[1]
  const rules = maker && files.list(rulesOf(t.on as string))?.body
  return {
    ...(rules && { rules: JSON.parse(rules) as Rules }),
    ...(traded && { volume: traded }),
    ...(day && { day }),
    ...(year && { year }),
    ...(ever && { ever: short(ever) }),
    ...(days[0] && { closes: { from: days[0].at, list: everyDay(days) } }),
    ...(supply && { supply: { units: supply.units, ...(supply.used && { used: true as const }) } }),
    ...(held && {
      held: {
        ...{ many: held.many, at: held.at },
        top: files
          .ranks(t.on as string)
          .slice(0, 12)
          .map((r) => ({ ...named(r, t), part: Number(r.part.toPrecision(4)) })),
      },
    }),
  }
})

/** Fewer than this from our own record, and Stellar is asked for the small ones too. */
const FEW = 10
/** How many are counted for the share of each side, and how many are shown. */
const [COUNTED, SHOWN] = [120, 30]
export const tradesOf = shared(30_000, 200, async (id): Promise<Trades | undefined> => {
  const t = BY_ID.get(id)
  if (!t?.on) return undefined
  const ours = open()?.traded(t.on, COUNTED) ?? []
  const all: Traded[] =
    ours.length < FEW ? await lately(t.on, look()?.things.get('native')?.usd).catch(() => ours) : ours
  const sum = (bought: boolean) =>
    Math.round(all.filter((x) => x.bought === bought).reduce((n, x) => n + x.usd, 0) * 100) / 100
  const last = all.length ? undefined : open()?.before(t.id, 1440, Math.floor(Date.now() / 1_000) + 1, 1)[0]
  return {
    ...{ list: all.slice(0, SHOWN), bought: sum(true), sold: sum(false), many: all.length },
    ...(last && { last: last.at }),
  }
})

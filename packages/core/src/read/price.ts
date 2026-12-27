/**
 * What coins are worth, from trades on Stellar's own mainnet market. No company in between and no key. Our server asks
 * once and shares the answer; without it, the wallet asks the same questions itself.
 */
import { MARKET, NETWORKS, type NetworkId, USDC } from '../config/index.ts'
import { get } from './index.ts'

/** In dollars. `day` is the change over a day, as a part of one. */
export interface Price {
  usd: number
  day: number
  /** When somebody last paid it. Missing for the dollar itself. */
  at?: number
}
/** Stellar's public server keeps about a year of trades, so there's no "All". */
export const SPANS = ['1D', '1W', '1M', '1Y'] as const
export type Span = (typeof SPANS)[number]
/** A time and a price in dollars, oldest first. */
export type Point = [at: number, usd: number]

interface Trade {
  timestamp: string
  close: string
  base_volume: string
  counter_volume: string
}

const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000]
/** How long ago each picture starts, and how far apart its points are. Stellar only counts in these steps. */
export const LOOKS: Record<Span, { back: number; step: number }> = {
  '1D': { back: DAY, step: 15 * MINUTE },
  '1W': { back: 7 * DAY, step: HOUR },
  '1M': { back: 30 * DAY, step: DAY },
  '1Y': { back: 365 * DAY, step: 7 * DAY },
}

/** Test money borrows the real coin's price, and every screen says it's a test network. */
export const realCoin = (network: NetworkId, coin: string): string | undefined =>
  coin === 'native' || network === 'mainnet' ? coin : MARKET.same[coin]

const side = (name: 'base' | 'counter', coin: string) => {
  if (coin === 'native') return `${name}_asset_type=native`
  const [code = '', issuer] = coin.split(':')
  const type = code.length > 4 ? 'credit_alphanum12' : 'credit_alphanum4'
  return `${name}_asset_type=${type}&${name}_asset_code=${code}&${name}_asset_issuer=${issuer}`
}

/** Newest first. Nothing if they were never traded for each other. */
async function trades(
  coin: string,
  against: string,
  step: number,
  p: { limit: number; from?: number; to?: number },
  signal?: AbortSignal,
): Promise<Trade[]> {
  // Stellar wants both ends on the step.
  const at = (t: number) => Math.floor(t / step) * step
  const span =
    p.from === undefined ? '' : `&start_time=${at(p.from)}&end_time=${at(p.to ?? Date.now()) + step}`
  const r = await get(
    `${NETWORKS.mainnet.horizon}/trade_aggregations?${side('base', coin)}&${side('counter', against)}&resolution=${step}&order=desc&limit=${p.limit}${span}`,
    signal,
  )
  if (r.status === 400 || r.status === 404) return []
  if (!r.ok) throw new Error(`Prices: ${r.status}`)
  return ((await r.json()) as { _embedded: { records: Trade[] } })._embedded.records
}

/**
 * One trade at a silly price can be bigger than all the honest ones of a quiet week. A real change of price is still
 * there an hour later, so what's far from everything around it is left out.
 */
function steady<T extends { coins: number; usd: number }>(list: T[]): T[] {
  const priceOf = (t: T) => t.usd / t.coins
  return list.filter((t, i) => {
    const near = list.slice(Math.max(0, i - 2), i + 3).map(priceOf)
    if (near.length < 3) return true
    const middle = near.sort((a, b) => a - b)[near.length >> 1] ?? 0
    return priceOf(t) <= middle * MARKET.wild && priceOf(t) >= middle / MARKET.wild
  })
}

/**
 * What was paid, going back from the newest until enough money has changed hands. Of a few that's the average. Where it
 * goes back over many, it's what most of them say: a day of wild trading long ago had more money in it than all since.
 */
function paid(newestFirst: Iterable<{ coins: number; usd: number }>, enough: number): number {
  let [coins, usd] = [0, 0]
  const each: number[] = []
  for (const t of newestFirst) {
    if (!(t.coins > 0)) continue
    coins += t.coins
    usd += t.usd
    each.push(t.usd / t.coins)
    if (usd >= enough) break
  }
  if (each.length > 2) return each.sort((a, b) => a - b)[each.length >> 1] ?? 0
  return coins > 0 ? usd / coins : 0
}
/** A step of the market, in dollars. */
const inDollars = (list: Trade[], worth: (at: number) => number) =>
  list.map((t) => {
    const at = Number(t.timestamp)
    return { at, coins: Number(t.base_volume), usd: Number(t.counter_volume) * worth(at) }
  })

/** A price from its last trades. One nobody has paid lately, or that a few dollars could have set, isn't a price. */
export function priceFrom(
  all: Trade[],
  dollar: number,
  now: number,
): (Price & { volume: number }) | undefined {
  const list = steady(inDollars(all, () => dollar))
  const fresh = list.filter((t) => now - t.at < MARKET.old)
  const [last] = fresh
  const usd = paid(fresh, MARKET.enough)
  const volume = fresh.reduce((sum, t) => sum + t.usd, 0)
  if (!last || !(usd > 0) || volume < MARKET.least) return undefined
  const before = paid(
    list.filter((t) => now - t.at >= DAY),
    MARKET.enough,
  )
  return { usd, day: before > 0 ? usd / before - 1 : 0, at: last.at, volume }
}

const kept = new Map<string, { at: number; answer: Promise<unknown> }>()
/** The same question within a moment gets the same answer. A failure isn't kept. */
export function remembered<T>(name: string, forMs: number, ask: () => Promise<T>): Promise<T> {
  const before = kept.get(name)
  if (before && Date.now() - before.at < forMs) return before.answer as Promise<T>
  const answer = ask()
  kept.set(name, { at: Date.now(), answer })
  if (kept.size > 3_000) kept.delete(kept.keys().next().value as string)
  answer.catch(() => kept.get(name)?.answer === answer && kept.delete(name))
  return answer
}

/** Wherever more money changed hands knows better. */
const busier = (...all: ReturnType<typeof priceFrom>[]) =>
  all.flatMap((x) => x ?? []).sort((a, b) => b.volume - a.volume)[0]

const HOURS = 30
/** `coin` as mainnet knows it. Nothing when nobody trades it. */
export const readPrice = (coin: string, signal?: AbortSignal): Promise<Price | undefined> =>
  remembered(`price ${coin}`, MINUTE / 2, async () => {
    if (coin === USDC.mainnet) return { usd: 1, day: 0 }
    const now = Date.now()
    const inDollars = trades(coin, USDC.mainnet, HOUR, { limit: HOURS }, signal).then((t) =>
      priceFrom(t, 1, now),
    )
    if (coin === 'native') return inDollars.then((p) => p && { usd: p.usd, day: p.day, at: p.at })
    const [direct, xlm, inXlm] = await Promise.all([
      inDollars,
      readPrice('native', signal),
      trades(coin, 'native', HOUR, { limit: HOURS }, signal),
    ])
    const through = xlm && priceFrom(inXlm, xlm.usd, now)
    const best = busier(direct, through)
    return best && { usd: best.usd, day: best.day, at: best.at }
  })

/** For a list of coins as this network names them. One that fails leaves the others alone. */
export async function readPrices(
  network: NetworkId,
  coins: readonly string[],
  signal?: AbortSignal,
): Promise<Record<string, Price>> {
  const found = await Promise.all(
    coins.slice(0, MARKET.most).map(async (id) => {
      const real = realCoin(network, id)
      const price = real && (await readPrice(real, signal).catch(() => undefined))
      return price ? [[id, price] as const] : []
    }),
  )
  return Object.fromEntries(found.flat())
}

function* backFrom<T>(list: T[], i: number) {
  for (let at = i; at >= 0; at--) yield list[at] as T
}
/**
 * A price for every step, from what was paid in both markets together. One tiny trade at a silly price isn't one: it
 * goes back until enough money changed hands. So a step without a trade keeps the price from before it.
 */
export function lineFrom(
  list: { at: number; coins: number; usd: number }[],
  step: number,
  to: number,
): Point[] {
  const all = steady([...list].sort((a, b) => a.at - b.at))
  const [first] = all
  if (!first) return []
  const line: Point[] = []
  let next = 0
  for (let at = first.at; at <= to; at += step) {
    while (next < all.length && (all[next]?.at ?? 0) <= at) next++
    const usd = paid(backFrom(all, next - 1), MARKET.shows)
    if (usd > 0) line.push([at, usd])
  }
  return line
}

/** Every trade of a coin in this time, against the dollar and against XLM, and what XLM cost then. */
async function sold(coin: string, span: Span, signal?: AbortSignal) {
  const { back, step } = LOOKS[span]
  const now = Date.now()
  const range = { limit: 200, from: now - back, to: now }
  const [dollars, xlms, xlm] = await Promise.all([
    trades(coin, USDC.mainnet, step, range, signal),
    coin === 'native' ? [] : trades(coin, 'native', step, range, signal),
    coin === 'native' ? [] : readChart('native', span, signal),
  ])
  const each = new Map(xlm)
  const through = xlm.length ? inDollars(xlms, (at) => each.get(at) ?? xlm[0]?.[1] ?? 0) : []
  return {
    ...{ dollars, xlms, now, xlm: xlm.at(-1)?.[1] },
    line: lineFrom([...inDollars(dollars, () => 1), ...through], step, now),
  }
}

/** The line on a coin's page. Empty when nobody trades it. */
export const readChart = (coin: string, span: Span, signal?: AbortSignal): Promise<Point[]> =>
  remembered(`chart ${coin} ${span}`, LOOKS[span].step / 4, async () => {
    if (coin === USDC.mainnet) return [Date.now() - LOOKS[span].back, Date.now()].map((at): Point => [at, 1])
    return (await sold(coin, span, signal)).line
  })

/** A coin in a list: what it costs, how that changed in a day, and a small line of its last week. */
export interface Quote extends Omit<Price, 'at'> {
  week: number[]
}
/**
 * What a coin costs, and its last week an hour apart. Both from the same two questions, because Stellar answers one
 * address only a hundred of these in five minutes (its own answer, 2026-12-27).
 */
export async function readWeek(
  coin: string,
  signal?: AbortSignal,
): Promise<{ price?: Price; line: Point[] }> {
  if (coin === USDC.mainnet) return { price: { usd: 1, day: 0 }, line: await readChart(coin, '1W') }
  const { dollars, xlms, xlm, now, line } = await sold(coin, '1W', signal)
  const best = busier(priceFrom(dollars, 1, now), xlm ? priceFrom(xlms, xlm, now) : undefined)
  return { price: best && { usd: best.usd, day: best.day, at: best.at }, line }
}

/** What one coin was worth on the day of a payment: what people really paid around then, and nothing if hardly anyone did. */
export const readWorth = (coin: string, at: number, signal?: AbortSignal): Promise<number | undefined> =>
  remembered(`worth ${coin} ${Math.floor(at / HOUR)}`, DAY, async () => {
    if (coin === USDC.mainnet) return 1
    const range = { limit: 8, from: at - 7 * DAY, to: at }
    const near = (a: string, b: string) => trades(a, b, DAY, range, signal)
    const xlm = priceFrom(await near('native', USDC.mainnet), 1, at)
    if (coin === 'native') return xlm?.usd
    const [inDollars, inXlm] = await Promise.all([near(coin, USDC.mainnet), near(coin, 'native')])
    return busier(priceFrom(inDollars, 1, at), xlm && priceFrom(inXlm, xlm.usd, at))?.usd
  })

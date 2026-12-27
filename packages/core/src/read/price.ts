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
const LOOKS: Record<Span, { back: number; step: number }> = {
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

/** What was paid on average, going back from `list`'s first trade until enough money has changed hands. */
function paid(list: Trade[], dollar: number): number {
  let [coins, money] = [0, 0]
  for (const t of list) {
    coins += Number(t.base_volume)
    money += Number(t.counter_volume)
    if (money * dollar >= MARKET.enough) break
  }
  return coins > 0 ? (money / coins) * dollar : 0
}

/** A price from its last trades. One nobody has paid lately, or that a few dollars could have set, isn't a price. */
export function priceFrom(
  list: Trade[],
  dollar: number,
  now: number,
): (Price & { volume: number }) | undefined {
  const fresh = list.filter((t) => now - Number(t.timestamp) < MARKET.old)
  const [last] = fresh
  const usd = paid(fresh, dollar)
  const volume = fresh.reduce((sum, t) => sum + Number(t.counter_volume), 0) * dollar
  if (!last || !(usd > 0) || volume < MARKET.least) return undefined
  const then = list.findIndex((t) => now - Number(t.timestamp) >= DAY)
  const before = paid(list.slice(then), dollar)
  return { usd, day: before > 0 ? usd / before - 1 : 0, at: Number(last.timestamp), volume }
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

/** The line on a coin's page. Empty when nobody trades it. */
export const readChart = (coin: string, span: Span, signal?: AbortSignal): Promise<Point[]> =>
  remembered(`chart ${coin} ${span}`, LOOKS[span].step / 4, async () => {
    const { back, step } = LOOKS[span]
    const now = Date.now()
    const range = { limit: 200, from: now - back, to: now }
    if (coin === USDC.mainnet) return [now - back, now].map((at): Point => [at, 1])
    const direct = trades(coin, USDC.mainnet, step, range, signal)
    if (coin === 'native') return line(await direct)
    const [dollars, xlms, xlm] = await Promise.all([
      direct,
      trades(coin, 'native', step, range, signal),
      trades('native', USDC.mainnet, step, range, signal),
    ])
    const worth = new Map(xlm.map((t) => [t.timestamp, Number(t.close)]))
    const through = xlms.flatMap((t) => {
      const usd = worth.get(t.timestamp)
      return usd ? [{ ...t, close: String(Number(t.close) * usd) }] : []
    })
    return line(through.length > dollars.length ? through : dollars)
  })
const line = (list: Trade[]): Point[] =>
  list.map((t): Point => [Number(t.timestamp), Number(t.close)]).reverse()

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

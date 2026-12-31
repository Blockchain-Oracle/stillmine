/**
 * What coins cost, asked once for everybody. Stellar answers one address a hundred questions about trades in five
 * minutes, and a hundred people with ten coins each would ask far more. So one coin is asked about at a time, at a
 * steady pace. The answers are kept on disk, and every Home and every list reads those.
 */
import { DatabaseSync } from 'node:sqlite'
import { LEND, MARKET, type NetworkId } from '@stillmine/core/config'
import {
  LOOKS,
  type Point,
  type Price,
  type Quote,
  readChart,
  readPrice,
  readPrices,
  readWeek,
  realCoin,
  type Span,
} from '@stillmine/core/read/price'
import { listed, listedLine } from './market/read.ts'
import { listedCoins } from './public.ts'
import { FILE } from './settings.ts'

const [MINUTE, HOUR] = [60_000, 3_600_000]
/** Two questions each time: sixty of the hundred. The others are for XLM, and for the lines of a month and a year. */
const PACE = 10_000
/** A coin in somebody's open wallet is asked about again this soon. The rest of the list waits an hour. */
const SOON = 2 * MINUTE
/** For this long after somebody looked, their wallet counts as open. */
const OPEN = 10 * MINUTE
/** Older than this, it isn't today's price. */
const STALE = 3 * HOUR

type Week = Awaited<ReturnType<typeof readWeek>>
const db = new DatabaseSync(FILE)
db.exec(`
  pragma busy_timeout = 5000;
  create table if not exists prices (coin text primary key, at integer not null, said text not null);
`)
const save = db.prepare('insert or replace into prices (coin, at, said) values (?, ?, ?)')
const kept = new Map<string, Week & { at: number }>(
  db
    .prepare('select coin, at, said from prices')
    .all()
    .map((r) => [String(r.coin), { ...(JSON.parse(String(r.said)) as Week), at: Number(r.at) }]),
)
const today = (coin: string) => {
  const k = kept.get(coin)
  return k && Date.now() - k.at < STALE ? k : undefined
}

const asked = new Map<string, Promise<void>>()
/** The same question while it's still out there is one question. */
function ask(coin: string): Promise<void> {
  const going =
    asked.get(coin) ??
    readWeek(coin)
      .then((week) => {
        const at = Date.now()
        kept.set(coin, { ...week, at })
        save.run(coin, at, JSON.stringify(week))
      })
      .finally(() => asked.delete(coin))
  asked.set(coin, going)
  return going
}

const looked = new Map<string, number>()
const ALWAYS = ['native', ...Object.keys(LEND.mainnet.coins), ...Object.values(MARKET.same)]
async function next(): Promise<void> {
  const now = Date.now()
  for (const [coin, at] of looked) if (now - at > OPEN) looked.delete(coin)
  const due = (coin: string) => (kept.get(coin)?.at ?? 0) + (looked.has(coin) ? SOON : HOUR)
  // What's on the one list is priced there already, from every trade there is.
  const all = [...new Set([...looked.keys(), ...ALWAYS, ...listedCoins().map((c) => c.id)])].filter(
    (c) => !listed(c),
  )
  if (!all.length) return void setTimeout(() => void next(), PACE).unref()
  const coin = all.reduce((a, b) => (due(b) < due(a) ? b : a))
  let wait = PACE
  // Refused, or no answer. Stellar looks at the last five minutes, so asking on at once only makes it longer.
  if (due(coin) <= now) await ask(coin).catch(() => (wait = MINUTE))
  setTimeout(() => void next(), wait).unref()
}
let keeping = false
export function keepPrices() {
  keeping = true
  void next()
}

/** For a Home. A coin we never asked about is asked about now. */
export const pricesOf: typeof readPrices = async (network, coins, signal) => {
  if (!keeping) return readPrices(network, coins, signal)
  const one = async (coin: string): Promise<Price | undefined> => {
    const said = listed(coin)
    if (said) return said
    looked.set(coin, Date.now())
    // Nearly everyone has it and it moves all day, so it's asked fresh: once in half a minute, for everybody.
    const fresh = coin === 'native' ? await readPrice(coin).catch(() => undefined) : undefined
    if (!fresh && !kept.has(coin)) await ask(coin).catch(() => undefined)
    return fresh ?? today(coin)?.price
  }
  const found = await Promise.all(
    coins.slice(0, MARKET.most).map(async (id) => {
      const real = realCoin(network, id)
      const price = real && (await one(real))
      return price ? [[id, price] as const] : []
    }),
  )
  return Object.fromEntries(found.flat())
}

/** A coin's line. Its day and its week are here already, an hour apart. XLM's day has more to tell than that. */
export async function lineOf(network: NetworkId, id: string, span: Span): Promise<Point[]> {
  const coin = realCoin(network, id)
  if (!coin) return []
  const said = listedLine(coin, span)
  if (said) return said
  const week = coin !== 'native' && (span === '1D' || span === '1W') ? today(coin)?.line : undefined
  if (!keeping || !week?.length) return readChart(coin, span)
  looked.set(coin, Date.now())
  const from = Date.now() - LOOKS[span].back
  return week.filter(([at]) => at >= from)
}

/** Hours between two points of a list's small line, which is as wide as a thumb. */
const APART = 4
/** Everything with a price today, for the list of coins. */
export const quotes = (): Record<string, Quote> =>
  Object.fromEntries(
    [...kept.keys()].flatMap((coin) => {
      const k = today(coin)
      if (!k?.price) return []
      const { usd, day } = k.price
      // Counted from the end, so the line always stops at the newest price.
      const week = k.line.filter((_, i) => (k.line.length - 1 - i) % APART === 0)
      return [[coin, { usd, day, week: week.map(([, each]) => Number(each.toPrecision(5))) }] as const]
    }),
  )

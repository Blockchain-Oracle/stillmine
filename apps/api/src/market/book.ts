/** Prices of the biggest open order book, for what isn't priced on Stellar itself. Read only, no key. */
import type { polite } from './ask.ts'
import type { Candle, Step } from './store.ts'
import { type Known, THINGS } from './things.ts'

const URL = 'https://api.hyperliquid.xyz/info'
const MARKETS = ['', 'xyz', 'io'] as const
type Ask = ReturnType<typeof polite>
interface Now {
  markPx: string
  midPx: string | null
  dayNtlVlm: string
}

/** The book's own price of a thing, in dollars for one of it. */
export const inDollars = (t: Known, price: number) => (t.turned ? 1 / price : price / (t.per ?? 1))

/** Everything it trades, in three questions. One market that doesn't answer leaves the others alone. */
export async function bookNow(ask: Ask): Promise<Map<string, { usd: number; volume: number }>> {
  const found = new Map<string, { usd: number; volume: number }>()
  const known = new Map(THINGS.flatMap((t) => (t.book ? [[t.book, t] as const] : [])))
  const each = await Promise.allSettled(
    MARKETS.map((dex) =>
      ask.json<[{ universe: { name: string }[] }, Now[]]>(URL, {
        type: 'metaAndAssetCtxs',
        ...(dex && { dex }),
      }),
    ),
  )
  for (const r of each) {
    if (r.status === 'rejected') continue
    const [{ universe }, now] = r.value
    for (const [i, { name }] of universe.entries()) {
      const t = known.get(name)
      const price = Number(now[i]?.midPx ?? now[i]?.markPx)
      if (t && price > 0)
        found.set(t.id, { usd: inDollars(t, price), volume: Number(now[i]?.dayNtlVlm) || 0 })
    }
  }
  if (!found.size) throw new Error('The book has no prices')
  return found
}

const NAMES: Partial<Record<Step, string>> = { 1: '1m', 5: '5m', 15: '15m', 60: '1h', 1440: '1d' }
/** Its candles since a moment, in seconds. */
export async function bookCandles(ask: Ask, t: Known, step: Step, from: number): Promise<Candle[]> {
  const said = await ask.json<
    { t: number; o: string; h: string; l: string; c: string; v: string; n: number }[]
  >(URL, {
    type: 'candleSnapshot',
    req: { coin: t.book, interval: NAMES[step], startTime: from * 1_000, endTime: Date.now() },
  })
  return said.map((k) => {
    const [open, high, low, close] = [k.o, k.h, k.l, k.c].map((p) => inDollars(t, Number(p))) as [
      number,
      number,
      number,
      number,
    ]
    return {
      ...{ at: k.t / 1_000, open, close, trades: k.n },
      // Turned over, the highest is the lowest.
      ...{ high: Math.max(high, low), low: Math.min(high, low), volume: Number(k.v) * Number(k.c) },
    }
  })
}

/** What Circle's dollar cost at Kraken, where people buy it with dollars from a bank. It keeps 720 of each length. */
export async function dollarCandles(ask: Ask, step: Step): Promise<Candle[]> {
  type Row = [
    at: number,
    open: string,
    high: string,
    low: string,
    close: string,
    mean: string,
    volume: string,
    trades: number,
  ]
  const { result } = await ask.json<{ result?: { USDCUSD?: Row[] } }>(
    `https://api.kraken.com/0/public/OHLC?pair=USDCUSD&interval=${step}`,
  )
  return (result?.USDCUSD ?? []).map(([at, open, high, low, close, , volume, trades]) => ({
    ...{ at, trades, volume: Number(volume) },
    ...{ open: Number(open), high: Number(high), low: Number(low), close: Number(close) },
  }))
}

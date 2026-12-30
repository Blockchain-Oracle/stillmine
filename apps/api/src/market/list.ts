/** The one list, made from what the collector has written down. */
import { AGO, type MarketList, type Thing } from '@stillmine/core/market'
import type { Reader } from './store.ts'
import { type Known, THINGS } from './things.ts'

const [HOUR, DAY] = [3_600, 86_400]
const BACK = { '1H': HOUR, '1D': DAY, '1W': 7 * DAY, '1M': 30 * DAY, '1Y': 365 * DAY } as const
/** Points of the small line. */
const POINTS = 24
/** Dollars in a day. Under it, a change says nothing. */
const THIN = 50
/** A coin nobody bought for this long has no price of its own. */
const OLD = 7 * DAY
/** Two sources this far apart: the one with more trades behind it is right. */
const APART = 0.1
/** Dollars a swap has to be to stand among the large ones. */
const LARGE = 100
const FRESH = 30 * DAY

/** What the collector knows this minute and hasn't in its files. */
export interface Live {
  /** From the big order book. */
  book: ReadonlyMap<string, { usd: number; volume: number }>
  /** Somebody else's opinion on what a coin of Stellar's is worth. */
  second: ReadonlyMap<string, number>
  /** Makers the public list warns of. */
  warned: ReadonlySet<string>
}

const short = (n: number) => Number(n.toPrecision(6))

export function thing(
  t: Known,
  files: Reader,
  live: Live,
  now: number,
  rates = files.rates(),
): Thing | undefined {
  const asset = t.id
  const hours = files.before(asset, 60, now + 1, 8 * 24)
  const days = files.before(asset, 1440, now + 1, 400)
  const last = hours.at(-1) ?? days.at(-1)
  const today = hours.filter((c) => c.at > now - DAY)
  const booked = live.book.get(t.id)
  const second = t.worth === 'USD' ? 1 : live.second.get(t.id)
  const volume = booked?.volume ?? today.reduce((sum, c) => sum + c.volume, 0)
  const thin = volume < THIN
  const own = booked?.usd ?? (last && now - last.at < OLD ? last.close : undefined)
  // The dollar itself is a dollar. For the others two have to agree, or the busier one is right.
  const dollar = t.id.startsWith('USDC:')
  const far = own && second && Math.abs(own / second - 1) > APART
  const usd = dollar ? 1 : far && thin ? second : (own ?? second)
  if (!usd) return undefined
  /** What it cost when a moment came: the end of the last candle that was over by then. */
  const then = (at: number, long: number) => {
    const list = long < 8 * DAY ? hours : days
    const step = long < 8 * DAY ? HOUR : DAY
    const [first] = list
    // Stellar's free servers go back almost a year, and a book opened on a day. A little short of it still counts.
    const near = first && first.at - at < (step === DAY ? 10 * DAY : 2 * HOUR) ? first : undefined
    const c = list.findLast((x) => x.at + step <= at) ?? near
    return c && (c.at + step <= at ? c.close : c.open)
  }
  const ago = AGO.map((a) => {
    if (dollar) return 1
    const was = then(now - BACK[a], BACK[a])
    // Only where our own record goes that far.
    return was && !(far && thin) ? short(was) : null
  })
  const line: number[] = []
  let at = 0
  let price = then(now - DAY, DAY)
  // Without a whole day of its own there's no line, and a flat one would be a claim.
  for (let i = 0; price && i < POINTS - 1; i++) {
    const to = now - DAY + (i + 1) * HOUR
    while (at < hours.length && (hours[at]?.at ?? 0) + HOUR <= to) price = hours[at++]?.close ?? price
    line.push(short(dollar ? 1 : price))
  }
  if (line.length) line.push(short(usd))
  const lent = rates.get(`lent:${t.id}`)
  const held = rates.get(`held:${t.id}`)
  return {
    ...{ id: t.id, name: t.name, code: t.code, kind: t.kind, tint: t.tint },
    ...(t.on && { on: t.on, by: t.by, ...(t.one && { one: t.one }), ...(t.since && { since: t.since }) }),
    ...{ usd: short(usd), ago, line, volume: Math.round(volume) },
    ...(held &&
      held.own > 0.001 && { rate: { own: held.own, in: MONEY[t.code] ?? 'USD', how: 'held' as const } }),
    ...(!held &&
      lent &&
      lent.own > 0.001 && {
        rate: {
          own: lent.own,
          ...(lent.more > 0.001 && { more: lent.more }),
          in: t.code,
          how: 'lent' as const,
        },
      }),
    ...(thin && !dollar && { thin: true as const }),
    ...(t.since && now - t.since < FRESH && { fresh: true as const }),
  }
}
/** The money a bond pays in. */
const MONEY: Record<string, string> = { CETES: 'MXN', TESOURO: 'BRL', USTRY: 'USD', USDY: 'USD' }

export function makeList(files: Reader, live: Live, now: number): MarketList {
  const [many, rates] = [files.many(), files.rates()]
  const things = THINGS.flatMap((t) => {
    const maker = t.on?.split(':')[1]
    if (maker && live.warned.has(maker)) return []
    const one = thing(t, files, live, now, rates)
    const holders = t.on && many.get(t.on)
    return one ? [{ ...one, ...(holders && { holders }) }] : []
  })
  const big = files.largest(now - DAY, 40).filter((b) => b.usd >= LARGE)
  // One person's many swaps would fill the page, so each stands here once.
  const seen = new Set<string>()
  return {
    at: now * 1_000,
    things,
    big: big
      .filter((b) => !seen.has(b.who) && seen.add(b.who))
      .slice(0, 12)
      .map((b) => ({ ...b, usd: Math.round(b.usd) })),
  }
}

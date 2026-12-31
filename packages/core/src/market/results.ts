/**
 * What somebody made or lost, trade by trade, out of what they did. The only place that works it out, so the board,
 * their page and a trade's own page never show two numbers for one trade. No questions here, only sums.
 *
 * Money is in whole cents, amounts in the coin's smallest unit, times in seconds.
 */

/** Something they did that a result can come from. The coin by its name on the one list, whatever network it was on. */
export type Did =
  | {
      kind: 'swap'
      id: string
      at: number
      hash: string
      gave: { coin: string; units: bigint }
      got: { coin: string; units: bigint }
      /** What each side was worth in public that minute. Missing when nobody could say. */
      worth: { gave?: number | undefined; got?: number | undefined }
    }
  /** Sent away. It ends the trade at that minute's price, or losers would go to a second wallet. */
  | { kind: 'sent'; at: number; coin: string; units: bigint; worth?: number | undefined }
  /** A long, a short or a round, whole. Whatever closed it, in however many parts, it's one. */
  | Whole
interface Whole {
  kind: 'perp' | 'round'
  id: string
  coin: string
  /** Up, or long. */
  up: boolean
  times?: number
  /** Of a round, in minutes. */
  minutes?: number
  put: number
  /** What came back until now. */
  back: number
  from?: number | undefined
  to?: number | undefined
  opened: number
  /** Missing while it's open. */
  closed?: number | undefined
  hash: string
}

/** One trade, finished or not. */
export interface Trade {
  id: string
  kind: 'coin' | 'perp' | 'round'
  coin: string
  up: boolean
  times?: number
  minutes?: number
  /** What they put in, and what came of it until now. Of an open one only what was sold already. */
  put: number
  won: number
  /** What it cost when they went in, and when they came out, in dollars. */
  from?: number
  to?: number
  opened: number
  closed?: number
  hash: string
  /** How much of the coin is left, in its smallest unit and as text, because it travels. Only of an open one. */
  left?: string
}

export interface Results {
  /** Finished, the oldest first. */
  done: Trade[]
  /** Still open, the oldest first. */
  open: Trade[]
  /** Coins they sold that nobody saw them buy. They're no win, and not counted. */
  sent: string[]
}

export const RESULTS = {
  /** From ten dollars on. */
  least: 1_000,
  /** A price this much better than the public one counts as the public one, so nobody can hand somebody a win. */
  better: 0.02,
  /** Less than this part of it left, and it's sold. */
  crumbs: 0.01,
  /** Finished trades before somebody has a place. */
  five: 5,
  /** More than so many a day are a robot's. */
  day: 14,
  /** Three times bought and sold again this soon, for nearly the same, is somebody trading with themselves. */
  soon: 300,
  same: 0.005,
  times: 3,
} as const

interface Lot extends Trade {
  units: bigint
  /** Of `units`, what they still have. */
  has: bigint
}

/** A dollar is what everything is counted in, so having one isn't a trade. */
export function resultsOf(did: readonly Did[], isMoney: (coin: string) => boolean): Results {
  const lots = new Map<string, Lot[]>()
  const done: Trade[] = []
  const open: Trade[] = []
  const sent = new Set<string>()

  /** The first bought is the first sold. */
  function out(coin: string, units: bigint, worth: number, at: number) {
    let left = units
    for (const lot of lots.get(coin) ?? []) {
      if (left <= 0n) break
      if (lot.has <= 0n) continue
      // biome-ignore lint/complexity/useMathMinMax: these are bigints, and Math.min refuses them
      const part = left < lot.has ? left : lot.has
      left -= part
      lot.has -= part
      const [came, cost] = [share(worth, part, units), share(lot.put, part, lot.units)]
      lot.won += came - cost
      lot.to = came / 100 / (Number(part) / 1e7)
      if (Number(lot.has) <= Number(lot.units) * RESULTS.crumbs) {
        lot.has = 0n
        const { units: _, has: __, ...trade } = lot
        done.push({ ...trade, closed: at })
      }
    }
    // More went than anybody saw them buy. Dust from before isn't worth a word.
    if (Number(left) > Number(units) * RESULTS.crumbs) sent.add(coin)
  }

  for (const d of [...did].sort((a, b) => timeOf(a) - timeOf(b))) {
    if (d.kind === 'sent') {
      if (!isMoney(d.coin) && d.worth !== undefined) out(d.coin, d.units, d.worth, d.at)
    } else if (d.kind === 'swap') {
      const { gave, got } = d
      const paid = isMoney(gave.coin) ? cents(gave.units) : d.worth.gave
      const came = isMoney(got.coin) ? cents(got.units) : d.worth.got
      // One of the two is enough: they were worth the same to whoever took the other side.
      const [a, b] = [paid ?? came, came ?? paid]
      if (a === undefined || b === undefined) continue
      // A price far better than the public one counts as the public one, on either side.
      if (!isMoney(gave.coin)) out(gave.coin, gave.units, least(b, d.worth.gave), d.at)
      if (isMoney(got.coin)) continue
      const put = most(a, d.worth.got)
      if (put < RESULTS.least) continue
      const lot: Lot = {
        ...{ id: d.id, kind: 'coin', coin: got.coin, up: true, put, won: 0, hash: d.hash },
        ...{ from: put / 100 / (Number(got.units) / 1e7), opened: d.at, units: got.units, has: got.units },
      }
      lots.set(got.coin, [...(lots.get(got.coin) ?? []), lot])
    } else {
      const { kind, id, coin, up, times, minutes, put, back, from, to, opened, closed, hash } = d
      if (put < RESULTS.least) continue
      const trade: Trade = {
        ...{ id, kind, coin, up, put, opened, hash, won: closed === undefined ? 0 : back - put },
        ...(times !== undefined && { times }),
        ...(minutes !== undefined && { minutes }),
        ...(from !== undefined && { from }),
        ...(to !== undefined && { to }),
        ...(closed !== undefined && { closed }),
      }
      ;(closed === undefined ? open : done).push(trade)
    }
  }
  for (const list of lots.values())
    for (const { units: _, has, to: __, ...lot } of list) if (has > 0n) open.push({ ...lot, left: `${has}` })
  return {
    done: done.sort((a, b) => (a.closed ?? 0) - (b.closed ?? 0)),
    open: open.sort((a, b) => a.opened - b.opened),
    sent: [...sent],
  }
}
const timeOf = (d: Did) => (d.kind === 'swap' || d.kind === 'sent' ? d.at : (d.closed ?? d.opened))
const cents = (units: bigint) => Math.round(Number(units) / 1e5)
const share = (whole: number, part: bigint, of: bigint) =>
  part === of ? whole : Math.round((whole * Number(part)) / Number(of))
const most = (paid: number, fair?: number) => (fair && paid < fair * (1 - RESULTS.better) ? fair : paid)
const least = (came: number, fair?: number) => (fair && came > fair * (1 + RESULTS.better) ? fair : came)

/** What an open one stands at now, in cents, with what was sold of it already. Nothing without a price. */
export function soFar(t: Trade, usd: number | undefined): number | undefined {
  // How a round stands isn't known before it's over.
  if (usd === undefined || !t.from || t.kind === 'round') return undefined
  // Nobody loses more than they put in.
  if (t.kind === 'perp')
    return Math.round(Math.max(-t.put, t.put * (t.times ?? 1) * (usd / t.from - 1) * (t.up ? 1 : -1)))
  if (t.left === undefined) return undefined
  const has = Number(t.left) / 1e7
  return Math.round(t.won + has * (usd - t.from) * 100)
}

/** What a place on the board is given for. */
export interface Sums {
  won: number
  /** How many went well, of how many. */
  well: number
  many: number
  /** Seconds they usually hold one: half of them longer, half of them shorter. */
  holds: number
  /** What they put in, all together. */
  put: number
}
/** What's finished since then. `losses`: what stands open below what it cost counts too, and what's above it doesn't. */
export function sumsOf(done: readonly Trade[], since = 0, losses: readonly number[] = []): Sums {
  const list = done.filter((t) => (t.closed ?? 0) >= since)
  const held = list.map((t) => (t.closed ?? 0) - t.opened).sort((a, b) => a - b)
  return {
    won: list.reduce((n, t) => n + t.won, 0) + losses.reduce((n, v) => n + Math.min(0, v), 0),
    ...{ well: list.filter((t) => t.won > 0).length, many: list.length },
    ...{ holds: held[held.length >> 1] ?? 0, put: list.reduce((n, t) => n + t.put, 0) },
  }
}

const DAY = 86_400
/** Trades round the clock, or with themselves. They have a page, and no place on the board. */
export function isRobot(done: readonly Trade[]): boolean {
  const days = new Map<number, number>()
  let quick = 0
  for (const t of done) {
    const day = Math.floor((t.closed ?? 0) / DAY)
    days.set(day, (days.get(day) ?? 0) + 1)
    const same = Math.abs(t.won) <= t.put * RESULTS.same
    if (t.kind === 'coin' && same && (t.closed ?? 0) - t.opened < RESULTS.soon) quick++
  }
  return quick >= RESULTS.times || [...days.values()].some((n) => n > RESULTS.day)
}

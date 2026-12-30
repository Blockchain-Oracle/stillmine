/**
 * What an address had, day by day. Stellar only tells what moved, so it's worked out from today's amounts, going back
 * one move at a time. Our server asks and keeps the answer for a moment; without it, the wallet asks the same itself.
 */
import type { Network } from '../config/index.ts'
import type { Earn } from '../flow/action.ts'
import { toUnits } from '../money.ts'
import { coinOf } from './helpers.ts'
import { get, ReadError } from './index.ts'
import { LOOKS, type Point, type Span } from './price.ts'
import { type Moved, type Operation, rowsFrom } from './rows.ts'

/** One transaction, and what it did to each coin here. */
export interface Move {
  /** The same for every step of a transaction, so a row of the history finds its move by `moveOf`. */
  id: string
  at: number
  /** By coin: smallest units, below zero for what left. */
  by: Record<string, string>
  /** Into the pool, or back from there, through this contract. */
  within?: string
  /** What it did there. */
  does?: Earn['does']
  /** Who paid, or was paid. Missing for a swap, and for anything that isn't somebody's money. */
  who?: string
}
export interface Moves {
  /** Newest first. */
  list: Move[]
  /** Everything after this is in the list. */
  since: number
  /** That's when the address was opened: before it there was nothing. */
  opened: boolean
}

interface Effect extends Partial<Moved> {
  id: string
  type: string
  created_at: string
  starting_balance?: string
  sold_amount?: string
  sold_asset_type?: string
  sold_asset_code?: string
  sold_asset_issuer?: string
  bought_amount?: string
  bought_asset_type?: string
  bought_asset_code?: string
  bought_asset_issuer?: string
  reserves_deposited?: { asset: string; amount: string }[]
  reserves_received?: { asset: string; amount: string }[]
}

/** What somebody paid, or was paid. */
const PEOPLE = new Set(['sent', 'received', 'picked-up', 'back'])
const PAGE = 200
/** An address with more moves than fit in these has a line that starts later. */
const PAGES = 5

/** Stellar numbers each step of a transaction after it. What's left without the step is the transaction's own number. */
export const moveOf = (step: string) => String(BigInt(step.split('-')[0] ?? '0') >> 12n)

/** What one step did here. Nothing is counted twice: where money was moved, the trades on its way don't count. */
function changes(list: Effect[]): [coin: string, units: bigint][] {
  const moved = list.flatMap((e): [string, bigint][] => {
    if (e.type === 'account_created') return [['native', toUnits(e.starting_balance ?? '0')]]
    if (e.type === 'account_credited') return [[coinOf(e).id, toUnits(e.amount ?? '0')]]
    if (e.type === 'account_debited') return [[coinOf(e).id, -toUnits(e.amount ?? '0')]]
    const [put, got] = [e.reserves_deposited ?? [], e.reserves_received ?? []]
    return [
      ...put.map((r): [string, bigint] => [r.asset, -toUnits(r.amount)]),
      ...got.map((r): [string, bigint] => [r.asset, toUnits(r.amount)]),
    ]
  })
  if (moved.length) return moved
  return list.flatMap((e): [string, bigint][] =>
    e.type !== 'trade'
      ? []
      : [
          [sideOf(e, 'sold'), -toUnits(e.sold_amount ?? '0')],
          [sideOf(e, 'bought'), toUnits(e.bought_amount ?? '0')],
        ],
  )
}
const sideOf = (e: Effect, side: 'sold' | 'bought') =>
  coinOf({
    asset_type: e[`${side}_asset_type`],
    asset_code: e[`${side}_asset_code`],
    asset_issuer: e[`${side}_asset_issuer`],
  }).id

async function records<T>(url: string, signal?: AbortSignal): Promise<T[]> {
  const r = await get(url, signal)
  if (r.status === 404) return []
  if (!r.ok) throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
  return ((await r.json()) as { _embedded: { records: T[] } })._embedded.records
}
/** Newest first, page after page, until `last` says it's enough. */
async function pages<T extends { paging_token?: string }>(
  url: string,
  last: (all: T[]) => boolean,
  signal?: AbortSignal,
): Promise<{ all: T[]; end: boolean }> {
  const all: T[] = []
  for (let n = 0; n < PAGES; n++) {
    const from = all.at(-1)?.paging_token
    const page = await records<T>(
      `${url}order=desc&limit=${PAGE}${from ? `&cursor=${from}` : ''}`,
      signal,
    ).catch((e) => {
      // The newest is what counts. Without an older page the line only starts later.
      if (!from || signal?.aborted) throw e
    })
    if (!page) return { all, end: false }
    all.push(...page)
    if (page.length < PAGE || last(all)) return { all, end: true }
  }
  return { all, end: false }
}

export async function readMoves(network: Network, address: string, signal?: AbortSignal): Promise<Moves> {
  const at = `${network.horizon}/accounts/${address}`
  type Read = Effect & { paging_token: string }
  const isStart = (e: Effect) => e.type === 'account_created'
  const [effects, paid] = await Promise.all([
    pages<Read>(`${at}/effects?`, (all) => all.some(isStart), signal),
    pages<Operation>(`${at}/payments?join=transactions&`, () => false, signal),
  ])
  const start = effects.all.findIndex(isStart)
  const opened = start >= 0
  const list = opened ? effects.all.slice(0, start + 1) : effects.all
  const rows = rowsFrom(paid.all, address)
  const who = new Map(
    rows.flatMap((r) => (PEOPLE.has(r.kind) && r.who ? [[moveOf(r.id), r.who] as const] : [])),
  )
  const within = new Map(
    rows.flatMap((r) =>
      // A reward is new money. All the rest went from one pocket to the other.
      r.kind === 'earn' && r.does !== 'collect' && r.who
        ? [[moveOf(r.id), { within: r.who, does: r.does }] as const]
        : [],
    ),
  )
  const steps = new Map<string, Effect[]>()
  for (const e of list) {
    const step = String(BigInt(e.id.split('-')[0] ?? '0'))
    steps.set(step, [...(steps.get(step) ?? []), e])
  }
  const moves = new Map<string, { at: number; by: Map<string, bigint> }>()
  for (const [step, found] of steps) {
    const id = moveOf(step)
    const move = moves.get(id) ?? { at: Date.parse(found[0]?.created_at ?? ''), by: new Map() }
    for (const [coin, units] of changes(found)) move.by.set(coin, (move.by.get(coin) ?? 0n) + units)
    moves.set(id, move)
  }
  // What was lent can only be told from what was sent as far back as both were read.
  const known = (all: { created_at: string }[], end: boolean) =>
    end ? 0 : Date.parse(all.at(-1)?.created_at ?? '')
  const since = Math.max(
    opened ? Date.parse(list.at(-1)?.created_at ?? '') : known(effects.all, false),
    known(paid.all, paid.end),
  )
  return {
    list: [...moves].flatMap(([id, m]) => {
      const by = [...m.by].filter(([, units]) => units)
      const inside = within.get(id)
      const other = who.get(id)
      return by.length && m.at >= since
        ? [
            {
              ...{ id, at: m.at, by: Object.fromEntries(by.map(([c, u]) => [c, String(u)])) },
              ...inside,
              ...(other && { who: other }),
            },
          ]
        : []
    }),
    since: since || Date.now(),
    opened: opened && since === Date.parse(list.at(-1)?.created_at ?? ''),
  }
}

/** One coin of theirs, and how much of it is here. */
export interface Now {
  id: string
  /** What's theirs to use. */
  units: bigint
  /** XLM that's there as Stellar's deposit. It's in the history, and never in the line. */
  kept?: bigint
  /** What one costs right now. One without a price isn't in the line, as it isn't in the total. */
  each?: number
}
export interface Line {
  /** Dollars, oldest first. Two at the same moment where money came or went. The last one is now. */
  points: Point[]
  /** What the coins gained by their prices, in dollars. Money that was paid in or out, swapped or lent isn't a gain. */
  gained: number
  /** The same as a part of what there was. Missing when there was nothing. */
  part?: number
  /** The address wasn't there yet at the start of this span. */
  young: boolean
}

const FULL = 10_000_000
/** What a coin cost at that time: the last price before it. */
function costAt(line: Point[] | undefined, each: number, at: number): number {
  if (!line?.length) return each
  let [low, high] = [0, line.length - 1]
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if ((line[mid]?.[0] ?? 0) <= at) low = mid
    else high = mid - 1
  }
  return line[low]?.[1] ?? each
}

/** What they have in the pool through a guard, by coin and less what they owe there. */
export interface There {
  guard: string
  units: Readonly<Record<string, bigint>>
}
/**
 * What the pool added to each coin since the first of it went in: interest, or what a loan cost. Stellar's record only
 * has what went in and came out. Nothing, while that isn't here from the address's first day.
 */
function grown({ list, opened }: Moves, { guard, units }: There) {
  const all = new Map<string, { by: bigint; since: number }>()
  if (!opened) return all
  // What was all taken out again earned something too.
  const coins = new Set(list.flatMap((m) => (m.within === guard ? Object.keys(m.by) : [])))
  for (const coin of [...coins, ...Object.keys(units).filter((c) => !coins.has(c))]) {
    const now = units[coin] ?? 0n
    let put = 0n
    let since: number | undefined
    for (const m of list) {
      const by = m.within === guard ? BigInt(m.by[coin] ?? 0) : 0n
      if (!by) continue
      put -= by
      since = m.at
    }
    if (since !== undefined && now !== put) all.set(coin, { by: now - put, since })
  }
  return all
}

export function balanceLine(p: {
  span: Span
  now: number
  coins: readonly Now[]
  moves: Moves
  charts: Readonly<Record<string, Point[] | undefined>>
  /** Money that went there is still theirs, so going there and back doesn't move the line. */
  there?: There | undefined
}): Line {
  const { back, step } = LOOKS[p.span]
  const from = Math.max(p.now - back, p.moves.since)
  const each = new Map(p.coins.flatMap((c) => (c.each === undefined ? [] : [[c.id, c.each] as const])))
  const kept = new Map(p.coins.map((c) => [c.id, c.kept ?? 0n]))
  const have = new Map(p.coins.map((c) => [c.id, c.units + (c.kept ?? 0n)]))
  const pool = new Map(Object.entries(p.there?.units ?? {}))
  const more = p.there ? grown(p.moves, p.there) : new Map<string, { by: bigint; since: number }>()
  const cost = (coin: string, at: number) => {
    const now = each.get(coin)
    return now === undefined ? 0 : at >= p.now ? now : costAt(p.charts[coin], now, at)
  }
  const usable = (c: string, u: bigint) => {
    const units = u - (kept.get(c) ?? 0n)
    // Fees aren't in the list, so going back can end a hair below nothing.
    return units > 0n ? Number(units) / FULL : 0
  }
  /** Interest comes all the time, so what had come by then is a part of it. */
  const lay = (c: string, u: bigint, at: number) => {
    const g = more.get(c)
    const early = g && p.now > g.since ? (p.now - Math.max(at, g.since)) / (p.now - g.since) : 0
    return (Number(u) - (g ? Number(g.by) * early : 0)) / FULL
  }
  const total = (at: number) =>
    [...have].reduce((sum, [c, u]) => sum + usable(c, u) * cost(c, at), 0) +
    [...pool].reduce((sum, [c, u]) => sum + lay(c, u, at) * cost(c, at), 0)

  const moves = p.moves.list.filter((m) => m.at >= from)
  const points: Point[] = [[p.now, total(p.now)]]
  let paidIn = 0
  let flows = 0
  let next = 0
  const undo = (m: Move) => {
    const after = total(m.at)
    const moved = p.there && m.within === p.there.guard
    for (const [c, u] of Object.entries(m.by)) {
      have.set(c, (have.get(c) ?? 0n) - BigInt(u))
      if (moved) pool.set(c, (pool.get(c) ?? 0n) + BigInt(u))
    }
    const before = total(m.at)
    // From one pocket of theirs to the other. Only Stellar's own deposit can make a crumb of difference there.
    if (moved) return
    points.push([m.at, after], [m.at, before])
    // A swap that paid more or less than the market isn't a coin going up or down, so it's no gain either.
    const worth = after - before
    flows += worth
    if (worth > 0) paidIn += worth
  }
  for (let at = Math.floor(p.now / step) * step; at > from; at -= step) {
    for (let m = moves[next]; m && m.at >= at; m = moves[++next]) undo(m)
    if (at < p.now) points.push([at, total(at)])
  }
  for (let m = moves[next]; m; m = moves[++next]) undo(m)
  const young = p.moves.opened && p.moves.since > p.now - back
  if (!young) points.push([from, total(from)])
  points.reverse()
  const [first, last] = [points[0]?.[1] ?? 0, points.at(-1)?.[1] ?? 0]
  const gained = last - first - flows
  const base = first + paidIn
  return { points, gained, ...(base > 0 && { part: gained / base }), young }
}

/**
 * What they put into the pool to lend and left there, in a coin's smallest units, and since when. Nothing, while
 * Stellar's record isn't here from the address's first day: then nobody can say what it earned.
 */
export function lentIn(
  { list, opened }: Moves,
  coin: string,
  guard: string,
): { units: bigint; since: number } | undefined {
  if (!opened) return undefined
  let units = 0n
  let since: number | undefined
  for (const m of [...list].reverse()) {
    if (m.within !== guard || (m.does !== 'lend' && m.does !== 'take-out')) continue
    const by = BigInt(m.by[coin] ?? 0)
    if (!by) continue
    // Everything came out, with what it earned. What's lent from here on starts again.
    if (m.does === 'take-out' && units - by <= 0n) {
      units = 0n
      since = undefined
      continue
    }
    units -= by
    since ??= m.at
  }
  return since === undefined ? undefined : { units, since }
}

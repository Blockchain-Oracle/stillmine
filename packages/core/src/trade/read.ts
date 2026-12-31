/** Somebody's open trades, from the markets' own records on Stellar and without its library, so Home can count them. */
import { type Network, NOETHER, POCKETS, TRADE, type TradeCoin, ZENEX } from '../config/index.ts'
import type { Plain } from '../read/plain.ts'
import { type Named, type Recorded, readRecords, record } from '../read/records.ts'
import { isTradeCoin, ONE, type Open } from './check.ts'
import { costsToOpen, endsAtBlend, endsAtPart } from './sums.ts'

/** An order Zenex hasn't filled. */
export interface Waiting {
  id: string
  does: 'open' | 'add' | 'close'
  long: boolean
  /** Dollars that lie there for it, and what it would open or close. */
  put: bigint
  size: bigint
  /** The last block it may be filled in. After that it only waits to be taken back. */
  until: number
  /** In seconds. */
  since: number
}
export interface Trades {
  open: Open[]
  /** Nothing new opens at Noether right now, or for `shut` nothing closes either. */
  paused?: 'new' | 'shut'
  /** The same for Zenex. */
  zenex?: 'new' | 'shut'
  /** What Zenex was asked and hasn't done yet. Money that goes in lies there until it's done, or taken back. */
  waiting?: Waiting[]
  /** Single coins that nobody can open right now. */
  halted: TradeCoin[]
  /** What a long pays a short for each hour at Noether, in tenths of a millionth of its size. Below zero, a short pays. */
  hourly: Partial<Record<TradeCoin, bigint>>
  /** Their own small contract has been made. */
  made?: boolean
  block: number
}

const words = (all: readonly Recorded[]) => {
  const by = new Map(
    all.flatMap(({ name, says }) => {
      if (!Array.isArray(name)) return []
      return [[name.map(String).join(' '), says] as const]
    }),
  )
  return <T extends Plain>(...name: (string | number)[]) => by.get(name.join(' ')) as T | undefined
}

/** A pause that shuts everything ends by itself after three days. */
const SHUT_FOR = 259_200
const COINS = Object.keys(TRADE.coins) as TradeCoin[]

type Position = {
  id: bigint
  asset: string
  collateral: bigint
  size: bigint
  entry_price: bigint
  direction: number
  leverage: number
  timestamp: bigint
  entry_cumulative_funding: bigint
  margin_mode: number
}
type Order = { trigger_price: bigint; trailing_percent_bps: number }

/** Three questions at most: which trades, then those, then where each closes by itself. */
async function atNoether(network: Network, guard: string, signal?: AbortSignal) {
  const its = NOETHER[network.id]
  if (!its) return undefined
  const at = (...name: Named[]) => record(its.market, name)
  const first = await readRecords(
    network,
    [
      ...[record(its.market), at('TraderPositions', { who: guard })],
      ...COINS.flatMap((c) => [at('AssetHalted', c), at('FundingState', c)]),
    ],
    signal,
  )
  const says = words(first.records)
  const hourly: Trades['hourly'] = {}
  for (const c of COINS) hourly[c] = says<bigint[]>('FundingState', c)?.[1] ?? 0n
  const itself = first.records.find((r) => !r.name)?.says as { PauseState?: [number, bigint] } | undefined
  const [mode = 0, since = 0n] = itself?.PauseState ?? []
  const shut = mode === 2 && Date.now() / 1_000 - Number(since) < SHUT_FOR
  const paused = shut ? ('shut' as const) : mode ? ('new' as const) : undefined
  const halted = COINS.filter((c) => says<boolean>('AssetHalted', c))
  const ids = (says<bigint[]>('TraderPositions', guard) ?? []).map(Number)
  const about = { ...(paused && { paused }), halted, hourly, block: first.block }
  if (!ids.length) return { ...about, open: [] }
  const second = await readRecords(
    network,
    ids.flatMap((id) =>
      ['Position', 'PositionStopLoss', 'PositionTakeProfit', 'PositionTrailingStop'].map((x) =>
        at(x, { u64: id }),
      ),
    ),
    signal,
  )
  const those = words(second.records)
  const orders = ids.flatMap((id) =>
    ['PositionStopLoss', 'PositionTakeProfit', 'PositionTrailingStop'].flatMap(
      (x) => those<bigint>(x, id) ?? [],
    ),
  )
  const third = orders.length
    ? await readRecords(
        network,
        orders.flatMap((o) => [at('Order', { u64: Number(o) }), at('TrailingStopPeak', { u64: Number(o) })]),
        signal,
      )
    : undefined
  const set = words(third?.records ?? [])
  const open = ids.flatMap((id): Open[] => {
    const p = those<Position>('Position', id)
    // One of another kind isn't ours, and a coin we don't know can't be shown.
    if (!p || p.margin_mode || !isTradeCoin(p.asset) || p.entry_price <= 0n) return []
    const long = p.direction === 0
    const [now = 0n] = says<bigint[]>('FundingState', p.asset) ?? []
    const paid = (p.size * (now - p.entry_cumulative_funding)) / ONE
    const kept = p.collateral - (long ? paid : -paid)
    const coins = (p.size * ONE) / p.entry_price
    const one = {
      ...({ by: 'noether', on: p.asset, id: String(id), version: 0, long, times: p.leverage } as const),
      ...{ put: p.collateral + costsToOpen('noether', p.size), back: 0n, size: p.size, from: p.entry_price },
      ...{ fixed: long ? kept - p.size : kept + p.size, coins: long ? coins : -coins },
      since: Number(p.timestamp),
    }
    const order = (kind: string) => {
      const number = those<bigint>(kind, id)
      const o = number === undefined ? undefined : set<Order>('Order', Number(number))
      return o && { o, order: String(number), peak: set<bigint>('TrailingStopPeak', Number(number)) }
    }
    const [stop, profit, follows] = ['StopLoss', 'TakeProfit', 'TrailingStop'].map((x) =>
      order(`Position${x}`),
    )
    const behind = follows?.o.trailing_percent_bps ?? 0
    const peak = follows?.peak ?? p.entry_price
    const ends = endsAtPart(one)
    return [
      {
        ...one,
        ...(ends && { ends }),
        ...(stop && { stop: { at: stop.o.trigger_price, order: stop.order } }),
        ...(follows && {
          stop: {
            at: (peak * BigInt(long ? 10_000 - behind : 10_000 + behind)) / 10_000n,
            ...{ order: follows.order, follow: behind },
          },
        }),
        ...(profit && { profit: { at: profit.o.trigger_price, order: profit.order } }),
      },
    ]
  })
  return { ...about, open }
}

type AtZenex = {
  margin: bigint
  notional: bigint
  tokens: bigint
  funding_idx: bigint
  borrowing_idx: bigint
  unlocks_at: bigint
  decrease_orders: number[]
}
type Asked = {
  is_long: boolean
  kind: number
  notional: bigint
  margin: bigint
  trigger_price: bigint
  created_at: bigint
  expiration: number
}
type Sides = { long: bigint; short: bigint }
type ItsData = {
  accrued_at: bigint
  borrowing_idx: Sides
  funding_idx: Sides
  funding_rate: bigint
  tokens: Sides
}
type Itself = {
  Config?: Record<'borrow_rate' | 'fee_dom' | 'maintenance_margin' | 'notional_lock', bigint>
  Status?: number
  Adl?: { long: boolean; short: boolean }
}
/** Its rates and parts of one are written with eighteen places, and its prices too. */
const [FINE, FINER] = [10n ** 18n, 10n ** 11n]
/**
 * So many of their last orders are looked at, and the next few there may be by now. Who waits for one opens no other, so
 * there are never that many.
 */
const [LAST, NEXT] = [24, 2]
/** Which of its kinds put more in, whether at once or at a price. */
const MORE = 2
const [LESS, PROFIT, STOP] = [3, 4, 5]

/**
 * One each way on Lumens, and the orders that wait. Two questions, the second only when they ever asked it anything. The
 * first says which orders there are. An order is filled at any moment, so it and the trade are read in the same block.
 */
async function atZenex(network: Network, guard: string, signal?: AbortSignal) {
  const its = ZENEX[network.id]
  if (!its) return undefined
  const at = (...name: Named[]) => record(its.market, name)
  const me = { who: guard }
  const theirs = [at('MarketData'), ...[true, false].map((is) => at('Position', me, { is }))]
  const first = await readRecords(network, [record(its.market), at('OrderCounter', me), ...theirs], signal)
  const says = words(first.records)
  const {
    Config: rules,
    Status: status = 0,
    Adl: full,
  } = (first.records.find((r) => !r.name)?.says ?? {}) as Itself
  // Frozen, or over: not even closing works. On ice, being wound down or with too much won on one side: nothing new.
  const shut = status === 2 || status === 4
  const paused = shut ? ('shut' as const) : status || full?.long || full?.short ? ('new' as const) : undefined
  const next = says<number>('OrderCounter', guard) ?? 0
  const about = { ...(paused && { paused }), block: first.block }
  if (!next || !rules) return { ...about, open: [], waiting: [] }
  const inThose = (read: typeof says) =>
    [true, false].flatMap((long) => {
      const p = read<AtZenex>('Position', guard, String(long))
      return p ? [{ long, p }] : []
    })
  const ids = new Set(inThose(says).flatMap(({ p }) => p.decrease_orders))
  for (let id = Math.max(0, next - LAST); id < next + NEXT; id++) ids.add(id)
  const second = await readRecords(
    network,
    [...theirs, ...[...ids].map((id) => at('Order', me, { u32: id }))],
    signal,
  )
  const those = words(second.records)
  const { block } = second
  const data = those<ItsData>('MarketData')
  if (!data) return { ...about, block, open: [], waiting: [] }
  const orders = [...ids].flatMap((id) => {
    const o = those<Asked>('Order', guard, id)
    return o ? [{ id: String(id), ...o }] : []
  })

  // What has run up since somebody last touched the market, at the most it can be.
  const passed = BigInt(Math.max(0, Math.floor(Date.now() / 1_000) - Number(data.accrued_at)))
  const open = inThose(those).flatMap(({ long, p }): Open[] => {
    if (p.notional <= 0n || p.tokens <= 0n) return []
    const [side, other] = long ? (['long', 'short'] as const) : (['short', 'long'] as const)
    const borrows = data.tokens[side] >= data.tokens[other] ? rules.borrow_rate * passed : 0n
    const funds = data.funding_rate * passed * (long ? 1n : -1n)
    const lent = p.notional * (data.borrowing_idx[side] + borrows - p.borrowing_idx)
    const paid = p.notional * (data.funding_idx[side] + funds - p.funding_idx)
    // What the other side pays them doesn't go to the trade. It's claimed by itself.
    const costs = (lent + (paid > 0n ? paid : 0n) + p.notional * rules.fee_dom) / FINE
    const kept = p.margin - costs
    const put = p.margin + costsToOpen('zenex', p.notional)
    const from = (p.notional * ONE) / p.tokens
    // It has no number of its own there. Until it's closed, the moment it can be closed from doesn't change.
    const id = zenexId(long, p.unlocks_at)
    const one = {
      ...({ by: 'zenex', on: 'XLM', id, version: 0, long } as const),
      ...{ times: Math.max(1, Math.round(Number(p.notional) / Number(put))), put, back: 0n },
      ...{ size: p.notional, from, since: Number(p.unlocks_at - rules.notional_lock) },
      ...{ fixed: long ? kept - p.notional : kept + p.notional, coins: long ? p.tokens : -p.tokens },
    }
    const ends = endsAtPart(one, (rules.maintenance_margin * 10_000n) / FINE)
    // Of several, the one that goes off first.
    const nearest = (kind: number) =>
      orders
        .filter((o) => o.is_long === long && o.kind === kind)
        .sort((a, b) => Number(a.trigger_price - b.trigger_price) * ((kind === STOP) === long ? -1 : 1))[0]
    const set = (o?: (typeof orders)[number]) => o && { at: o.trigger_price / FINER, order: o.id }
    const [stop, profit] = [set(nearest(STOP)), set(nearest(PROFIT))]
    return [{ ...one, ...(ends && { ends }), ...(stop && { stop }), ...(profit && { profit }) }]
  })
  const waiting = orders.flatMap((o): Waiting[] => {
    if (o.kind > MORE && o.kind !== LESS) return []
    const does = o.kind === LESS ? 'close' : o.notional > 0n ? 'open' : 'add'
    return [
      {
        ...{ id: o.id, does, long: o.is_long, put: o.kind === LESS ? 0n : o.margin, size: o.notional },
        ...{ until: o.expiration, since: Number(o.created_at) },
      },
    ]
  })
  return { ...about, block, open, waiting }
}
/** What a trade there is called, by us and by our server. */
export const zenexId = (long: boolean, unlocks: bigint) => `${long ? 'long' : 'short'}-${unlocks}`

type Kept = {
  number: number
  version: number
  open: boolean
  long: boolean
  times: number
  put: bigint
  back: bigint
  size: bigint
  worth: bigint
  kept: bigint
  stop: bigint
  profit: bigint
  follow: number
  going: boolean
}
/** The one in their own small contract, with what it has at Blend. */
async function inPocket(network: Network, pocket: string, signal?: AbortSignal) {
  if (!POCKETS[network.id]) return undefined
  // Only the reading. What's behind a loan stands in the pool's own records, under the pocket's name.
  const { readPool } = await import('../earn/read.ts')
  const [{ records, block }, pool] = await Promise.all([
    readRecords(network, [record(pocket)], signal),
    readPool(network, pocket, signal),
  ])
  const itself = records[0]?.says as { Trade?: Kept } | undefined
  if (!itself) return { block, made: false, open: [] }
  const t = itself.Trade
  if (!t?.open || t.size <= 0n) return { block, made: true, open: [] }
  const dollars = POCKETS[network.id]?.coin ?? ''
  const { down = {}, owed = {} } = pool.mine ?? {}
  const own = t.kept > 0n
  const [behind, owes] = t.long
    ? [own ? t.kept : (down.native ?? 0n), owed[dollars] ?? 0n]
    : [down[dollars] ?? 0n, owed.native ?? 0n]
  // Blend ended it, and nothing is left there.
  if (!behind) return { block, made: true, open: [] }
  const [lumens, dollar] = [
    pool.coins.find((c) => c.id === 'native'),
    pool.coins.find((c) => c.id === dollars),
  ]
  const counts = t.long
    ? (lumens?.counts ?? 0) * (dollar?.owes ?? 0)
    : (dollar?.counts ?? 0) * (lumens?.owes ?? 0)
  const one = {
    ...({ by: 'blend', on: 'XLM', id: String(t.number), version: t.version, long: t.long } as const),
    ...{ times: t.times, put: t.put, back: t.back, size: t.worth, from: (t.worth * ONE) / t.size },
    ...(t.long ? { fixed: -owes, coins: behind } : { fixed: behind, coins: -owes }),
  }
  const ends = endsAtBlend(one, counts)
  const trade: Open = {
    ...{ ...one, ...(ends && { ends }), ...(t.going && { going: true as const }) },
    ...(t.stop > 0n && { stop: { at: t.stop, ...(t.follow && { follow: t.follow }) } }),
    ...(t.profit > 0n && { profit: { at: t.profit } }),
  }
  return { block, made: true, open: [trade] }
}

/** `pocket`: where their own small contract is, on a network that has them. */
export async function readTrades(
  network: Network,
  { guard, pocket }: { guard: string; pocket?: string },
  signal?: AbortSignal,
): Promise<Trades> {
  const [there, zenex, own] = await Promise.all([
    atNoether(network, guard, signal),
    atZenex(network, guard, signal),
    pocket ? inPocket(network, pocket, signal) : undefined,
  ])
  return {
    open: [...(there?.open ?? []), ...(zenex?.open ?? []), ...(own?.open ?? [])].sort(
      (a, b) => (b.since ?? 0) - (a.since ?? 0),
    ),
    ...(there?.paused && { paused: there.paused }),
    ...(zenex?.paused && { zenex: zenex.paused }),
    ...(zenex?.waiting.length && { waiting: zenex.waiting }),
    halted: there?.halted ?? [],
    hourly: there?.hourly ?? {},
    ...(own && { made: own.made }),
    // Three answers at once. What they did in a later block than the oldest of them isn't in all three.
    block: Math.min(...[there, zenex, own].flatMap((x) => (x ? [x.block] : []))),
  }
}

/**
 * Everything about long and short that runs beside the front, in the collector's program: who has one open, how each
 * one ended, and which one is close to its end. Whoever sets a stop expects it to work while they sleep, so what it
 * brought is sent home from here, and our own contract is told when its price is there.
 */
import { scValToNative } from '@stellar/stellar-sdk'
import { coinContract, connect, guardCalls, readGuard, type Stellar } from '@stillmine/core/chain'
import { address, symbol } from '@stillmine/core/chain/value'
import {
  GUARD_CODES,
  NETWORKS,
  type NetworkId,
  NO_HOME,
  NOETHER,
  POCKETS,
  TRADE,
  type TradeCoin,
  ZENEX,
} from '@stillmine/core/config'
import {
  byItself,
  type Ended,
  type Open,
  pocketOf,
  pricesNow,
  readTrades,
  wayLeft,
} from '@stillmine/core/trade'
import { following } from '../following.ts'
import { log } from '../log.ts'
import type { writer } from '../market/store.ts'
import type { Acts } from '../runner/account.ts'
import { onceEach, why } from '../runner/once.ts'
import { endedIn, filledIn } from './ended.ts'
import { ourPockets } from './pockets.ts'

type Files = ReturnType<typeof writer>
export type TradeNews = { network: NetworkId; owner: string } & (
  | { kind: 'ended'; ended: Ended }
  /** `last`: in the last quarter of its way, and not only past the middle. */
  | { kind: 'near'; id: string; on: TradeCoin; long: boolean; ends: string; last: boolean }
)

/** What the market says when something happened to somebody's trade. Who it belongs to is always said second. */
const NAMES = [
  ...['position_opened', 'collateral_added', 'order_placed', 'position_closed', 'position_reduced'],
  ...['position_liquidated', 'position_partial_liq', 'adl_executed'],
]
const ENDS = /^(position_(closed|reduced|liquidated|partial_liq)|adl_executed)$/
/** And what Zenex says, each with who, which order and which way. Theirs are read again after every one of them. */
const FILLS = ['open_fill', 'increase_fill', 'decrease_fill', 'close_fill']
/** These name one thing less: an ending without an order, and an order that isn't filled yet. */
const SHORTER = ['liquidation', 'create_order', 'cancel_order']
const ENDS_THERE = /^((decrease|close)_fill|liquidation)$/
const DAY = 86_400
/** Stellar forgets after a week, so that's how far back it looks when it starts. */
const SINCE = 6 * DAY
/** Seconds between two looks at Stellar, with a trade open and without, and between two at the prices. */
const [SOON, SELDOM, PRICES] = [5, 15, 15]
/** Seconds until what a trade says is read again without being asked to. */
const STALE = 600
/** Older than this it isn't news. */
const HOUR = 3_600
/** How much of the way is left at each word of warning, and where the next fall is told anew. */
const [MIDDLE, SAFE] = [0.5, 0.6]
/** Filters take so many names each. */
const EACH = 5
/** Addresses we remember about. */
const MOST = 20_000

const now = () => Date.now() / 1_000
interface Theirs {
  owner: string
  code: string
}
interface Heard {
  /** It may have ended one, so the transaction itself is read. */
  ends?: typeof endedIn
  guard: string
  hash: string
}

export function runTrades(p: { files: Files; house: (network: NetworkId) => Acts | undefined }) {
  const all = (Object.keys({ ...NOETHER, ...ZENEX }) as NetworkId[]).map((id) =>
    watch(connect(NETWORKS[id]), p.files, p.house(id)),
  )
  return {
    /** When the slowest of them last knew everything. */
    get at() {
      return Math.min(...all.map((a) => a.at()))
    },
  }
}

export function watch(
  stellar: Stellar,
  files: Files,
  us?: Acts,
  say = (m: TradeNews) =>
    void (process.connected && process.send?.(m, undefined, undefined, () => undefined)),
) {
  const { network } = stellar
  const id = network.id
  const [its, zenex] = [NOETHER[id], ZENEX[id]]
  const once = onceEach('trades-late', id)

  // ---- Whose it is -----------------------------------------------------------------------------------------------------
  const guards = new Map<string, Theirs | undefined>()
  /** Nothing when it isn't one of our wallets. Anybody trades there. */
  async function whose(guard: string): Promise<Theirs | undefined> {
    if (guards.has(guard)) return guards.get(guard)
    const g = guard.startsWith('C') ? await readGuard(stellar, guard) : undefined
    const theirs = g?.owner && GUARD_CODES.includes(g.code) ? { owner: g.owner, code: g.code } : undefined
    if (guards.size > MOST) guards.clear()
    guards.set(guard, theirs)
    return theirs
  }

  // ---- What's open -----------------------------------------------------------------------------------------------------
  const open = new Map<string, { owner: string; trades: Open[]; at: number }>()
  const warned = new Map<string, number>()
  for (const t of files.openTrades(id)) {
    open.set(t.guard, { owner: t.owner, trades: [], at: 0 })
    warned.set(`${t.guard} ${t.by} ${t.id}`, t.warned)
  }
  /** Read from Stellar and never added up from what was heard, so nothing missed or heard twice can leave it wrong. */
  async function refresh(guard: string, owner: string) {
    const pocket = POCKETS[id] && pocketOf(network, { owner, guard })
    const { open: trades } = await readTrades(network, { guard, ...(pocket && { pocket }) })
    for (const t of trades) files.openTrade(id, { guard, owner, by: t.by, id: t.id })
    for (const t of files.openTrades(id)) {
      if (t.guard !== guard || trades.some((o) => o.by === t.by && o.id === t.id)) continue
      files.shutTrade(id, t)
      warned.delete(`${guard} ${t.by} ${t.id}`)
    }
    if (trades.length) open.set(guard, { owner, trades, at: now() })
    else open.delete(guard)
    return trades
  }

  // ---- How it ended ----------------------------------------------------------------------------------------------------
  /** Guards somebody else may have paid. What lies there comes home without its owner having to do anything. */
  const lies = new Set(files.closedSince(id, now() - 7 * DAY))
  function ended(guard: string, owner: string, e: Ended) {
    if (!files.endTrade(id, guard, e)) return
    log('trade-ended', { network: id, by: e.by, on: e.on, why: e.why })
    // Zenex pays a moment after it was asked, so also what they closed themselves lies there first.
    if (e.by === 'zenex') lies.add(guard)
    if (!byItself(e)) return
    if (e.by === 'noether') lies.add(guard)
    if (now() - e.at < HOUR) say({ kind: 'ended', network: id, owner, ended: e })
  }
  async function bringHome(guard: string) {
    const theirs = await whose(guard)
    const coins = new Set([its, zenex].flatMap((m) => (m ? [m.coin] : [])))
    for (const coin of us && theirs && !NO_HOME.includes(theirs.code) ? coins : []) {
      const dollar = coinContract(coin, network.passphrase)
      const balance = { contract: dollar, function: 'balance', args: [address(guard)], inside: [] }
      if (us && (await us.ask<bigint>(balance)) > 0n) {
        const { hash } = await us.call(guardCalls(guard).home(dollar))
        log('trade-home', { network: id, hash })
      }
    }
    lies.delete(guard)
  }

  const zenexSays =
    zenex &&
    following<Heard>(stellar, {
      filters: [
        { names: FILLS, more: 3 },
        { names: SHORTER, more: 2 },
      ].map(({ names, more }) => ({
        ...{ type: 'contract' as const, contractIds: [zenex.market] },
        topics: names.map((n) => [symbol(n).toXdr('base64'), ...Array<string>(more).fill('*')]),
      })),
      since: SINCE,
      means: (e) => {
        const [name, guard] = e.topic.slice(0, 2).map((x) => scValToNative(x as never) as string)
        const its = { guard: String(guard), hash: e.txHash }
        return [{ ...its, ...(ENDS_THERE.test(String(name)) && { ends: filledIn }) }]
      },
    })
  const events =
    its &&
    following<Heard>(stellar, {
      filters: Array.from({ length: Math.ceil(NAMES.length / EACH) }, (_, i) => ({
        ...{ type: 'contract' as const, contractIds: [its.market] },
        topics: NAMES.slice(i * EACH, (i + 1) * EACH).map((n) => [symbol(n).toXdr('base64')]),
      })),
      since: SINCE,
      means: (e) => {
        const [name, said] = [scValToNative(e.topic[0] as never), scValToNative(e.value)] as [
          string,
          unknown[],
        ]
        const its = { guard: String(said[1]), hash: e.txHash }
        return [{ ...its, ...(ENDS.test(name) && { ends: endedIn }) }]
      },
    })
  const pockets = ourPockets(stellar, { whose, us })
  /** Heard, and not looked at yet. One that can't be read now stays, with everything after it. */
  let todo: Heard[] = []
  /** Whose trades have to be read again. They stay until that worked. */
  const touched = new Map<string, string>()
  async function hearThem() {
    for (const says of [events, zenexSays]) if (says) todo.push(...(await says.next()).list)
    while (todo.length) {
      const h = todo[0] as Heard
      const theirs = await whose(h.guard)
      if (theirs) {
        if (h.ends && !files.knowsEnd(id, h.guard, h.hash)) {
          const t = await stellar.ask((s) => s.getTransaction(h.hash))
          if (t.status === 'SUCCESS')
            for (const e of h.ends(network, t, h.hash, h.guard)) ended(h.guard, theirs.owner, e)
        }
        touched.set(h.guard, theirs.owner)
      }
      todo = todo.slice(1)
    }
  }
  async function hearOurs() {
    for (const e of (await pockets?.next()) ?? []) {
      if (e.ended) ended(e.guard, e.owner, e.ended)
      touched.set(e.guard, e.owner)
    }
  }
  async function reread() {
    for (const [guard, { owner, at }] of open) if (now() - at > STALE) touched.set(guard, owner)
    for (const [guard, owner] of touched) {
      touched.delete(guard)
      try {
        await refresh(guard, owner)
      } catch (e) {
        touched.set(guard, owner)
        throw e
      }
    }
  }

  // ---- Close to its end ------------------------------------------------------------------------------------------------
  const levelOf = (t: Open, price?: bigint) => {
    const left = price === undefined || t.stop ? undefined : wayLeft(t, price)
    return left === undefined ? undefined : { left, level: left <= TRADE.near ? 2 : left <= MIDDLE ? 1 : 0 }
  }
  async function warn() {
    if (![...open.values()].some((o) => o.trades.some((t) => t.ends && !t.stop))) return
    const prices = await pricesNow(AbortSignal.timeout(10_000))
    for (const [guard, { owner, trades }] of open)
      for (const t of trades) {
        const key = `${guard} ${t.by} ${t.id}`
        const [is, was] = [levelOf(t, prices[t.on]), warned.get(key) ?? 0]
        const set = (level: number) => {
          warned.set(key, level)
          files.warnTrade(id, { guard, by: t.by, id: t.id }, level)
        }
        if (!is || is.level <= was) {
          if (is && was && is.left > SAFE) set(0)
          continue
        }
        // They may have added money or set a stop since it was read.
        const same = (await refresh(guard, owner)).find((o) => o.by === t.by && o.id === t.id)
        const still = same && levelOf(same, prices[t.on])
        if (!same?.ends || !still || still.level <= was) continue
        set(still.level)
        const { on, long, ends } = same
        say({
          ...{ kind: 'near', network: id, owner, id: t.id, on, long, ends: String(ends) },
          last: still.level === 2,
        })
      }
  }

  let at = 0
  const every = (seconds: () => number, name: string, work: () => Promise<void>) => {
    const go = async () => {
      try {
        await work()
      } catch (e) {
        log('trades-unread', { network: id, what: name, why: why(e) })
      }
      setTimeout(go, seconds() * 1_000)
    }
    void go()
  }
  const pace = () => (open.size ? SOON : SELDOM)
  every(pace, 'events', async () => {
    await hearThem()
    at = Date.now()
    for (const guard of lies) void once(`home ${guard}`, () => bringHome(guard))
  })
  // A loop of its own: the first time it looks through a week of everybody's contracts, and no stop waits for that.
  if (pockets) every(pace, 'pockets', hearOurs)
  every(() => 1, 'read', reread)
  every(() => PRICES, 'near', warn)
  if (pockets)
    every(
      () => SOON,
      'press',
      () => pockets.press(open),
    )
  return { at: () => at }
}

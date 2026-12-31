/** How every surface asks for and keeps what it read. Plain settings, so core doesn't need the screen library. */

import { type Network, type NetworkId, TIME } from '../config/index.ts'
import { hasAny } from '../earn/check.ts'
import type { Pool } from '../earn/read.ts'
import { hasOwnServers, placeOf } from '../reach.ts'
import type { OurServer } from '../server/index.ts'
import { newerHistory } from './arrivals.ts'
import { behindLink } from './helpers.ts'
import { type History, type Home, readHistory, readHome, readMoney } from './home.ts'
import { type Account, get, newer, ReadError, readAccount } from './index.ts'
import { readMoves } from './moves.ts'
import { pocketOn } from './pocket.ts'
import { type Point, readChart, readWorth, realCoin, type Span } from './price.ts'
import { asTheirs, type Row } from './rows.ts'
import { type Source, sure, sureMoney } from './sure.ts'

/** Change this when the shape of a saved answer changes. Old ones are then dropped, not misread. */
export const SAVED_SHAPE = '10'

export const QUERY_DEFAULTS = {
  queries: {
    staleTime: TIME.block,
    // Saved answers never expire: after a month away, the last known balance still shows at once, with its time.
    gcTime: Number.POSITIVE_INFINITY,
    refetchInterval: TIME.refresh,
    // "Refused" won't change by asking again. A busy or missing network might.
    retry: (n: number, e: Error) => n < 3 && !(e instanceof ReadError && e.problem === 'refused'),
  },
}

/** One name for every saved answer: network, address, thing. Nothing is ever shared between networks. */
export const accountQuery = (network: NetworkId, address: string) => ({
  queryKey: [network, address, 'account'] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => readAccount(placeOf(network), address, signal),
  enabled: address.length > 0,
  structuralSharing: (before: unknown, now: unknown) => newer(before as Account | undefined, now as Account),
})

/** How far this device's clock is ahead of Stellar's, give or take a block. A wrong one makes new money look old. */
async function aheadOf(place: Network, signal?: AbortSignal): Promise<number> {
  try {
    const top = (await (await get(place.horizon, signal)).json()) as {
      history_latest_ledger_closed_at?: string
    }
    return Date.now() - Date.parse(top.history_latest_ledger_closed_at ?? '') || 0
  } catch {
    return 0
  }
}
/** A history that Stellar gave us itself. Nothing in it is anyone's word, so every payment counts as having landed. */
const shownBy = (h: History, ahead: number): History => ({
  ...h,
  rows: h.rows.map((r) => ({ ...r, landed: r.at + ahead })),
})
/** A server doesn't know which guard is theirs, so whether a swap was their own is said here. */
const whose = (network: NetworkId, owner: string, h: History, guard?: string): History => {
  const pocket = guard && pocketOn(network, { owner, guard })
  return { ...h, rows: asTheirs(h.rows, guard, pocket) }
}
/** Far enough back for somebody who asked for money, and was paid by hundreds of others before they looked. */
const FAR = 20
/** What happened since then, from Stellar itself. For when the newest page doesn't reach back that far. */
export async function shownSince(
  network: NetworkId,
  address: string,
  since: number,
  signal?: AbortSignal,
): Promise<Row[]> {
  const place = placeOf(network)
  const ahead = await aheadOf(place, signal)
  const rows: Row[] = []
  let before: string | undefined
  for (let n = 0; n < FAR; n++) {
    const page = shownBy(await readHistory(place, address, before, signal), ahead)
    rows.push(...page.rows)
    before = page.more
    if (!before || (rows.at(-1)?.landed ?? 0) < since) break
  }
  return rows
}

/** Only what was true at its block. */
const accountIn = ({ prices: _, history: __, trouble: ___, leftovers: ____, read: _____, ...a }: Home) => a
/** The query library's own memory, as far as Home needs it. */
interface Memory {
  getQueryData(key: readonly unknown[]): unknown
  setQueryData(key: readonly unknown[], value: unknown): unknown
}
/**
 * Home's one question, and it's answered in two parts: the money as soon as it's known, then all of it with the history.
 * Our server's answer comes first; without it, the wallet reads Stellar itself. Someone with a server of their own asks
 * that one, and ours hears nothing. When ours says there's more money than we knew, Stellar is asked before it's shown.
 */
const NOBODYS: Omit<Home, 'address'> = {
  ...{ block: 0, opened: false, coins: [], prices: {}, oldKey: false, things: 0, offered: '0', memo: false },
}
export const homeQuery = (server: OurServer, network: NetworkId, address: string, guard?: string) => ({
  queryKey: [network, address, 'home'] as const,
  queryFn: async ({ signal, client }: { signal: AbortSignal; client: Memory }): Promise<Home> => {
    // Nobody's yet. Somebody was sent a coin's page, and looks at it before they have a wallet.
    if (!address) return { ...NOBODYS, address }
    const place = placeOf(network)
    const key = [network, address, 'home']
    const known = () => client.getQueryData(key) as Home | undefined
    /**
     * Laid over what's known: the history, and what only the whole answer tells, stay as they were until it comes. So
     * does when it was read, or money that came in between would be old news by the time its row is here.
     */
    const show = (money: Home) => {
      const had = known()
      if (!signal.aborted)
        client.setQueryData(key, { ...had, ...money, read: had?.history ? had.read : Date.now() })
    }
    const alone = async () => {
      const money = readMoney(place, address, signal)
      money.then(show).catch(() => undefined)
      const [all, ahead] = await Promise.all([
        readHome(place, address, signal, money),
        aheadOf(place, signal),
      ])
      return theirs({ ...all, history: all.history && shownBy(all.history, ahead) })
    }
    const theirs = (h: Home): Home =>
      h.history ? { ...h, history: whose(network, address, h.history, guard) } : h
    if (hasOwnServers(network)) return alone()
    const before = known()
    const read = () => readAccount(place, address, signal)
    // Asked at the same time when there's nothing to compare with, so the first look doesn't take longer.
    let early = before ? undefined : read().catch(() => undefined)
    const stellar: Source = {
      account: async () => {
        const first = await early
        early = undefined
        return first ?? read()
      },
      came: async (since) => (await import('./came.ts')).cameSince(place, address, since),
      record: () => readHistory(place, address, undefined, signal),
      behind: (link) => behindLink(place, link, signal),
    }
    const from = before?.block ?? 0
    /** Once Stellar is read directly, nothing of ours comes over it anymore. */
    let ours = true
    const shown = server
      .money(network, address, from, signal)
      .then(async (money) => {
        const checked = await sureMoney(before, money, stellar)
        if (ours) show(checked)
      })
      .catch(() => undefined)
    let now: Home
    try {
      now = theirs(await server.home(network, address, from, signal))
    } catch (e) {
      if (signal.aborted) throw e
      ours = false
      return alone()
    }
    // The money has been held against Stellar by then, so that isn't done twice.
    await shown
    const whole = { ...(await sure(known(), now, stellar)), read: Date.now() }
    const money = known()
    // What Stellar said itself can be a block ahead of it. The rest of the answer still counts.
    return money && money.block > whole.block && whole.block >= from
      ? { ...whole, ...accountIn(money), prices: money.prices }
      : whole
  },
  structuralSharing: (before: unknown, now: unknown) => {
    const [a, b] = [before as Home | undefined, now as Home]
    // A history that couldn't be read this time doesn't wipe the one we have.
    const history = a?.address === b.address ? newerHistory(a.history, b.history, Date.now()) : b.history
    return newer(a, { ...b, history })
  },
})

/**
 * The pool and the vaults, and what this wallet has there, from Stellar itself. It's part of what they have, so Home asks for it too.
 * Asked again and again only for somebody with money in it. `near`: they're looking at the pool itself.
 */
export const poolQuery = (network: NetworkId, address: string, guard: string, near?: boolean) => ({
  queryKey: [network, address, 'pool'] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) =>
    (await import('../earn/vaults.ts')).readLent(placeOf(network), guard, signal),
  staleTime: ({ state }: { state: { data?: Pool } }) => (near || hasAny(state.data) ? TIME.block : TIME.pool),
  refetchInterval: ({ state }: { state: { data?: Pool } }) =>
    near || hasAny(state.data) ? TIME.refresh : (false as const),
  // What was done a moment ago is shown at once, and an answer from before that doesn't undo it.
  structuralSharing: (before: unknown, now: unknown) => {
    const [a, b] = [before as Pool | undefined, now as Pool]
    return a && a.block > b.block ? a : b
  },
})

/**
 * The one list of every coin, stock and rate. It's the same for everybody, so asking for it says nothing about whoever
 * asks. Without our server the last one stays, and says when it's from.
 */
export const marketQuery = (server: OurServer) => ({
  queryKey: ['market'] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => server.market(signal),
  ...{ staleTime: TIME.market, refetchInterval: TIME.market },
})

/** What each place brings that money can lie at. The same for everybody too, and it changes by the day. */
export const waysQuery = (server: OurServer) => ({
  queryKey: ['ways'] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => server.ways(signal),
  ...{ staleTime: TIME.pool, refetchInterval: false as const },
})

/** Our server's answer is shared by everyone who asks. Without it, or with a server of their own, straight from the market. */
const shared = <T>(network: NetworkId, ours: () => Promise<T>, alone: () => Promise<T>) =>
  hasOwnServers(network) ? alone() : ours().catch(alone)
/** A coin's line. Empty when nobody trades it. */
export const chartOf = (
  server: OurServer,
  network: NetworkId,
  coin: string,
  span: Span,
  signal?: AbortSignal,
) => {
  const real = realCoin(network, coin)
  if (!real) return Promise.resolve<Point[]>([])
  return shared(
    network,
    () => server.chart(network, coin, span, signal),
    () => readChart(real, span, signal),
  )
}
/**
 * What moved here and when, for the line of the whole balance. `last`: the newest thing they know of. The answer says
 * which one it was asked with, so whoever shows it knows when there's more.
 */
export const movesQuery = (server: OurServer, network: NetworkId, address: string, last?: string) => ({
  queryKey: [network, address, 'moves'] as const,
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const moves = await shared(
      network,
      () => server.moves(network, address, last, signal),
      () => readMoves(placeOf(network), address, signal),
    )
    return { ...moves, last }
  },
  // What's past stays as it was.
  staleTime: Number.POSITIVE_INFINITY,
  refetchInterval: false as const,
})
/** What one coin was worth on that day, in dollars. */
export const worthOn = (server: OurServer, network: NetworkId, coin: string, at: number) => {
  const real = realCoin(network, coin)
  if (!real) return Promise.resolve(undefined)
  return shared(
    network,
    () => server.worth(network, coin, at),
    () => readWorth(real, at),
  )
}

/** Older pages of the history, after the one Home brought. */
export const olderHistory = (
  server: OurServer,
  network: NetworkId,
  address: string,
  before?: string,
  signal?: AbortSignal,
  guard?: string,
) =>
  (hasOwnServers(network)
    ? readHistory(placeOf(network), address, before, signal)
    : server
        .history(network, address, before, signal)
        .catch(() => readHistory(placeOf(network), address, before, signal))
  ).then((h) => whose(network, address, h, guard))

/** Everything back to a day, page after page, for a file. `tell` hears how far it is. */
export async function historySince(
  server: OurServer,
  network: NetworkId,
  address: string,
  since: number,
  tell: (rows: number) => void,
  guard?: string,
  signal?: AbortSignal,
): Promise<History['rows']> {
  const rows: History['rows'] = []
  let before: string | undefined
  do {
    const page = await olderHistory(server, network, address, before, signal, guard)
    rows.push(...page.rows)
    before = page.more
    tell(rows.length)
  } while (before && (rows.at(-1)?.at ?? 0) >= since && !signal?.aborted)
  return rows.filter((r) => r.at >= since)
}

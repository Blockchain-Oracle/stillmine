/**
 * Money coming in, told by comparing two looks at the same wallet. It doesn't matter whether our live line, a refresh
 * or a morning after brought the second look: a payment is new exactly once.
 */
import { BRIDGE, type OtherId, ROUNDS } from '../config/index.ts'
import { fromUnits, toUnits } from '../money.ts'
import type { LiveMessage } from '../server/index.ts'
import type { History, Home } from './home.ts'
import type { Row } from './rows.ts'

/** Payments seen together land together, so the words and the number always agree. */
export interface Arrival {
  hashes: string[]
  coin: string
  code: string
  /** Exact decimal text. */
  amount: string
  from: string
  /** Dollars from another network. Without `id` it's one we don't know. */
  across?: { id?: OtherId }
  /** This money opened the wallet. */
  first?: boolean
}

/** From an address that was theirs all along, or that they emptied into this wallet themselves. */
const isOwn = (r: Row, own?: ReadonlySet<string>) =>
  !!own && (own.has(r.who ?? '') || own.has(r.link?.address ?? ''))

/** One transaction can bring several coins. */
export const paymentId = (r: Row) => `${r.hash} ${r.coin?.id ?? ''}`
export const cameIn = (r: Row) => r.kind === 'received' || r.kind === 'opened'

/**
 * One for each coin. Nothing when either history couldn't be read: better no news than old news. `since`: only what
 * landed after this. A payment that somebody kept from us for hours isn't the one a customer just made. `own`: addresses
 * whose money was theirs all along, like the one-time address a payment to an exchange goes through.
 */
export function arrivals(
  before: Home | undefined,
  now: Home,
  since = 0,
  own?: ReadonlySet<string>,
): Arrival[] {
  if (!before?.history || !now.history || before.address !== now.address) return []
  const known = new Set(before.history.rows.flatMap((r) => (r.unsure ? [] : [paymentId(r)])))
  const by = new Map<string, Arrival>()
  for (const r of now.history.rows) {
    if (!cameIn(r) || !r.coin || !r.amount || toUnits(r.amount) === 0n || known.has(paymentId(r))) continue
    if (r.unsure || (r.landed !== undefined && r.landed < since) || isOwn(r, own)) continue
    const had = by.get(r.coin.id)
    by.set(r.coin.id, {
      hashes: [...new Set([...(had?.hashes ?? []), r.hash])],
      coin: r.coin.id,
      code: r.coin.code,
      amount: had ? fromUnits(toUnits(had.amount) + toUnits(r.amount)) : r.amount,
      from: r.who ?? r.across?.who ?? '',
      ...(r.across && { across: { ...(r.across.id && { id: r.across.id }) } }),
      ...((had?.first || r.kind === 'opened') && { first: true }),
    })
  }
  return [...by.values()]
}

/**
 * Money that landed after `at`, newest first. For somebody who asked for some and comes back later: it's read from the
 * history, so it doesn't matter whether this page was open when it came. Only what Stellar has shown counts.
 */
export function cameSince(rows: readonly Row[], at: number, own?: ReadonlySet<string>): Row[] {
  const by = new Map<string, Row>()
  for (const r of rows) {
    if (!cameIn(r) || !r.coin || !r.amount || isOwn(r, own)) continue
    if (r.unsure || r.landed === undefined || r.landed < at) continue
    // One transaction can pay in two parts. The live line has them as one, so the history does too.
    const had = by.get(paymentId(r))
    const units = toUnits(r.amount) + toUnits(had?.amount ?? '0')
    by.set(paymentId(r), { ...(had ?? r), amount: fromUnits(units) })
  }
  return [...by.values()]
}

/** Marks a row our live line told us about, until Stellar's own history has it. */
const LIVE = 'live-'
/** By then the history has it, or it was never there. */
const LIVE_FOR = 60_000

/** Shows a payment in the moment we hear of it, without waiting for the next answer. */
export function withReceived(
  h: Home,
  m: Extract<LiveMessage, { type: 'received' }>,
  now: number,
  /** When Stellar says it landed, by this device's clock. */
  landed?: number,
): Home {
  const has = h.history?.rows.find((r) => r.hash === m.hash && r.coin?.id === m.coin)
  if (has && !has.unsure) return h
  const amount = fromUnits(BigInt(m.units))
  const row: Row = {
    id: `${LIVE}${m.hash}-${m.coin}`,
    hash: m.hash,
    at: now,
    // A round says how it went by itself, and which one it was the history says a moment later.
    kind: m.from === ROUNDS[m.network]?.at ? 'paid-out' : 'received',
    coin: { id: m.coin, code: m.coin === 'native' ? 'XLM' : (m.coin.split(':')[0] ?? m.coin) },
    amount,
    // The bridge only hands it over. Which network it's from, the history says a moment later.
    ...(m.from === BRIDGE[m.network].gives ? { across: { who: '' } } : { who: m.from }),
    ...(landed !== undefined && { landed }),
  }
  return {
    ...h,
    // An answer from that block or a later one already counts this money.
    ...(m.block > h.block && {
      block: m.block,
      coins: h.coins.map((c) =>
        c.id === m.coin ? { ...c, amount: fromUnits(toUnits(c.amount) + BigInt(m.units)) } : c,
      ),
    }),
    ...(h.history && { history: { ...h.history, rows: [row, ...h.history.rows.filter((r) => r !== has)] } }),
  }
}

/** The history runs a second behind the balance, so what the live line told us stays until it catches up. */
export function newerHistory(
  before: History | undefined,
  now: History | undefined,
  clock: number,
): History | undefined {
  if (!now) return before && { ...before, behind: true }
  if (!before) return now
  const has = new Set(now.rows.map((r) => r.hash))
  const early = before.rows.filter(
    (r) => r.id.startsWith(LIVE) && !has.has(r.hash) && clock - r.at < LIVE_FOR,
  )
  return early.length ? { ...now, rows: [...early, ...now.rows] } : now
}

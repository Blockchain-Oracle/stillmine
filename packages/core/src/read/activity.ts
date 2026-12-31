/** One list from two places: what this device is doing, and what Stellar's public history says happened. */

import type { Action } from '../flow/action.ts'
import { goesIn, isRunning, oneTimeOf } from '../flow/action.ts'
import { locale as here } from '../say.ts'
import { cameIn } from './arrivals.ts'
import type { History } from './home.ts'
import type { Price } from './price.ts'
import type { Row } from './rows.ts'

export type Item =
  | { from: 'here'; id: string; at: number; action: Action }
  /** `stranger`: worth nothing, from somebody they don't know. */
  | { from: 'stellar'; id: string; at: number; row: Row; stranger?: boolean }

export interface Activity {
  now: Item[]
  /** Newest first: today, yesterday, the days of the last week, then under the month it happened in. */
  months: { name: string; items: Item[] }[]
  /** Payments too small to be worth anything, from people they don't know. */
  tiny: number
}

/** The pages someone has read so far. New rows come in on top, and nothing they scrolled past goes missing. */
export type Pages = Pick<History, 'rows' | 'more'>
export function joined(kept: Pages | undefined, first: Pages): Pages {
  const ids = new Set(first.rows.map((r) => r.id))
  // Nothing in common: so much happened that there's a gap between them, and a gap can't be shown.
  if (!kept?.rows.some((r) => ids.has(r.id))) return first
  const told = new Set(first.rows.map((r) => r.hash))
  const older = kept.rows.filter((r) => !ids.has(r.id) && !(r.id.startsWith('live-') && told.has(r.hash)))
  return { rows: [...first.rows, ...older], ...(kept.more && { more: kept.more }) }
}

/** Less than a cent. */
const TINY = 0.01
/**
 * A crumb from a stranger. People get robbed by them: the sender's address looks like a friend's, and waits in the
 * history to be copied. A collectible nobody asked for is the same thing. `known`: everyone they've paid or saved.
 */
export function isTiny(r: Row, prices: Record<string, Price>, known: ReadonlySet<string>): boolean {
  if (r.item) return r.kind === 'received' && !!r.item.strange
  const usd = r.coin && prices[r.coin.id]?.usd
  return (
    r.kind === 'received' &&
    // They opened that link themselves.
    !r.link &&
    (r.across ? !known.has(r.across.who) : !!r.who && !known.has(r.who)) &&
    usd !== undefined &&
    Number(r.amount ?? 0) * usd < TINY
  )
}

export interface Shown {
  now: number
  /** Only these: what they're looking for, or one coin's on its own page. `find.ts` has the tests for it. */
  only?: ((i: Item) => boolean) | undefined
  prices?: Record<string, Price>
  /** Who they've paid or saved. Together with `prices`, tiny payments from anyone else are counted, not listed. */
  known?: ReadonlySet<string>
  /** This wallet's own guard. Its part of a change isn't an app they used. */
  guard?: string
  /** They asked to see those too, so they're listed, and marked. */
  strangers?: boolean
  locale?: string
}

/** From opening the address to locking it again. It takes twenty seconds, and is over by itself after a few minutes. */
const OPENED = 300_000
/**
 * Taking a coin opens the address for a moment, and Stellar tells that in four lines: opened, a deposit, the coin, and
 * locked again. To a person it's one thing, so the coin's line stands for all of it. `rows`: newest first. An address
 * that was opened and not locked again keeps every line.
 */
export function folded(rows: readonly Row[]): Row[] {
  const hidden = new Set<Row>()
  rows.forEach((lock, n) => {
    if (lock.kind !== 'protected' || !lock.again) return
    const steps: Row[] = []
    for (const r of rows.slice(n + 1)) {
      if (lock.at - r.at > OPENED || !PARTS.includes(r.kind)) break
      steps.push(r)
    }
    const opens = steps.filter((r) => r.kind === 'security').length
    if (opens !== 1 || !steps.some((r) => COINS.includes(r.kind))) return
    for (const r of [lock, ...steps.filter((r) => !COINS.includes(r.kind))]) hidden.add(r)
  })
  return rows.filter((r) => !hidden.has(r))
}
const COINS: readonly Row['kind'][] = ['coin-added', 'coin-gone']
const PARTS: readonly Row['kind'][] = [...COINS, 'deposit', 'security']

export function activity(actions: readonly Action[], rows: readonly Row[], how: number | Shown): Activity {
  const {
    now,
    only,
    prices,
    known,
    guard,
    strangers,
    locale = here(),
  } = typeof how === 'number' ? { now: how } : how
  const told = new Set(rows.map((r) => r.hash))
  // Once Stellar's own list has it, our copy steps aside. Halfway through, ours knows more.
  const mine = actions.filter((a) => !a.end?.hash || !told.has(a.end.hash))
  const ours = new Set(mine.flatMap((a) => a.mid?.hash ?? []))
  const back = oneTimeOf(actions)
  // Whoever looks for something finds every step.
  const seen = (only ? rows : folded(rows)).filter(
    (r) =>
      !ours.has(r.hash) &&
      !(cameIn(r) && (back.has(r.who ?? '') || (guard && r.who === guard))) &&
      !(r.kind === 'app' && r.who && r.who === guard),
  )
  const small = prices && known ? new Set(seen.filter((r) => isTiny(r, prices, known))) : undefined
  const item = (row: Row, stranger?: boolean): Item => {
    const { id, at } = row
    return { from: 'stellar', id, at, row, ...(stranger && { stranger }) }
  }
  const items: Item[] = [
    ...mine.filter((a) => !isRunning(a)).map((a): Item => ({ from: 'here', id: a.id, at: a.at, action: a })),
    ...seen.filter((r) => strangers || !small?.has(r)).map((r) => item(r, small?.has(r))),
  ]
    .filter(only ?? (() => true))
    .sort((a, b) => b.at - a.at)
  const nameOf = days(now, locale)
  const months: Activity['months'] = []
  for (const i of items) {
    const name = nameOf(i.at)
    if (months.at(-1)?.name !== name) months.push({ name, items: [] })
    months.at(-1)?.items.push(i)
  }
  return {
    now: mine
      .filter(isRunning)
      .map((a): Item => ({ from: 'here', id: a.id, at: a.at, action: a }))
      .filter(only ?? (() => true)),
    months,
    tiny: [...(small ?? [])].filter((r) => !only || only(item(r, true))).length,
  }
}

/** Days ago that still go by the day's own name. A week ago it would be the same name as today's. */
const NAMED = 6
/** From here on a heading names the day, and the lines under it only say the hour. */
export const weekOf = (now: number) => {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d.setDate(d.getDate() - NAMED)
}
/** Today, Yesterday, Thursday, then the month. Its year only when it's another one. */
function days(now: number, locale: string) {
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  const before = new Date(midnight - 1).setHours(0, 0, 0, 0)
  const week = weekOf(now)
  const year = new Date(now).getFullYear()
  const word = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const big = (t: string) => t.charAt(0).toLocaleUpperCase(locale) + t.slice(1)
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' })
  const near = new Intl.DateTimeFormat(locale, { month: 'long' })
  const far = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' })
  return (at: number) =>
    at >= midnight
      ? big(word.format(0, 'day'))
      : at >= before
        ? big(word.format(-1, 'day'))
        : at >= week
          ? big(weekday.format(at))
          : big((new Date(at).getFullYear() === year ? near : far).format(at))
}

/** One line for each, as a spreadsheet reads it. Text that starts like a formula is made plain text. */
export function asFile(rows: readonly Row[]): string {
  const cell = (v: string | number | undefined) => {
    const t = String(v ?? '')
    const safe = /^[=+\-@\t\r]/.test(t) && !/^-?[\d.]+$/.test(t) ? `'${t}` : t
    return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
  }
  const head = ['Date', 'What', 'Amount', 'Coin', 'Coin made by', 'With', 'Memo', 'Record']
  // What a swap took has a line of its own, so the amounts add up.
  const all = rows.flatMap((r) => (r.gave ? [r, { ...r, ...r.gave, amount: `-${r.gave.amount}` }] : [r]))
  const lines = all.map((r) => [
    ...[new Date(r.at).toISOString(), r.does ?? r.kind],
    (r.kind === 'sent' || (r.does && goesIn(r.does))) && r.amount ? `-${r.amount}` : r.amount,
    r.item ? (r.item.name ?? r.item.number) : r.coin?.code,
    ...[r.item?.collection ?? r.coin?.id.split(':')[1], r.across?.who ?? r.who, r.memo?.value, r.hash],
  ])
  return [head, ...lines].map((l) => l.map(cell).join(',')).join('\r\n')
}

/** Finding something in what happened: with whom, which coin, which month, what kind, or a word of it. And what it comes to. */

import { type Action, gave, goesIn, paidIn, paidTo, spent } from '../flow/action.ts'
import { fromUnits, toUnits } from '../money.ts'
import type { Item } from './activity.ts'
import { cameIn } from './arrivals.ts'
import type { Row } from './rows.ts'

export const KINDS = ['sent', 'received', 'swaps', 'trades', 'rounds', 'earn', 'security'] as const
export type Kind = (typeof KINDS)[number]
const SWAPS: readonly Row['kind'][] = ['swapped', 'offer', 'offer-ended', 'pool']
const rowKind = (r: Row): Kind =>
  cameIn(r) || r.kind === 'picked-up'
    ? 'received'
    : r.kind === 'sent' || r.kind === 'left'
      ? 'sent'
      : SWAPS.includes(r.kind)
        ? 'swaps'
        : r.kind === 'earn'
          ? 'earn'
          : r.kind === 'bet' || r.kind === 'paid-out'
            ? 'rounds'
            : r.kind === 'trade' || r.kind === 'trade-back'
              ? 'trades'
              : 'security'
const ACTIONS: Record<Action['what']['kind'], Kind> = {
  ...({
    swap: 'swaps',
    earn: 'earn',
    bet: 'rounds',
    trade: 'trades',
    send: 'sent',
    give: 'sent',
    out: 'sent',
  } as const),
}
export const kindIn = (i: Item): Kind => (i.from === 'stellar' ? rowKind(i.row) : ACTIONS[i.action.what.kind])

type Coin = { id: string; code: string }
/** Every coin it moved, so a swap stands on the pages of both. */
export const coinsIn = (i: Item): Coin[] => {
  if (i.from === 'stellar') return [i.row.coin, i.row.gave?.coin].filter((c) => !!c)
  const { what: w } = i.action
  if (w.kind === 'give') return []
  const other = w.kind === 'swap' ? w.into : w.kind === 'earn' ? (w.down ?? w.pays)?.coin : undefined
  return other ? [w.coin, other] : [w.coin]
}

/** The address on the other side, when there's a person there. A link's own address is nobody's, and neither is an app's. */
export function whoIn(i: Item): string | undefined {
  if (i.from === 'here') {
    const { what: w } = i.action
    return w.kind === 'out' || (w.kind === 'send' && w.link) ? undefined : paidTo(w) || undefined
  }
  const { row: r } = i
  if (r.across || (!cameIn(r) && (r.link || r.kind !== 'sent'))) return undefined
  return r.who
}

/** As a month is written in a date: `2026-12`. By this device's clock, like every date it shows. */
export const monthOf = (at: number) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
/** Its first moment. */
export const startOf = (month: string) => {
  const [y = 0, m = 1] = month.split('-').map(Number)
  return new Date(y, m - 1).getTime()
}

/** What they're looking for. All of it has to fit. */
export interface Look {
  who?: string
  coin?: string
  kind?: Kind
  month?: string
  words?: string
}
export type Part = Exclude<keyof Look, 'words'>

/** `é` is found by an `e`, and a capital by a small letter. */
export const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const isNumber = (w: string) => /^[\d.,]+$/.test(w)

/** Everything about it that can be typed. Numbers are found from their first digit, so "5" doesn't find 0.0005. */
function textIn(i: Item): (string | undefined)[] {
  const codes = coinsIn(i).map((c) => c.code)
  if (i.from === 'here') {
    const { what: w } = i.action
    const memo = w.kind === 'send' ? w.memo?.value : undefined
    const item = w.kind === 'give' ? w.item : undefined
    const amounts =
      w.kind === 'swap'
        ? [fromUnits(gave(w, i.action.end))]
        : 'amount' in w && BigInt(w.amount) > 0n
          ? [fromUnits(BigInt(w.amount))]
          : []
    return [...codes, ...amounts, memo, item?.name, item?.number]
  }
  const { row: r } = i
  return [
    ...[...codes, r.amount, r.gave?.amount],
    // What a stranger wrote isn't searched either: it's there to be found.
    ...(i.stranger ? [] : [r.memo?.value, r.item?.name, r.item?.number]),
  ]
}

/** Its addresses and its own number. Any two letters are in one of those, so only a longer part of it counts. */
const PART = 4
const idsIn = (i: Item): (string | undefined)[] =>
  i.from === 'here'
    ? [paidTo(i.action.what), i.action.end?.hash]
    : [i.row.who, i.row.across?.who, i.row.through, i.row.hash]

/** `says`: what the screen calls it, so a name finds it and so does the word on its line. */
export function fits(look: Look, says: (i: Item) => (string | undefined)[] = () => []) {
  const { who, coin, kind, month } = look
  const words = plain(look.words ?? '')
    .split(/\s+/)
    .filter(Boolean)
  return (i: Item): boolean => {
    if (who && whoIn(i) !== who) return false
    if (coin && !coinsIn(i).some((c) => c.id === coin)) return false
    if (kind && kindIn(i) !== kind) return false
    if (month && monthOf(i.at) !== month) return false
    if (!words.length) return true
    const all = [...textIn(i), ...says(i)].flatMap((x) => (x ? [plain(x)] : []))
    const ids = idsIn(i).flatMap((x) => (x ? [plain(x)] : []))
    return words.every(
      (w) =>
        all.some((x) => (isNumber(w) ? x.startsWith(w) : x.includes(w))) ||
        (w.length >= PART && ids.some((x) => x.includes(w))),
    )
  }
}

/** What there is to pick from, the most used first. With `left`, what would still find something beside the other picks. */
export interface Choices {
  who: string[]
  coin: Coin[]
  kind: Kind[]
  /** Newest first. */
  month: string[]
}
export function choices(items: readonly Item[]): Choices {
  const [who, coin] = [new Map<string, number>(), new Map<string, { is: Coin; n: number }>()]
  const [kind, month] = [new Set<Kind>(), new Set<string>()]
  for (const i of items) {
    const w = whoIn(i)
    if (w) who.set(w, (who.get(w) ?? 0) + 1)
    for (const is of coinsIn(i)) coin.set(is.id, { is, n: (coin.get(is.id)?.n ?? 0) + 1 })
    kind.add(kindIn(i))
    month.add(monthOf(i.at))
  }
  return {
    who: [...who].sort((a, b) => b[1] - a[1]).map(([w]) => w),
    coin: [...coin.values()].sort((a, b) => b.n - a.n).map((c) => c.is),
    kind: KINDS.filter((k) => kind.has(k)),
    month: [...month].sort().reverse(),
  }
}

interface Move {
  coin: Coin
  /** Smallest units. What came back is taken off what went. */
  came?: bigint
  went?: bigint
}
const units = (amount?: string) => (amount ? toUnits(amount) : 0n)
const CAME: readonly Row['kind'][] = ['picked-up', 'paid-out', 'trade-back', 'swapped', 'earn']
function rowMoves(r: Row): Move[] {
  // Not told by Stellar itself, or not over yet: it isn't counted before it's true.
  if (r.unsure || r.halfway || r.item || !r.coin || !r.amount) return []
  const [coin, amount] = [r.coin, units(r.amount)]
  const gave = r.gave ? [{ coin: r.gave.coin, went: units(r.gave.amount) }] : []
  if (r.kind === 'back') return [{ coin, went: -amount }]
  if (r.kind === 'sent' || r.kind === 'bet' || r.kind === 'trade' || (r.does && goesIn(r.does)))
    return [{ coin, went: amount }, ...gave]
  const came = cameIn(r) || CAME.includes(r.kind)
  return came ? [{ coin, came: amount }, ...gave] : []
}
function myMoves(a: Action): Move[] {
  const { what: w } = a
  if (a.state !== 'done' || a.back || w.kind === 'give') return []
  if (w.kind === 'swap')
    return [
      { coin: w.into, came: BigInt(a.end?.got ?? w.gets) },
      { coin: w.coin, went: gave(w, a.end) },
    ]
  if (w.kind === 'bet') return [{ coin: w.coin, went: spent(w, a.end) }]
  if (w.kind === 'trade') {
    if (w.does === 'set') return []
    if (w.does === 'close') return [{ coin: w.coin, came: BigInt(a.end?.got ?? w.amount) }]
    return [{ coin: w.coin, went: spent(w, a.end) }]
  }
  if (w.kind !== 'earn') return [{ coin: w.coin, went: BigInt(w.amount) }]
  const down = w.down ? [{ coin: w.down.coin, went: BigInt(w.down.amount) }] : []
  const { coin, units } = paidIn(w, a.end)
  return [goesIn(w.does) ? { coin, went: units } : { coin, came: units }, ...down]
}

export interface Sum {
  coin: Coin
  came: bigint
  went: bigint
}
/** What it all comes to, coin by coin. Never in dollars: every day had another price. `coin`: only that one. */
export function totals(items: readonly Item[], coin?: string): Sum[] {
  const sums = new Map<string, Sum & { n: number }>()
  for (const i of items)
    for (const m of i.from === 'here' ? myMoves(i.action) : rowMoves(i.row)) {
      if (coin && m.coin.id !== coin) continue
      const s = sums.get(m.coin.id) ?? { coin: m.coin, came: 0n, went: 0n, n: 0 }
      sums.set(m.coin.id, {
        ...s,
        ...{ came: s.came + (m.came ?? 0n), went: s.went + (m.went ?? 0n), n: s.n + 1 },
      })
    }
  return [...sums.values()].sort((a, b) => b.n - a.n).map(({ n: _, ...s }) => s)
}

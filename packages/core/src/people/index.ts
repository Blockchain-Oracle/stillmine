/** Who somebody pays: people they've paid before, people they saved, and an address that only looks like one of those. */
import { accountOf, isAddress, isContract, isMany } from '../address.ts'
import type { NetworkId } from '../config/index.ts'
import type { Memo } from '../flow/action.ts'
import type { Row } from '../read/rows.ts'

export interface Person {
  network: NetworkId
  name: string
  address: string
  memo?: Memo
  /** The name they were looked up by, such as `ada*example.com`. Asked again each time, in case it moved. */
  star?: string
  /** Milliseconds. */
  at: number
}

export interface Recent {
  address: string
  memo?: Memo
  at: number
}

/**
 * Money of theirs really went to `who`. The only thing that makes an address one they know: anyone can send them a
 * speck, a stranger's collection can announce that they sent it to whoever it likes, and a link is taken by whoever has it.
 */
export const isPaid = (r: Row): r is Row & { who: string } =>
  r.kind === 'sent' && !!r.who && !r.item && !r.halfway && !r.link && Number(r.amount ?? 1) > 0

const RECENT = 8
export function recentPeople(rows: readonly Row[], me: string): Recent[] {
  const by = new Map<string, Recent>()
  for (const r of rows) {
    if (!isPaid(r) || r.who === me || by.has(r.who)) continue
    by.set(r.who, { address: r.who, at: r.at, ...(r.memo && { memo: r.memo }) })
    if (by.size === RECENT) break
  }
  return [...by.values()]
}

export const isPayable = (text: string) => isAddress(text) || isMany(text) || isContract(text)

/** Letters somebody checks when they compare two addresses. Two that share these by chance: one in a billion. */
const START = 3
const END = 3
// The first letter is always the same one, so it says nothing.
const alike = (a: string, b: string) =>
  a.slice(1, 1 + START) === b.slice(1, 1 + START) && a.slice(-END) === b.slice(-END)
/** `address` isn't any of `known`, but reads like one: how somebody gets tricked into paying a thief. */
export function looksLike(address: string, known: Iterable<string>): string | undefined {
  const mine = accountOf(address)
  let found: string | undefined
  for (const k of known) {
    const other = accountOf(k)
    if (other === mine) return undefined
    // As they're written too: the last letters of an M… address come from its number, and anyone can pick that.
    if (alike(other, mine) || alike(k, address)) found ??= k
  }
  return found
}

/** Two addresses in the same groups of four, and which groups differ. */
export function compared(a: string, b: string): { a: string; b: string; same: boolean }[] {
  const groups = (t: string) => t.match(/.{1,4}/g) ?? []
  const [x, y] = [groups(a), groups(b)]
  return Array.from({ length: Math.max(x.length, y.length) }, (_, i) => ({
    a: x[i] ?? '',
    b: y[i] ?? '',
    same: x[i] === y[i],
  }))
}

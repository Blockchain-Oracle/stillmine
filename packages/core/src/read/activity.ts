/** One list from two places: what this device is doing, and what Stellar's public history says happened. */
import type { Action } from '../flow/action.ts'
import { isRunning } from '../flow/action.ts'
import type { Row } from './rows.ts'

export type Item =
  | { from: 'here'; id: string; at: number; action: Action }
  | { from: 'stellar'; id: string; at: number; row: Row }

export interface Activity {
  now: Item[]
  /** Newest first, under the month it happened in. */
  months: { name: string; items: Item[] }[]
}

const month = (at: number, thisYear: number) => {
  const d = new Date(at)
  return d.toLocaleDateString(undefined, {
    month: 'long',
    ...(d.getFullYear() !== thisYear && { year: 'numeric' }),
  })
}

export function activity(actions: readonly Action[], rows: readonly Row[], now: number): Activity {
  const told = new Set(rows.map((r) => r.hash))
  // Once Stellar's own list has it, our copy steps aside.
  const mine = actions.filter((a) => !a.end?.hash || !told.has(a.end.hash))
  const items: Item[] = [
    ...mine.filter((a) => !isRunning(a)).map((a): Item => ({ from: 'here', id: a.id, at: a.at, action: a })),
    ...rows.map((r): Item => ({ from: 'stellar', id: r.id, at: r.at, row: r })),
  ].sort((a, b) => b.at - a.at)
  const months: Activity['months'] = []
  const year = new Date(now).getFullYear()
  for (const i of items) {
    const name = month(i.at, year)
    if (months.at(-1)?.name !== name) months.push({ name, items: [] })
    months.at(-1)?.items.push(i)
  }
  return {
    now: mine.filter(isRunning).map((a) => ({ from: 'here', id: a.id, at: a.at, action: a })),
    months,
  }
}

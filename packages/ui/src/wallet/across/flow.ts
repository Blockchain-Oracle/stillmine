/**
 * Dollars being brought over, while it's written. The way in to a wallet in this browser can't be saved, so a reload
 * starts again from which wallet it is. Nothing is lost by that: it's kept only until their wallet has sent it. One on a
 * phone is a number, and that stays: a phone throws our page away while they're in their wallet.
 */
import type { OtherId, Shows } from '@stillmine/core/config'
import { useSyncExternalStore } from 'react'
import type { Their } from './here.ts'

export interface Flow {
  their?: Their
  /** The networks it can send from, and its address on each. */
  at?: Shows
  from?: OtherId
  amount: string
  /** What our server knows it by. Another try of the same one keeps it, so it's never two. */
  id: string
  /** Our server is asking for it, on a phone. What the page said then. */
  asked?: { quick: boolean; twice: boolean }
}
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
const clean = (): Flow => ({ amount: '', id: newId() })

let now: { of: string; is: Flow } = { of: '', is: clean() }
const watchers = new Set<() => void>()
const NAME = 'stillmine-bringing'
/** As long as this tab lives, and nowhere else. */
function saved(of: string): Flow | undefined {
  try {
    const was = JSON.parse(sessionStorage.getItem(NAME) ?? 'null')
    return was?.of === of && was.is.their?.phone ? was.is : undefined
  } catch {
    return undefined
  }
}
const read = (of: string) => {
  if (now.of !== of) now = { of, is: saved(of) ?? clean() }
  return now.is
}
export const isAlike = (a?: Shows, b?: Shows) => JSON.stringify(a) === JSON.stringify(b)
/** No change: a clean page. */
export function writeFlow(of: string, change?: Partial<Flow>) {
  const had = read(of)
  const other =
    change &&
    (('at' in change && !isAlike(change.at, had.at)) || ('from' in change && change.from !== had.from))
  now = { of, is: change ? { ...had, ...change, ...(other && { id: newId() }) } : clean() }
  try {
    if (now.is.their?.phone) sessionStorage.setItem(NAME, JSON.stringify(now))
    else sessionStorage.removeItem(NAME)
  } catch {
    // Then it's only here for as long as the page is.
  }
  for (const w of watchers) w()
}
const watch = (tell: () => void) => {
  watchers.add(tell)
  return () => watchers.delete(tell)
}
export const useFlow = (of: string) => useSyncExternalStore(watch, () => read(of))

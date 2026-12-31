/**
 * The price an alert is being set at. The graph, the handle on it and the tray under it all hold on to this one, so the
 * page itself isn't drawn again with every step of a finger. Everything in it is in the money they chose.
 */
import { inReach, tidy } from '@stillmine/core/alerts'
import { useState, useSyncExternalStore } from 'react'
import type { Pins } from './drawing.ts'

export interface Aim {
  to: number
  /** What it costs today. */
  now: number
  /** What they typed, for as long as that's where the price comes from. */
  text?: string
  /** A finger has it, so the graph stays as it is. */
  held?: boolean
}
interface Told<T> {
  get: () => T | undefined
  set: (to: T | undefined) => void
  watch: (f: () => void) => () => void
}
export type Aiming = Told<Aim>
/** The prices of a trade of theirs. One of them can be pulled the same way. */
export type Pinning = Told<Pins>

function tell<T>(): Told<T> {
  let is: T | undefined
  const all = new Set<() => void>()
  return {
    get: () => is,
    set(to) {
      is = to
      for (const f of all) f()
    },
    watch(f) {
      all.add(f)
      return () => void all.delete(f)
    },
  }
}
export const useAiming = () => useState(tell<Aim>)[0]
export const usePinning = () => useState(tell<Pins>)[0]
export const useAim = <T>(of: Told<T>) => useSyncExternalStore(of.watch, of.get)
/** Where no price is ever chosen, and where nothing is open. */
export const NO_AIM = tell<Aim>()
export const NO_PINS = tell<Pins>()

/** Moved to about there, by hand or by a button. */
export const moveTo = (of: Aiming, to: number, held = false) => {
  const is = of.get()
  if (is) of.set({ now: is.now, to: tidy(inReach(is.now, to)), held })
}
/** One press of an arrow key, and of the keys for a whole page, as a part of today's price. */
const KEYS: Record<string, number> = {
  ...{ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 },
}
const STEP = 0.005
/** `false`: that key isn't one of ours. */
export function pressAim(of: Aiming, key: string) {
  const [is, by] = [of.get(), KEYS[key]]
  if (!is || !by) return false
  // A step smaller than the price is written with would go nowhere.
  const to = is.to + is.now * STEP * by
  moveTo(of, tidy(to) === is.to ? is.to + is.now * STEP * by * 2 : to)
  return true
}

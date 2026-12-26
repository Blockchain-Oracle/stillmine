/** What the phone on our front page shows at each moment. The same moment always looks the same. */
import { useEffect, useState } from 'react'

export interface Moment {
  /** Milliseconds after it began. */
  at: number
  page: 'home' | 'amount' | 'check' | 'doing' | 'done'
  /** The light is on. */
  lit: boolean
  /** Its old key is off. */
  off?: boolean
  /** Digits typed so far, and the one that's being pressed. */
  typed: number
  hit?: boolean
  /** The main button is being pressed. */
  down?: boolean
  /** Steps that are over. */
  steps?: number
}

/** The old key goes off, and the light follows. */
export const HERO: Moment[] = [
  { at: 0, page: 'home', lit: false, off: false, typed: 0 },
  { at: 1_850, page: 'home', lit: false, off: true, typed: 0 },
  { at: 2_300, page: 'home', lit: true, off: true, typed: 0 },
]

/** How long each of the three steps is drawn. Really they take about seven seconds together. */
export const STEP = 900
/** An amount typed, read once more, sent and there. */
export function act(digits: number): Moment[] {
  const on = { lit: true, typed: digits }
  const typing = Array.from({ length: digits }, (_, i) => [
    { at: 700 + i * 240, page: 'amount', lit: true, typed: i + 1, hit: true } as const,
    { at: 880 + i * 240, page: 'amount', lit: true, typed: i + 1 } as const,
  ]).flat()
  const read = 1_300 + digits * 240
  const sent = read + 2_400
  return [
    { at: 0, page: 'amount', lit: true, typed: 0 },
    ...typing,
    { ...on, at: read - 180, page: 'amount', down: true },
    { ...on, at: read, page: 'check' },
    { ...on, at: sent - 180, page: 'check', down: true },
    ...[0, 1, 2, 3].map((steps) => ({ ...on, at: sent + steps * STEP, page: 'doing', steps }) as const),
    { ...on, at: sent + 3 * STEP + 400, page: 'done' },
  ]
}

/** `run` starts it again. `over`: straight to how it ends, for whoever saw it before or asked for less movement. */
export function useMoment(all: Moment[], run: string, over: boolean): Moment {
  const [now, setNow] = useState({ run, i: 0 })
  useEffect(() => {
    if (over) return
    const waits = all.map((m, i) => setTimeout(() => setNow({ run, i }), m.at))
    return () => waits.forEach(clearTimeout)
  }, [all, run, over])
  const i = over ? all.length - 1 : now.run === run ? now.i : 0
  return all[i] as Moment
}

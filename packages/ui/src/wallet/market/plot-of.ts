/** Gives the drawing what the page knows. The website's plot and the phone's both use it, so they show the same. */
import type { Step } from '@stillmine/core/market/facts'
import type { Bar, Point } from '@stillmine/core/market/look'
import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react'
import type { Aiming, Pinning } from './aim.ts'
import {
  type Dot,
  type Graph,
  makeGraph,
  type Pull,
  type Ring,
  type Seen,
  type Stage,
  type Study,
} from './drawing.ts'

export interface PlotProps {
  kind: 'line' | 'bars'
  /** In the money they chose. */
  line: { points: readonly Point[]; of: string } | undefined
  bars: { list: Bar[]; step: Step } | undefined
  /** What they asked for isn't here yet. */
  waits: boolean
  steady: boolean
  studies: readonly Study[]
  dots: readonly Dot[]
  /** Prices they wait for. */
  rings: readonly Ring[]
  /** The one they're choosing. It moves many times a second, so it's looked at here and not handed down. */
  aim: Aiming
  /** The prices of a trade of theirs. */
  pins: Pinning
  onPin: (to: Pull) => void
  price: (n: number, digits?: number) => string
  bare: (n: number, digits?: number) => string
  moment: Stage['moment']
  time: Stage['time']
  onSeen: (seen: Seen | undefined) => void
  onBack: (yes: boolean) => void
  /** They're near the oldest one. */
  onOlder: () => void
}
/** Fewer candles than this before the first one in sight, and older ones are asked for. */
const NEAR = 60

/** `size`: how large it is, kept up to date by whoever draws it. */
export function useGraph(
  p: PlotProps,
  screen: () => Pick<Stage, 'pen' | 'coarse' | 'inks' | 'still' | 'soon' | 'put' | 'tap'> | undefined,
): RefObject<Graph | undefined> {
  const graph = useRef<Graph>(undefined)
  const now = useRef(p)
  now.current = p
  // biome-ignore lint/correctness/useExhaustiveDependencies: there's one graph for as long as there's a page
  useLayoutEffect(() => {
    const on = screen()
    if (!on) return
    // Writing a number the way their country does takes longer than drawing it, and it's the same ones every time.
    const written = new Map<string, string>()
    const once = (key: string, say: () => string) => {
      const is = written.get(key) ?? say()
      if (written.size > 400) written.clear()
      written.set(key, is)
      return is
    }
    const g = makeGraph({
      ...on,
      says: (seen) => now.current.onSeen(seen),
      back: (() => {
        let was = false
        return (yes: boolean) => {
          if (g.left < NEAR) now.current.onOlder()
          if (yes !== was) now.current.onBack(yes)
          was = yes
        }
      })(),
      price: (n) => once(`p${n}`, () => now.current.price(n)),
      plain: (n, digits) => once(`b${n} ${digits}`, () => now.current.bare(n, digits)),
      moment: (at, step) => now.current.moment(at, step),
      time: (at, long) => once(`t${at} ${long}`, () => now.current.time(at, long)),
    })
    graph.current = g
    return () => {
      g.stop()
      graph.current = undefined
    }
  }, [])

  const { line, bars, kind, waits, steady, studies, dots, rings, aim, pins } = p
  const drawn = useRef<string>(undefined)
  useEffect(() => graph.current?.steady(steady), [steady])
  useEffect(() => {
    if (!line) return
    graph.current?.line(line.points, drawn.current === line.of)
    drawn.current = line.of
  }, [line])
  useEffect(() => {
    if (bars) graph.current?.bars(bars.list, bars.step)
  }, [bars])
  useEffect(() => graph.current?.kind(kind), [kind])
  useEffect(() => graph.current?.waits(waits), [waits])
  useEffect(() => graph.current?.studies(studies), [studies])
  useEffect(() => graph.current?.dots(dots), [dots])
  useEffect(() => graph.current?.rings(rings), [rings])
  useEffect(() => {
    const look = () => {
      const is = aim.get()
      graph.current?.aim(is?.to, is?.now, is?.held)
    }
    look()
    return aim.watch(look)
  }, [aim])
  useEffect(() => {
    const look = () => graph.current?.pins(pins.get())
    look()
    return pins.watch(look)
  }, [pins])
  return graph
}

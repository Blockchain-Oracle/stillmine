/** What's drawn by hand on a round's page asks of whoever holds the paper. The website and the phone each hold their own. */
import type { RefObject } from 'react'
import type { Inks as Colours, Pen } from '../market/drawing.ts'

export type Inks = Colours & { fill: string; ghost: string; good: string; bad: string }
export interface Board {
  pen: Pen
  /** Fewer threads and fewer drawings a second, where every one of them costs more. */
  coarse: boolean
  /** Everything stands still. */
  still: boolean
  inks: () => Inks
  soon: (draw: (at: number) => void) => void
  /** Moves something that lies on it, `x` pixels to the right. */
  put: (what: string, to: { x: number; shows: number }) => void
  tap: () => void
}
export interface Drawing {
  size(wide: number, high: number): void
  recolour(): void
  /** A finger or the mouse is there. `moved`: pressed, and it's going along by now. */
  over(x: number, y: number, how: { pressed: boolean; mouse: boolean; moved: boolean }): void
  gone(): void
  press?(x: number, y: number): void
  /** An arrow key. */
  step?(way: -1 | 1): void
  /** Escape. Whether there was something to leave. */
  quits?(): boolean
  stop(): void
}
export interface BoardOf<T extends Drawing> {
  className: string
  /** Once, when there's paper. */
  make: (on: Board) => T
  /** What was made, for the page to tell it things. */
  at: RefObject<T | undefined>
  /** What it's a picture of, and what somebody who can't see it hears. Without a name it's only for the eye. */
  label?: string
  says?: string
  /** Things that lie on it, each with a class of its own. */
  parts?: readonly string[]
}

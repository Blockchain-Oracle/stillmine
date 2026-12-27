/** What the screens' own code reaches for: something that happened, and an element to act on. */
import { createContext } from 'react'

/** Sends what's typed, as the button at the end of it would. */
export const Form = createContext<{ send: () => void } | undefined>(undefined)
/** Pressing a field's name is pressing the field, and it's read as that field's name. */
export const Label = createContext<{ press?: () => void; says?: string } | undefined>(undefined)

/** What a screen's own code gets for something that happened. Enough of the web's for what it asks. */
export const event = (more?: object) => {
  const e = {
    stopped: false,
    preventDefault() {
      e.stopped = true
    },
    stopPropagation: () => undefined,
    ...more,
  }
  return e
}

/**
 * One press at a time. A phone that was busy for a moment hands over several at once, and each has to find the page as
 * the one before it left it, as in a browser. Otherwise "1.5" is typed as "15", and a button pressed twice does its
 * work twice. `press`: looks up what to do only when its turn has come.
 */
export function inTurn(press: () => void) {
  if (busy) return void waiting.push(press)
  busy = true
  // By then the page is drawn again.
  setTimeout(() => {
    busy = false
    const next = waiting.shift()
    if (next) inTurn(next)
  })
  press()
}
const waiting: (() => void)[] = []
let busy = false

/** Something that acts on an element: brings a field's keyboard, or puts a page back where it was read. */
export interface Handle {
  focus(): void
  blur(): void
  select(): void
  scrollTo(x: number, y: number): void
  scrollIntoView(): void
  /** Nobody looks around from here: what would be found isn't kept. */
  closest(): undefined
}
export const handle = (more: Partial<Handle> = {}): Handle => ({
  ...{ focus: () => undefined, blur: () => undefined, select: () => undefined, scrollTo: () => undefined },
  ...{ scrollIntoView: () => undefined, closest: () => undefined },
  ...more,
})
export function give(ref: unknown, to: unknown) {
  if (typeof ref === 'function') ref(to)
  else if (ref) (ref as { current: unknown }).current = to
}

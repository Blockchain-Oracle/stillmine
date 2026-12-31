/**
 * How one page becomes the next. A browser holds a picture of the old one over the new one and moves that. Here the phone
 * does the same for a round, which goes into the plus and comes out of it. A picture between two pages just changes.
 */
import { requireOptionalNativeModule } from 'expo'
import { isStill } from '../../draw/moves.tsx'

interface Glass {
  /** From here on they see the page as it is now, whatever changes behind it. `false`: this phone gave no picture. */
  hold(): Promise<boolean>
  go(x: number, y: number, small: number, out: boolean): Promise<void>
  drop(): Promise<void>
}
const glass = requireOptionalNativeModule<Glass>('StillmineThrough')

export const travels = (change: () => void) => change()
export const travelsBack = (back: () => void) => back()

/** What's left of the page when it's in the plus. */
const SMALL = 24
const middle = () => {
  const r = document.querySelector<HTMLElement>('.wl-plus')?.getBoundingClientRect()
  return r?.width ? ([r.left + r.width / 2, r.top + r.height / 2] as const) : undefined
}
/** The next page is drawn, and the phone has put it on screen. */
const drawn = () => new Promise<void>((is) => requestAnimationFrame(() => requestAnimationFrame(() => is())))

async function through(out: boolean, change: () => void) {
  const before = middle()
  const held = !isStill() && !!glass && (await glass.hold().catch(() => false))
  change()
  if (!held || !glass) return
  await drawn()
  const at = out ? before : middle()
  await (at ? glass.go(...at, SMALL, out) : glass.drop())
}
export const intoPlus = (back: () => void) => void through(false, back)
export const outOfPlus = (go: () => void) => void through(true, go)

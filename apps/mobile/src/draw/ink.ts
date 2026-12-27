/** The look's own colours and letters, for what a phone draws by hand. */
import { use } from 'react'
import { Room, useHere } from './page.tsx'
import { color, named } from './values.ts'

/** What stands here is written in these, and `ink('--on')` is that name's colour. */
export function useInk() {
  const { node } = useHere()
  const screen = use(Room)
  const { vars, letters } = node.drawn
  const around = { screen, vars, em: letters.size, line: letters.size, color: letters.color }
  const ink = (name: string) => color(named(`var(${name})`, vars) ?? '', around) ?? 'transparent'
  return { ink, letters, right: letters.way === 'rtl' }
}
export const seeThrough = (rgba: string) => rgba.replace(/[\d.]+\)$/, '0)')

/** What CSS calls `linear()`: so far at each moment, with straight lines between. */
export const through =
  (...stops: [at: number, far: number][]) =>
  (n: number) => {
    const i = Math.max(
      1,
      stops.findIndex(([at]) => at >= n),
    )
    const [[a, from], [b, to]] = [stops[i - 1] ?? [0, 0], stops[i] ?? [1, 1]]
    return b > a ? from + ((to - from) * (n - a)) / (b - a) : to
  }

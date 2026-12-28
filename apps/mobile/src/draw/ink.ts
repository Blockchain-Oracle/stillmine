/** The look's own colours and letters, for what a phone draws by hand. */
import { use } from 'react'
import { Room, useHere } from './page.tsx'
import { draw, stand } from './style.ts'
import { color, named } from './values.ts'

/** What stands here is written in these, and `ink('--on')` is that name's colour. */
export function useInk() {
  const { node } = useHere()
  const screen = use(Room)
  const { vars, letters } = node.drawn
  const around = { screen, vars, em: letters.size, line: letters.size, color: letters.color }
  const ink = (name: string) => color(named(`var(${name})`, vars) ?? '', around) ?? 'transparent'
  /** How a line drawn here by hand would look, going by its name in the look. */
  const shape = (tag: string, className: string) => {
    const { ink: own, box } = draw(stand({ tag, props: { className } }, node), screen)
    const stroke = `${own.stroke ?? letters.color}`
    return { stroke, wide: Number(own.strokeWidth ?? 1), opacity: Number(box.opacity ?? 1) }
  }
  /** The letters and the box of something the look has a name for, where this stands. */
  const as = (tag: string, className: string) => draw(stand({ tag, props: { className } }, node), screen)
  return { ink, shape, as, letters, right: letters.way === 'rtl' }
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

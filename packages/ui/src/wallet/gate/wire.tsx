/** One line of our ring on a page, as a round wire. Its layers are drawn again on every frame, past React. */
import { LAYERS, type Rgb, tube, WHITE } from './wires.ts'

export type Wire = (SVGPathElement | null)[]

export const Wired = ({ to, end, strokes }: { to: Wire; end: 'round' | 'butt'; strokes?: string[] }) =>
  Array.from({ length: LAYERS }, (_, k) => (
    <path
      // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
      key={k}
      ref={(el) => {
        to[k] = el
      }}
      strokeLinecap={end}
      stroke={strokes?.[k]}
    />
  ))

/** `line`: the same for every layer, or what each of them draws. Without a colour it keeps the page's. */
export function put(wire: Wire, line: string | ((layer: number) => string), thick: number, colour?: Rgb) {
  tube(thick, colour ?? WHITE).forEach(({ stroke, strokeWidth, transform, isSeen }, k) => {
    const el = wire[k]
    if (!el) return
    el.setAttribute('d', colour && !isSeen ? '' : typeof line === 'string' ? line : line(k))
    el.setAttribute('stroke-width', strokeWidth)
    el.setAttribute('transform', transform)
    if (colour) el.setAttribute('stroke', stroke)
  })
}

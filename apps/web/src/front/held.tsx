/** What Get Stillmine shows: a code for their phone, held by our two lines, or the wallet in a window. */
import { t } from '@lingui/core/macro'
import { WEB } from '@stillmine/core/config/links'
import { cells } from '@stillmine/ui/cells'
import type { Shown } from './head.tsx'
import { Chip } from './marks.tsx'
import { Pic } from './pic.tsx'
import web from './pics/home-web.webp'
import webDark from './pics/home-web-dark.webp'
import pop from './pics/pop-yellow.webp'
import popDark from './pics/pop-yellow-dark.webp'

const [SIZE, OFF, WAVE] = [264, 21, 6.5]
type Point = [x: number, y: number]

/** Round a square with round corners, `out` from its edge. */
function round(points: number, out: (u: number) => number): Point[] {
  const [w, r] = [SIZE - OFF * 2, 34]
  const flat = w - 2 * r
  const bend = (Math.PI / 2) * r
  const parts = [flat / 2, bend, flat, bend, flat, bend, flat, bend, flat / 2]
  const whole = parts.reduce((a, b) => a + b, 0)
  return Array.from({ length: points }, (_, i) => {
    let left = (i / points) * whole
    let at = 0
    while (at < 8 && left > (parts[at] as number)) left -= parts[at++] as number
    const turn = (Math.PI / 2) * (at >> 1) + (at % 2 ? left / r : 0)
    const [cos, sin, far, h] = [Math.cos(turn), Math.sin(turn), r + out(i / points), flat / 2]
    const middles: Point[] = [
      [h, left],
      [h, h],
      [h - left, h],
      [-h, h],
      [-h, h - left],
      [-h, -h],
      [left - h, -h],
      [h, -h],
      [h, left - h],
    ]
    const [x, y] = middles[at] as Point
    return [SIZE / 2 + x + far * cos, SIZE / 2 + y + far * sin]
  })
}
const drawn = (all: Point[]) =>
  all.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

/** Two lines, over and under each other as in our mark. */
const [TIMES, EACH] = [22, 24]
const ALL = TIMES * EACH
const [ONE, TWO] = [1, -1].map((way) =>
  round(ALL, (u) => way * WAVE * Math.cos(u * Math.PI * 2 * TIMES)),
) as [Point[], Point[]]
/** They meet twice in every wave. Every other time, the second one goes over. */
const OVER = Array.from({ length: TIMES }, (_, i) =>
  drawn(Array.from({ length: 9 }, (_, k) => TWO[(i * EACH + EACH / 4 - 4 + k + ALL) % ALL] as Point)),
).join('')

const { path, size } = cells(WEB, 3.5)
const WIDE = 158

export default function Held({ at }: { at: Shown }) {
  const window = at === 'web' || at === 'chrome'
  return (
    <div className="gs-tile">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={t`A code that opens Stillmine on your phone`}
      >
        <g fill="none" strokeWidth="6.4" strokeLinejoin="round">
          <path className="gs-b" d={`${drawn(TWO)}Z`} />
          <path className="gs-a" d={`${drawn(ONE)}Z`} />
          <path className="gs-b" d={OVER} />
        </g>
        <svg
          x={(SIZE - WIDE) / 2}
          y={(SIZE - WIDE) / 2}
          width={WIDE}
          height={WIDE}
          viewBox={`0 0 ${size} ${size}`}
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          <path fill="#111110" d={path} />
        </svg>
        <Chip x={113} y={113} width={38} />
      </svg>
      <span className="gs-mid" data-logo="apple" />
      <span className="gs-mid" data-logo="android" />
      <div className="gs-win" aria-hidden="true" data-here={window || undefined}>
        <i />
        <i />
        <i />
        <Pic of={[web, webDark]} className="gs-web" />
        <Pic of={[pop, popDark]} className="gs-pop" />
      </div>
    </div>
  )
}

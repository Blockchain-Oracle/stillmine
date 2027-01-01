/** Our two lines: tied round the money, down beside the clock to the address, and from there to its secret key. */
import { Check } from '@stillmine/ui/icons/few'
import { drawn, type Point } from '@stillmine/ui/wires'
import { useLayoutEffect, useRef, useState } from 'react'

/** Where a way is, and which side is out from there. */
type Way = (u: number) => readonly [x: number, y: number, outX: number, outY: number]

/** A way through these points, each corner a right angle with this radius. `shut`: it ends where it began. */
function along(points: Point[], r: number, shut = false): [Way, far: number] {
  const many = points.length
  const at = (i: number) => points[(i + many) % many] as Point
  const to = ([ax, ay]: Point, [bx, by]: Point): Point => {
    const far = Math.hypot(bx - ax, by - ay) || 1
    return [(bx - ax) / far, (by - ay) / far]
  }
  const parts: [long: number, Way][] = []
  for (let i = 0; i < (shut ? many : many - 1); i++) {
    const [a, b] = [at(i), at(i + 1)]
    const [dx, dy] = to(a, b)
    const [from, end] = [shut || i > 0 ? r : 0, shut || i < many - 2 ? r : 0]
    const long = Math.max(0, Math.hypot(b[0] - a[0], b[1] - a[1]) - from - end)
    parts.push([long, (t) => [a[0] + dx * (from + t), a[1] + dy * (from + t), dy, -dx]])
    if (!end) continue
    const [nx, ny] = to(b, at(i + 2))
    const [cx, cy] = [b[0] + (nx - dx) * r, b[1] + (ny - dy) * r]
    parts.push([
      (Math.PI * r) / 2,
      (t) => {
        const [c, s] = [Math.cos(t / r), Math.sin(t / r)]
        return [cx + (dx * s - nx * c) * r, cy + (dy * s - ny * c) * r, dy * c + ny * s, -(dx * c + nx * s)]
      },
    ])
  }
  const far = parts.reduce((sum, [long]) => sum + long, 0)
  const way: Way = (u) => {
    let t = Math.min(1, Math.max(0, u)) * far
    for (const [long, where] of parts) {
      if (t <= long) return where(t)
      t -= long
    }
    const [long, where] = parts[parts.length - 1] as [number, Way]
    return where(long)
  }
  return [way, far]
}
/** Three lines, one over the other: the second line, the first, and the second again where it comes on top. */
function woven([way, far]: [Way, number], long: number, deep: number, [a, b] = [0, 1]): string[] {
  const waves = Math.max(2, Math.round((far * (b - a)) / long / 2) * 2)
  const line = (side: 1 | -1, from = 0, to = 1) => {
    const many = Math.max(8, Math.round(24 * waves * (to - from)))
    return drawn(
      Array.from({ length: many + 1 }, (_, i): Point => {
        const u = from + ((to - from) * i) / many
        const [x, y, ox, oy] = way(a + (b - a) * u)
        const off = side * deep * Math.sin(u * waves * Math.PI)
        return [x + ox * off, y + oy * off]
      }),
    )
  }
  let over = ''
  for (let k = 1; k < waves; k += 2) over += line(-1, (k - 0.24) / waves, (k + 0.24) / waves)
  return [line(-1), line(1), over]
}

/** `cut`: the money has left, and the lines round it are open. */
export function Weave({ cut, checked, says }: { cut: boolean; checked: boolean; says: string }) {
  const lines = useRef<SVGSVGElement>(null)
  const draw = useRef<() => void>(undefined)
  const [middle, setMiddle] = useState<Point>()
  useLayoutEffect(() => {
    const svg = lines.current as SVGSVGElement
    const all = svg.parentElement as HTMLElement
    const paths = svg.querySelectorAll('path')
    const of = (q: string) => all.querySelector(q) as HTMLElement
    let where = ''
    const draws = () => {
      const o = all.getBoundingClientRect()
      const box = (q: string) => {
        const b = of(q).getBoundingClientRect()
        return { l: b.left - o.left, t: b.top - o.top, r: b.right - o.left, b: b.bottom - o.top }
      }
      const [money, card, key, face] = [
        box('.hk-money'),
        box('.hk-card'),
        box('.hk-mark'),
        box('[data-face]'),
      ]
      // Another font or language moves the money without changing its size, so it's asked each time, and cheaply.
      const now = JSON.stringify([o.width, money, card, key, face])
      if (now === where) return
      where = now
      const small = matchMedia('(max-width: 599px)').matches
      const [long, deep] = small ? [28, 3.6] : [56, 6.5]
      const tall = money.b - money.t
      const ring = along(
        [
          [money.l, money.t],
          [money.r, money.t],
          [money.r, money.b],
          [money.l, money.b],
        ],
        Math.min(small ? 24 : 52, tall / 2 - 1),
        true,
      )
      // Beside the clock, on the side where a line of text ends.
      const back = getComputedStyle(all).direction === 'rtl'
      const [from, to] = back ? [money.l, card.l] : [money.r, card.r]
      const beside = Math.min(26, Number.parseFloat(getComputedStyle(all).paddingInlineEnd) / 2)
      const x = back ? card.l - beside : card.r + beside
      const [high, low] = [money.t + tall / 2, (face.t + face.b) / 2]
      const cable = along(
        [
          [from, high],
          [x, high],
          [x, low],
          [to, low],
        ],
        Math.min(small ? 9 : 34, Math.abs(x - from), Math.abs(x - to)),
      )
      // The key stands over its address, or before it.
      const down = face.t > key.b
      const row = box('.hk-row')
      const [a, b]: [Point, Point] = down
        ? [
            [(key.l + key.r) / 2, key.b],
            [(key.l + key.r) / 2, face.t],
          ]
        : [
            [back ? row.l - 12 : row.r + 12, (face.t + face.b) / 2],
            [back ? face.r : face.l, (face.t + face.b) / 2],
          ]
      const drawings = [
        ...woven(cable, long, deep, cut ? [0.16, 1] : [0, 1]),
        ...woven(ring, long, deep, cut ? [0.34, 1.0] : [0, 1]),
        ...woven(along([a, b], 0), small ? 16 : 18, small ? 4 : 5),
      ]
      drawings.forEach((d, i) => {
        paths[i]?.setAttribute('d', d)
      })
      const m: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      setMiddle((was) => (was && was[0] === m[0] && was[1] === m[1] ? was : m))
    }
    const changed = new ResizeObserver(draws)
    for (const q of ['.hk-line', '.hk-money', '.clock', '.hk-card']) changed.observe(of(q))
    changed.observe(all)
    draw.current = draws
    draws()
    return () => changed.disconnect()
  }, [cut])
  useLayoutEffect(() => draw.current?.())
  return (
    <>
      <svg ref={lines} className="hk-lines" aria-hidden="true">
        {['cable', 'ring', 'key'].map((part) => (
          <g key={part} data-part={part}>
            <path data-other />
            <path />
            <path data-other />
          </g>
        ))}
      </svg>
      {checked && middle && (
        <span
          className="hk-tick"
          style={{ left: middle[0], top: middle[1] }}
          role="img"
          aria-label={says}
          title={says}
        >
          <Check size={15} />
        </span>
      )}
    </>
  )
}

/**
 * The whole balance over time, on lines that wave as a banknote's do. The people who paid stand on it, where it
 * happened. A finger, the mouse or the arrow keys go through the past, and the page says what they're on.
 */
import { t } from '@lingui/core/macro'
import type { Line } from '@stillmine/core/read/moves'
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Grown, Minus, Plus, Swap } from '../icons/bold.tsx'
import { Face, weaveOf } from './face.tsx'
import type { Mark } from './over-time.ts'
import { codeOf, Logo } from './pieces.tsx'

/** Where a finger is on it. */
export interface Touch {
  at: number
  /** Dollars. */
  value: number
  /** Whoever stands there. */
  marks: Mark[]
}

/** Points along the line. Every line has as many, so one can bend into the next. */
const N = 340
/** The room over it, under it and after it. */
const [TOP, FOOT, END] = [32, 42, 26]
/** Where it's only this high nobody stands on it, so it needs less of that. */
const LOW = 90
/** How far apart two pictures have to be to stand alone, and how near a finger has to come to catch one. */
const [APART, NEAR] = [30, 17]
/** One picture for this much width, so they never cover the line. */
const EACH = 50
/** A payment is a jump. This much to either side makes it a slope that can be seen. */
const STEP = 9
const WEAVE = 26
/** How long it takes to bend, to be drawn the first time, and for the last picture to land. */
export const [BENDS, DRAWS, LANDED] = [520, 900, 1_600] as const
const smooth = (s: number) => (s <= 0 ? 0 : s >= 1 ? 1 : s * s * (3 - 2 * s))
const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** How far across, and dollars. */
type Spotted = [x: number, usd: number]
export interface Spot extends Mark {
  x: number
  y: number
  /** Those it stands with. */
  group: Mark[]
  /** 0 is in front. */
  behind: number
}
export interface Shape {
  ys: number[]
  end: number
  spots: Spot[]
}

export const valueAt = (points: Line['points'], at: number) => {
  let i = points.length - 1
  while (i > 0 && (points[i]?.[0] ?? 0) > at) i--
  const [a, b] = [points[i], points[i + 1]]
  if (!a) return 0
  return b && b[0] > a[0] ? mix(a[1], b[1], Math.min(1, (at - a[0]) / (b[0] - a[0]))) : a[1]
}

/** Without a line it's level: the wallet's own waves are there before its past has been read. */
export function shapeOf(line: Line | undefined, marks: Mark[], width: number, height: number): Shape {
  const end = width - END
  const [top, foot] = height < LOW ? [10, height - 14] : [TOP, height - FOOT]
  if (!line) return { ys: Array.from({ length: N + 1 }, () => (top + foot) / 2), end, spots: [] }
  const { points } = line
  const [from, to] = [points[0]?.[0] ?? 0, points.at(-1)?.[0] ?? 1]
  const across = (at: number) => ((at - from) / Math.max(1, to - from)) * end
  // Prices move it all the time, a payment in one moment. Each is laid down by itself.
  const jumps: { x: number; by: number }[] = []
  const calm: Spotted[] = []
  let paid = 0
  points.forEach(([at, usd], i) => {
    const before = points[i - 1]
    if (before && at - before[0] < 1_000 && usd !== before[1]) {
      jumps.push({ x: across(at), by: usd - before[1] })
      paid += usd - before[1]
    }
    calm.push([across(at), usd - paid])
  })
  let n = 0
  const values = Array.from({ length: N + 1 }, (_, i) => {
    const x = (i / N) * end
    while (n < calm.length - 2 && (calm[n + 1]?.[0] ?? 0) <= x) n++
    const a: Spotted = calm[n] ?? [0, 0]
    const b = calm[n + 1] ?? a
    const run = b[0] - a[0]
    const base = run > 0 ? mix(a[1], b[1], Math.max(0, Math.min(1, (x - a[0]) / run))) : b[1]
    return jumps.reduce((sum, j) => {
      if (j.x < STEP * 2) return sum + j.by
      const [low, high] = [j.x - STEP, Math.min(j.x + STEP, end)]
      return sum + j.by * smooth((x - low) / (high - low))
    }, base)
  })
  const low = Math.min(...values)
  const high = Math.max(...values)
  // A line that hardly moved is drawn as one that hardly moved.
  const range = Math.max(high - low, high * 0.02) || 1
  const mid = (high + low) / 2
  const ys = values.map((v) => (top + foot) / 2 - ((v - mid) / range) * (foot - top))
  return { ys, end, spots: stand(marks, across, ys, end, width) }
}
/** As many as fit, the biggest payments first. Those that touch stand behind each other. */
function stand(marks: Mark[], across: (at: number) => number, ys: number[], end: number, width: number) {
  const yAt = (x: number) => {
    const i = Math.max(0, Math.min(N, (x / end) * N))
    return mix(ys[Math.floor(i)] ?? 0, ys[Math.min(N, Math.floor(i) + 1)] ?? 0, i % 1)
  }
  const placed = [...marks]
    .sort((a, b) => Math.abs(b.worth) - Math.abs(a.worth))
    .slice(0, Math.floor(width / EACH))
    .sort((a, b) => a.at - b.at)
    .map((m) => ({ ...m, x: Math.max(18, across(m.at)) }))
  const groups: (typeof placed)[] = []
  for (const m of placed) {
    const last = groups.at(-1)
    if (last && m.x - (last.at(-1)?.x ?? 0) < APART) last.push(m)
    else groups.push([m])
  }
  return groups.flatMap((group) => {
    const front = group.at(-1)?.x ?? 0
    return group.map((m, i): Spot => {
      const behind = group.length - 1 - i
      return { ...m, group, behind, x: front - Math.min(behind, 3) * 10, y: yAt(front) }
    })
  })
}
/** Part of the way from one to the other. Whoever is in both slides along it. */
export function between(was: Shape, to: Shape, part: number): Shape {
  const before = new Map(was.spots.map((m) => [m.id, m]))
  return {
    ...to,
    ys: to.ys.map((y, i) => mix(was.ys[i] ?? y, y, part)),
    spots: to.spots.map((m) => {
      const b = before.get(m.id)
      return b ? { ...m, x: mix(b.x, m.x, part), y: mix(b.y, m.y, part) } : m
    }),
  }
}
/** What a finger there is on: a moment, or the nearest person. */
export function touched({ spots, end }: Shape, { points }: Line, x: number) {
  const to = Math.max(0, Math.min(end, x))
  const [best] = spots.filter((m) => !m.behind).sort((a, b) => Math.abs(a.x - to) - Math.abs(b.x - to))
  const caught = best && Math.abs(best.x - to) < NEAR ? best : undefined
  const at = caught?.at ?? mix(points[0]?.[0] ?? 0, points.at(-1)?.[0] ?? 1, to / end)
  return { x: to, caught, touch: { at, value: valueAt(points, at), marks: caught?.group ?? [] } }
}
/** Both paths: the line, and the waves under it. */
export function pathsOf(
  { ys, end }: Shape,
  height: number,
  { wave, turn }: ReturnType<typeof weaveOf>,
  /** Every so many points of the waves. A phone draws them all again for each frame. */
  every = 1,
) {
  const x = (i: number) => (i / N) * end
  const run = (lift: (y: number, i: number) => number, by = 1) => {
    let d = ''
    for (let i = 0; i <= N; i += by)
      d += `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${lift(ys[i] ?? 0, i).toFixed(2)}`
    return d
  }
  let weave = ''
  const [waves, tall] = height < LOW ? [11, 3] : [WEAVE, 7]
  for (let k = 1; k <= waves; k++) {
    const deep = (k / waves) ** 1.2
    // Level with the money's own line at the top, and more and more of a wave below it.
    const woven = (y: number, at: number) =>
      mix(y, height - 6, deep) + tall * deep * Math.sin((at / wave) * 2 * Math.PI + k * turn)
    weave += run((y, i) => woven(y, x(i)), every)
    // It runs on to the edge of the screen, past today.
    for (let on = end + 4; on < end + END + 4; on += 4) weave += `L${on} ${woven(ys[N] ?? 0, on).toFixed(2)}`
  }
  return { line: run((y) => y), weave }
}
export const heightAt = ({ ys, end }: Shape, x: number) => {
  const i = (x / end) * N
  return mix(ys[Math.floor(i)] ?? 0, ys[Math.min(N, Math.ceil(i))] ?? 0, i % 1)
}

/** Who it was, or the coin that was swapped or lent, with what it did to the money. */
export const Standing = ({ of: m }: { of: Spot }) => (
  <>
    {m.who ? (
      <Face of={m.who} name={m.name} size={28} />
    ) : (
      <Logo id={m.shows ?? m.coin} code={codeOf(m.shows ?? m.coin)} />
    )}
    {!m.behind && (
      <i data-in={m.gave || m.does ? undefined : m.worth > 0}>
        {m.does ? (
          <Grown size={10} />
        ) : m.gave ? (
          <Swap size={9} />
        ) : m.worth > 0 ? (
          <Plus size={9} />
        ) : (
          <Minus size={9} />
        )}
      </i>
    )}
  </>
)

export interface LineProps {
  line: Line | undefined
  /** Whose it is. The waves are as much theirs as their picture. */
  of: string
  marks: Mark[]
  /** What a reader hears for where they are. */
  says: string
  onTouch: (touch: Touch | undefined) => void
  /** What it's a line of. The whole balance, when nothing is said. */
  name?: string
  /** Something to stand on it, once it's known where it goes. */
  over?: (shape: Shape) => ReactNode
}

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function BalanceLine({ line, of, marks, says, onTouch, name, over }: LineProps) {
  const box = useRef<HTMLDivElement>(null)
  /** There can be two on a page, so each has names of its own. */
  const id = `fades${useId().replace(/\W/g, '')}`
  const [size, setSize] = useState<[number, number]>()
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setSize([el.clientWidth, el.clientHeight])
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const to = useMemo(() => size && shapeOf(line, marks, ...size), [line, marks, size])

  // It's drawn by hand, sixty times a second, so none of that goes through React.
  const now = useRef<Shape>(undefined)
  const finger = useRef<{ x: number; caught?: Spot | undefined }>(undefined)
  const path = useRef<SVGPathElement>(null)
  const weave = useRef<SVGPathElement>(null)
  const dot = useRef<HTMLSpanElement>(null)
  const veil = useRef<SVGRectElement>(null)
  const rule = useRef<SVGLineElement>(null)
  const faces = useRef(new Map<string, HTMLElement>())
  const waves = useMemo(() => weaveOf(of), [of])

  const draw = useCallback(() => {
    const s = now.current
    if (!s) return
    const paths = pathsOf(s, box.current?.clientHeight ?? 0, waves)
    path.current?.setAttribute('d', paths.line)
    weave.current?.setAttribute('d', paths.weave)
    const f = finger.current
    const at = f ? (f.caught?.x ?? f.x) : s.end
    if (dot.current) {
      dot.current.style.transform = `translate(${at}px, ${f?.caught?.y ?? heightAt(s, at)}px)`
      // Somebody who paid just now stands where the dot would.
      const taken = f ? !!f.caught : s.spots.some((m) => !m.behind && s.end - m.x < 20)
      dot.current.style.opacity = taken ? '0' : ''
    }
    veil.current?.setAttribute('x', String(f ? at : s.end + 200))
    rule.current?.setAttribute('transform', `translate(${at} 0)`)
    rule.current?.setAttribute('opacity', f ? '1' : '0')
    for (const m of s.spots) {
      const el = faces.current.get(m.id)
      if (!el) continue
      const near = f ? Math.max(0, 1 - Math.abs(m.x - f.x) / 46) : 0
      el.style.transform = `translate(${m.x}px, ${m.y}px) scale(${1 + 0.75 * near * near})`
      el.style.zIndex = String(20 - Math.min(m.behind, 9) + Math.round(near * 30))
      el.style.opacity = m.behind > 2 ? '0' : f && m.x > at + 4 ? '0.3' : '1'
    }
  }, [waves])

  useLayoutEffect(() => {
    if (!to) return
    const was = now.current
    if (!was || was.end !== to.end || isStill()) {
      now.current = to
      return draw()
    }
    const start = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.min(1, Math.max(0, time - start) / BENDS)
      now.current = between(was, to, 1 - (1 - part) ** 4)
      draw()
      if (part < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [to, draw])

  const put = (x: number | undefined) => {
    const on = x === undefined || !to || !line ? undefined : touched(to, line, x)
    if (on?.caught && on.caught.id !== finger.current?.caught?.id) navigator.vibrate?.(8)
    finger.current = on
    onTouch(on?.touch)
    draw()
  }
  const follow = (e: PointerEvent) => put(e.clientX - (box.current?.getBoundingClientRect().left ?? 0))
  const keys = (e: KeyboardEvent) => {
    if (!to) return
    const x = finger.current?.x ?? to.end
    const go = { ArrowLeft: x - to.end / 40, ArrowRight: x + to.end / 40, Home: 0, End: to.end }[e.key]
    if (go !== undefined) {
      e.preventDefault()
      put(go)
    } else if (e.key === 'Escape') put(undefined)
  }

  const [first, setFirst] = useState(true)
  const there = !!line && !!to
  useEffect(() => {
    if (!there) return
    const id = setTimeout(() => setFirst(false), LANDED)
    return () => clearTimeout(id)
  }, [there])

  return (
    <div
      ref={box}
      className="hm-line"
      data-first={first || undefined}
      {...(line && {
        role: 'slider',
        tabIndex: 0,
        'aria-label': name ?? t`Your balance over time`,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': 100,
        'aria-valuetext': says,
        onPointerDown: follow,
        onPointerMove: follow,
        onPointerLeave: () => put(undefined),
        onPointerCancel: () => put(undefined),
        onPointerUp: (e: PointerEvent) => e.pointerType !== 'mouse' && put(undefined),
        onKeyDown: keys,
        onBlur: () => put(undefined),
      })}
    >
      <svg aria-hidden="true">
        <defs>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.1" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            <rect width="100%" height="100%" fill={`url(#${id}s)`} />
          </mask>
        </defs>
        <path ref={weave} className="hm-weave" mask={`url(#${id})`} />
        {line && (
          <>
            <path ref={path} className="hm-path" />
            <rect ref={veil} className="hm-veil" y="0" width="100%" height="100%" />
            <line ref={rule} className="hm-rule" y1="0" y2="100%" opacity="0" />
          </>
        )}
      </svg>
      {line && <span ref={dot} className="hm-dot" />}
      {line && to && over?.(to)}
      {to?.spots.map((m) => (
        <span
          key={m.id}
          ref={(el) => {
            if (el) faces.current.set(m.id, el)
            else faces.current.delete(m.id)
          }}
          className="hm-mark"
          style={{ '--late': `${first ? (m.x / to.end) * DRAWS : 0}ms` } as CSSProperties}
        >
          <span className="hm-stands">
            <Standing of={m} />
          </span>
        </span>
      ))}
    </div>
  )
}

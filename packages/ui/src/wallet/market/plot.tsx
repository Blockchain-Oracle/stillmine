/** The graph itself, and how it follows a finger, the mouse, the wheel and the arrow keys. The phone has its own. */
import { t } from '@lingui/core/macro'
import { digitsOf } from '@stillmine/core/alerts'
import { placesOf } from '@stillmine/core/prefs'
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { BellOn, Down, Minus, Plus, Up } from '../../icons/bold.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { Face } from '../face.tsx'
import { type Aim, moveTo, pressAim, useAim } from './aim.ts'
import type { Dot, Inks, Pen, Pin } from './drawing.ts'
import { frames } from './frames.ts'
import { type PlotProps, useGraph } from './plot-of.ts'

export interface Shown extends Dot {
  way: 'bought' | 'sold'
  /** Whose it was, when it wasn't theirs. */
  face?: { of: string; name?: string | undefined } | undefined
}

/** Held this long without moving, a finger is looking and not pulling. */
const HOLDS = 210
/** Farther than this and it's pulling. In pixels. */
const PULLS = 5

const inksOf = (el: Element): Inks => {
  const css = getComputedStyle(el)
  const of = (name: string) => css.getPropertyValue(name).trim()
  return {
    ...{ ink: of('--color-ink'), soft: of('--color-soft'), page: of('--color-page'), weave: of('--weave') },
    ...{ up: of('--color-up'), down: of('--color-down') },
    ...{ inWash: of('--color-in-wash'), outWash: of('--color-out-wash') },
    dark: document.documentElement.dataset.theme === 'dark',
  }
}

export interface PlotOf extends Omit<PlotProps, 'dots' | 'onBack'> {
  dots: readonly Shown[]
  /** What it's a graph of, and what a reader hears for where they are. */
  label: string
  says: string
  /** The last price, at its height on the side. */
  tag: ReactNode
  /** One of the prices they wait for was pressed. */
  onRing: (id: string) => void
  /** What stands behind it, and under it. */
  children?: ReactNode
}

export function Plot({ label, says, tag, dots, onRing, children, ...p }: PlotOf) {
  const [back, setBack] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLCanvasElement>(null)
  const parts = useRef(new Map<string, HTMLElement>())
  const [next] = useState(frames)
  const graph = useGraph({ ...p, dots, onBack: setBack }, () => {
    const pen = paper.current?.getContext('2d')
    const el = box.current
    if (!pen || !el) return undefined
    return {
      pen: pen as unknown as Pen,
      inks: () => inksOf(el),
      still: matchMedia('(prefers-reduced-motion: reduce)').matches,
      soon: next.soon,
      put: (what, { x, y, shows, held, at }) => {
        const part = parts.current.get(what)
        if (!part) return
        if (what === 'tag') part.dataset.way = x < 0 ? 'down' : 'up'
        part.style.transform = what === 'tag' ? `translateY(${y}px)` : `translate(${x}px, ${y}px)`
        part.style.opacity = shows.toFixed(2)
        if (at) part.dataset.at = at
        if (at || what === 'aim') part.toggleAttribute('data-off', shows < 0.5)
        else part.toggleAttribute('data-held', !!held)
      },
      tap: () => navigator.vibrate?.(3),
    }
  })

  useLayoutEffect(() => {
    const [el, sheet] = [box.current, paper.current]
    if (!el || !sheet) return
    const read = () => {
      const sharp = Math.min(3, window.devicePixelRatio || 1)
      const [w, h] = [el.clientWidth, el.clientHeight]
      if (!w || !h) return
      sheet.width = w * sharp
      sheet.height = h * sharp
      sheet.getContext('2d')?.setTransform(sharp, 0, 0, sharp, 0, 0)
      graph.current?.size(w, h)
      next.now()
    }
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    const dark = new MutationObserver(() => graph.current?.recolour())
    dark.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => [watch, dark].forEach((o) => void o.disconnect())
  }, [graph, next])

  // A wheel turned to the side walks through the past, and a pinch shows more or less of it. Up and down is the page's.
  const { kind } = p
  useEffect(() => {
    const el = box.current
    if (!el || kind !== 'bars') return
    const turn = (e: WheelEvent) => {
      const side = Math.abs(e.deltaX) > Math.abs(e.deltaY) && !e.ctrlKey
      if (!side && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      if (side) graph.current?.pull(-e.deltaX)
      else graph.current?.zoom(Math.exp(e.deltaY * 0.012), e.clientX - el.getBoundingClientRect().left)
    }
    el.addEventListener('wheel', turn, { passive: false })
    return () => el.removeEventListener('wheel', turn)
  }, [kind, graph])

  const downs = useRef(new Map<number, [number, number]>())
  const pull = useRef<{ x: number; far: number; at: number; speed: number; holds: number }>(undefined)
  const apart = useRef(0)
  const spot = (e: PointerEvent): [number, number] => {
    const { left, top } = (box.current as Element).getBoundingClientRect()
    return [e.clientX - left, e.clientY - top]
  }
  const between = () => {
    const [a, b] = [...downs.current.values()] as [[number, number], [number, number]]
    return { far: Math.hypot(a[0] - b[0], a[1] - b[1]), middle: (a[0] + b[0]) / 2 }
  }
  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest('button, .gr-aim, [data-pulls]')) return
    const [x, y] = spot(e)
    downs.current.set(e.pointerId, [x, y])
    box.current?.setPointerCapture(e.pointerId)
    graph.current?.let(0)
    if (kind === 'line') return graph.current?.touch(x, y)
    clearTimeout(pull.current?.holds)
    if (downs.current.size === 2) {
      pull.current = undefined
      apart.current = between().far
      return graph.current?.touch()
    }
    const looks = () => {
      pull.current = undefined
      navigator.vibrate?.(8)
      graph.current?.touch(x, y)
    }
    const holds = e.pointerType === 'mouse' ? 0 : window.setTimeout(looks, HOLDS)
    pull.current = { x, far: 0, at: e.timeStamp, speed: 0, holds }
  }
  const move = (e: PointerEvent) => {
    const [x, y] = spot(e)
    const pressed = downs.current.has(e.pointerId)
    if (pressed) downs.current.set(e.pointerId, [x, y])
    if (apart.current && downs.current.size === 2) {
      const { far, middle } = between()
      graph.current?.zoom(apart.current / far, middle)
      apart.current = far
      return
    }
    const d = pull.current
    if (d) {
      const by = x - d.x
      d.far = Math.max(d.far, Math.abs(by))
      if (d.far < PULLS) return
      clearTimeout(d.holds)
      graph.current?.touch()
      graph.current?.pull(by)
      const speed = by / Math.max(4, e.timeStamp - d.at)
      pull.current = { ...d, x, at: e.timeStamp, speed: (d.speed + speed) / 2 }
    } else if (pressed || e.pointerType === 'mouse') graph.current?.touch(x, y)
  }
  const lift = (e: PointerEvent) => {
    downs.current.delete(e.pointerId)
    if (downs.current.size < 2) apart.current = 0
    const d = pull.current
    pull.current = undefined
    clearTimeout(d?.holds)
    if (d && d.far >= PULLS && e.timeStamp - d.at < 60) graph.current?.let(d.speed)
    if (e.pointerType !== 'mouse' || e.type === 'pointerleave') graph.current?.touch()
  }
  const keys = (e: KeyboardEvent) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key] as -1 | 1 | undefined
    if (way) graph.current?.step(way)
    else if (e.key === 'Escape' && graph.current?.touched !== undefined) graph.current.touch()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  const part = (name: string) => (el: HTMLElement | null) => {
    if (el) parts.current.set(name, el)
    else parts.current.delete(name)
  }
  return (
    <div
      ref={box}
      className="gr-plot"
      dir="ltr"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={100}
      aria-valuetext={says}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={lift}
      onPointerLeave={(e) => !downs.current.size && lift(e)}
      onKeyDown={keys}
      onBlur={() => graph.current?.touch()}
    >
      <canvas ref={paper} />
      <i ref={part('fades')} className="gr-fades" />
      {dots.map((d) => (
        <span
          key={d.id}
          ref={part(d.id)}
          className="gr-dot"
          data-way={d.way}
          data-face={d.face ? '' : undefined}
          aria-hidden="true"
        >
          <i>
            {d.face ? (
              <Face {...d.face} size={26} />
            ) : d.way === 'bought' ? (
              <Plus size={11} />
            ) : (
              <Minus size={11} />
            )}
          </i>
        </span>
      ))}
      <span ref={part('tag')} className="gr-tag" aria-hidden="true">
        {tag}
      </span>
      {children}
      {p.rings.map((r) => {
        const usd = p.price(r.usd)
        return (
          <button
            key={r.id}
            ref={part(r.id)}
            type="button"
            className="gr-ring"
            data-off=""
            aria-label={t`Tell me at ${usd}. Change it`}
            onClick={() => onRing(r.id)}
          >
            <RingFace says={usd} />
          </button>
        )
      })}
      <Tags
        {...{ pins: p.pins, onPin: p.onPin, part }}
        heightOf={(id) => graph.current?.pinAt(id) ?? 0}
        priceAt={(y) => graph.current?.priceAt(y)}
      />
      <Handle
        {...{ aim: p.aim, price: p.price, part: part('aim') }}
        heightOf={(usd) => graph.current?.heightOf(usd) ?? 0}
        priceAt={(y) => graph.current?.priceAt(y)}
      />
      <button
        type="button"
        className="gr-now"
        data-on={back || undefined}
        tabIndex={back ? 0 : -1}
        aria-label={t`Back to now`}
        onClick={() => graph.current?.toNow()}
      >
        <Onward size={20} />
      </button>
    </div>
  )
}

/** A bell and its price, with an arrow to where it is when that's out of sight. */
export const RingFace = ({ says }: { says: string }) => (
  <span>
    <BellOn size={14} />
    <i className="gr-over">
      <Up size={11} />
    </i>
    <i className="gr-under">
      <Down size={11} />
    </i>
    {says}
  </span>
)

/** What a trade's price is called, with an arrow to where it is when that's out of sight. */
export const PinFace = ({ of: { says, pulls } }: { of: Pin }) => (
  <span dir="auto">
    {pulls && <i className="gr-grip" />}
    {says}
    <i className="gr-over">
      <Up size={11} />
    </i>
    <i className="gr-under">
      <Down size={11} />
    </i>
  </span>
)
/** Every price their trade has or had while this page is open. One that's gone still fades out under its name. */
export function usePins(pins: PlotProps['pins']) {
  const is = useAim(pins)
  const had = useRef(new Map<Pin['id'], Pin>())
  for (const p of is?.list ?? []) had.current.set(p.id, p)
  return [...had.current.values()].map((of) => ({ of, on: !!is?.list.some((p) => p.id === of.id) }))
}
/** Up and down by one, with the keys of a slider. */
export const STEPS: Record<string, 1 | -1> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }

function Tags({
  pins,
  onPin,
  part,
  heightOf,
  priceAt,
}: {
  pins: PlotProps['pins']
  onPin: PlotProps['onPin']
  part: (name: string) => (el: HTMLElement | null) => void
  heightOf: (id: Pin['id']) => number
  priceAt: (y: number) => number | undefined
}) {
  const all = usePins(pins)
  /** How far under its middle the finger is, so it doesn't jump when it's taken. */
  const under = useRef<number>(undefined)
  const last = useRef<number>(undefined)
  const heightIn = (e: PointerEvent) =>
    e.clientY - (e.currentTarget.parentElement as Element).getBoundingClientRect().top
  return all.map(({ of, on }) => {
    const { id } = of
    const has = { ref: part(`pin-${id}`), className: 'gr-pin', 'data-is': id, 'data-off': '' }
    if (!of.pulls)
      return (
        <span key={id} {...has} aria-hidden="true">
          <PinFace of={of} />
        </span>
      )
    const lets = () => {
      if (under.current === undefined) return
      under.current = undefined
      onPin({ id, held: false, ...(last.current !== undefined && { usd: last.current }) })
    }
    return (
      <span
        key={id}
        {...has}
        data-pulls=""
        role="slider"
        tabIndex={on ? 0 : -1}
        aria-hidden={!on}
        aria-label={of.says}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={of.usd * 20}
        aria-valuenow={of.usd}
        aria-valuetext={of.says}
        onPointerDown={(e) => {
          if (!on) return
          e.currentTarget.setPointerCapture(e.pointerId)
          e.currentTarget.toggleAttribute('data-pulled', true)
          under.current = heightIn(e) - heightOf(id)
          last.current = undefined
          navigator.vibrate?.(3)
        }}
        onPointerMove={(e) => {
          if (under.current === undefined) return
          const usd = priceAt(heightIn(e) - under.current)
          last.current = usd
          if (usd !== undefined) onPin({ id, usd, held: true })
        }}
        onPointerUp={(e) => [e.currentTarget.toggleAttribute('data-pulled', false), lets()]}
        onPointerCancel={(e) => [e.currentTarget.toggleAttribute('data-pulled', false), lets()]}
        onKeyDown={(e) => {
          const by = STEPS[e.key]
          if (!by) return
          onPin({ id, by, held: false })
          e.preventDefault()
          e.stopPropagation()
        }}
      >
        <PinFace of={of} />
      </span>
    )
  })
}

/** The price they're choosing, with every digit they typed. */
export const asSaid = (price: PlotProps['price'], to: number) =>
  price(to, Math.max(placesOf(to), digitsOf(to)))

/** What the line hangs on: pulled up and down with a finger or the mouse, or stepped with the arrow keys. */
function Handle({
  aim,
  price,
  part,
  heightOf,
  priceAt,
}: {
  aim: PlotProps['aim']
  price: PlotProps['price']
  part: (el: HTMLElement | null) => void
  heightOf: (usd: number) => number
  priceAt: (y: number) => number | undefined
}) {
  const is = useAim(aim)
  // It says its price until it has faded.
  const last = useRef<Aim>(undefined)
  if (is) last.current = is
  const { to = 0, now = 0 } = last.current ?? {}
  const says = asSaid(price, to)
  /** How far under its middle the finger is, so it doesn't jump when it's taken. */
  const under = useRef<number>(undefined)
  const heightIn = (e: PointerEvent) =>
    e.clientY - (e.currentTarget.parentElement as Element).getBoundingClientRect().top
  const lets = () => {
    if (under.current === undefined) return
    under.current = undefined
    if (is) aim.set({ ...is, held: false })
  }
  return (
    <div
      ref={part}
      className="gr-aim"
      data-off=""
      data-pulled={is?.held || undefined}
      role="slider"
      tabIndex={is ? 0 : -1}
      aria-hidden={!is}
      aria-label={t`The price to tell you at`}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={now * 20}
      aria-valuenow={to}
      aria-valuetext={says}
      onPointerDown={(e) => {
        if (!is) return
        e.currentTarget.setPointerCapture(e.pointerId)
        under.current = heightIn(e) - heightOf(is.to)
        aim.set({ ...is, held: true })
      }}
      onPointerMove={(e) => {
        if (under.current === undefined) return
        const to = priceAt(heightIn(e) - under.current)
        if (to !== undefined) moveTo(aim, to, true)
      }}
      onPointerUp={lets}
      onPointerCancel={lets}
      onKeyDown={(e) => {
        if (!pressAim(aim, e.key)) return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <span>
        <i />
        {says}
      </span>
    </div>
  )
}

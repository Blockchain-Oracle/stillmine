/** The market of a day, a week, a month or a year, hanging on one line. A finger or the arrow keys go along it. */
import { t } from '@lingui/core/macro'
import type { Thing } from '@stillmine/core/market'
import { ltr, percent } from '@stillmine/core/say'
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { ThingLogo } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'
import { between, drawnOf, flatIn, nearest, type Ranked, type Slope, slopeOf } from './slope.ts'

export const BENDS = 720
/** This far to the side, and a finger is going along the line. Less, and it was a press. */
const DRAGS = 7
/** A press this near to a logo means that one. */
export const NEAR = 34
const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** No plus where it rose: its colour and its place over the dotted line say so. */
export const short = (by: number) =>
  ltr(`${by < 0 ? '−' : ''}${percent(Math.abs(by), Math.abs(by) >= 0.1 ? 0 : 1)}`)

export interface SlopeProps {
  /** Missing while prices are on their way: everything is still where it began. */
  list: readonly Ranked[] | undefined
  held: string | undefined
  onHold: (id: string | undefined) => void
  onOpen: (thing: Thing) => void
}

export function SlopeLine({ list, held, onHold, onOpen }: SlopeProps) {
  const box = useRef<HTMLDivElement>(null)
  const id = `ink${useId().replace(/\W/g, '')}`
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
  const to = useMemo(() => size && (list ? slopeOf(list, ...size) : flatIn(...size)), [list, size])

  // Drawn by hand sixty times a second, so none of that goes through React.
  const now = useRef<Slope>(undefined)
  const line = useRef<SVGPathElement>(null)
  const zero = useRef<SVGPathElement>(null)
  const under = useRef<SVGGElement>(null)
  const dots = useRef(new Map<string, HTMLElement>())
  const draw = useCallback(() => {
    const s = now.current
    if (!s) return
    const drawn = drawnOf(s)
    line.current?.setAttribute('d', drawn.line)
    zero.current?.setAttribute('d', `M0 ${s.zero.toFixed(1)}H${s.w}`)
    drawn.waves.forEach(({ d, pale }, i) => {
      const path = under.current?.children[i]
      path?.setAttribute('d', d)
      path?.setAttribute('stroke-opacity', pale.toFixed(2))
    })
    for (const [name, at] of Object.entries(s.at)) {
      const el = dots.current.get(name)
      if (el) el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`
    }
  }, [])
  useLayoutEffect(() => {
    if (!to || !size) return
    // The first one with logos on it comes up from the flat line they were waiting on.
    const waited = !now.current || !Object.keys(now.current.at).length
    const was = list && (waited || now.current?.w !== to.w) ? slopeOf(list, ...size, true) : now.current
    if (!was || isStill()) {
      now.current = to
      return draw()
    }
    now.current = was
    draw()
    const start = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.min(1, Math.max(0, time - start) / BENDS)
      now.current = between(was, to, 1 - (1 - part) ** 4)
      draw()
      if (part < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [to, size, list, draw])

  const finger = useRef<{ x: number; y: number; along?: boolean }>(undefined)
  const hold = (next: string | undefined) => {
    if (next === held) return
    if (next && finger.current) navigator.vibrate?.(5)
    onHold(next)
  }
  const xOf = (e: PointerEvent) => e.clientX - (box.current?.getBoundingClientRect().left ?? 0)
  const thing = (name: string | undefined) => list?.find(([it]) => it.id === name)?.[0]
  const place = list?.findIndex(([it]) => it.id === held) ?? -1
  const move = (e: PointerEvent) => {
    if (!to) return
    const f = finger.current
    if (e.pointerType !== 'mouse') {
      if (!f || (!f.along && Math.abs(e.clientX - f.x) < DRAGS)) return
      f.along = true
    }
    hold(nearest(to, xOf(e))?.id)
  }
  const up = (e: PointerEvent) => {
    const f = finger.current
    finger.current = undefined
    if (!f || f.along || !to || Math.hypot(e.clientX - f.x, e.clientY - f.y) > DRAGS) return
    const hit = nearest(to, xOf(e), e.pointerType !== 'mouse')
    const one = hit && hit.far < NEAR ? thing(hit.id) : undefined
    if (one) onOpen(one)
  }
  const keys = (e: KeyboardEvent) => {
    if (!list) return
    const go = { ArrowRight: place + 1, ArrowLeft: Math.max(0, place - 1), Home: 0, End: list.length - 1 }[
      e.key
    ]
    const one = thing(held)
    if (go !== undefined) {
      e.preventDefault()
      hold(list[Math.min(go, list.length - 1)]?.[0].id)
    } else if (e.key === 'Enter' && one) onOpen(one)
    else if (e.key === 'Escape') hold(undefined)
  }
  const on = list?.[place]
  return (
    <div
      ref={box}
      className="ex-slope"
      data-hold={held ? true : undefined}
      {...(list && {
        role: 'slider',
        tabIndex: 0,
        'aria-label': t`Everything by how far it moved`,
        'aria-valuemin': 1,
        'aria-valuemax': list.length,
        'aria-valuenow': place + 1 || 1,
        'aria-valuetext': on ? `${nameOf(on[0])}, ${short(on[1])}` : '',
        onPointerDown: (e: PointerEvent) => {
          finger.current = { x: e.clientX, y: e.clientY }
        },
        onPointerMove: move,
        onPointerUp: up,
        onPointerLeave: (e: PointerEvent) => e.pointerType === 'mouse' && hold(undefined),
        onPointerCancel: () => {
          finger.current = undefined
        },
        onKeyDown: keys,
        onBlur: () => hold(undefined),
      })}
    >
      <svg aria-hidden="true">
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={size?.[0] ?? 1} y2="0">
            {to?.tints.map(([at, tint]) => (
              <stop key={at} offset={at.toFixed(3)} stopColor={tint} />
            ))}
          </linearGradient>
        </defs>
        <g ref={under} className="ex-under" stroke={list ? `url(#${id})` : 'var(--color-faint)'}>
          {to && drawnOf(to).waves.map(({ pale }) => <path key={pale} />)}
        </g>
        <path ref={zero} className="ex-zero" />
        <path ref={line} className="ex-over" />
      </svg>
      {to &&
        list?.map(([it, by]) => (
          <span
            key={it.id}
            ref={(el) => {
              if (el) dots.current.set(it.id, el)
              else dots.current.delete(it.id)
            }}
            className="ex-hung"
            data-big={to.at[it.id]?.big || undefined}
            data-held={it.id === held || undefined}
          >
            <em data-tone={by > 0 ? 'in' : by < 0 ? 'out' : undefined}>{short(by)}</em>
            <ThingLogo of={it} plain />
          </span>
        ))}
    </div>
  )
}

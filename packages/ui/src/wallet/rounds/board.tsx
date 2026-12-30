/** The paper of a website: a canvas, and how it follows a finger, the mouse and the arrow keys. The phone has its own. */
import { type KeyboardEvent, type PointerEvent, useLayoutEffect, useRef } from 'react'
import type { Pen } from '../market/drawing.ts'
import { frames } from '../market/frames.ts'
import type { BoardOf, Drawing, Inks } from './board-of.ts'

/** Farther than this and they're going along it. In pixels. */
const GOES = 8

const inksOf = (el: Element): Inks => {
  const css = getComputedStyle(el)
  const of = (name: string) => css.getPropertyValue(name).trim()
  return {
    ...{ ink: of('--color-ink'), soft: of('--color-soft'), page: of('--color-page'), weave: of('--weave') },
    ...{ up: of('--color-up'), down: of('--color-down'), good: of('--color-in'), bad: of('--color-out') },
    ...{ inWash: of('--color-in-wash'), outWash: of('--color-out-wash') },
    ...{ fill: of('--color-fill'), ghost: of('--color-ghost') },
    dark: document.documentElement.dataset.theme === 'dark',
  }
}

export function Board<T extends Drawing>({ className, make, at, label, says, parts = [] }: BoardOf<T>) {
  const box = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLCanvasElement>(null)
  const lies = useRef(new Map<string, HTMLElement>())

  // biome-ignore lint/correctness/useExhaustiveDependencies: there's one drawing for as long as there's paper
  useLayoutEffect(() => {
    const [el, sheet] = [box.current, paper.current]
    const pen = sheet?.getContext('2d')
    if (!el || !sheet || !pen) return
    const { soon, now } = frames()
    const drawing = make({
      pen: pen as unknown as Pen,
      coarse: false,
      still: matchMedia('(prefers-reduced-motion: reduce)').matches,
      inks: () => inksOf(el),
      soon,
      put: (what, { x, shows }) => {
        const part = lies.current.get(what)
        if (!part) return
        part.style.transform = `translateX(${x.toFixed(1)}px)`
        part.style.opacity = shows.toFixed(2)
      },
      tap: () => navigator.vibrate?.(3),
    })
    at.current = drawing
    const read = () => {
      const sharp = Math.min(3, window.devicePixelRatio || 1)
      const [w, h] = [el.clientWidth, el.clientHeight]
      if (!w || !h) return
      sheet.width = w * sharp
      sheet.height = h * sharp
      pen.setTransform(sharp, 0, 0, sharp, 0, 0)
      drawing.size(w, h)
      now()
    }
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    const dark = new MutationObserver(() => drawing.recolour())
    dark.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      watch.disconnect()
      dark.disconnect()
      drawing.stop()
      at.current = undefined
    }
  }, [])

  const down = useRef<{ x: number; y: number; moved: boolean }>(undefined)
  const spot = (e: PointerEvent): [number, number] => {
    const { left, top } = (box.current as Element).getBoundingClientRect()
    return [e.clientX - left, e.clientY - top]
  }
  const over = (e: PointerEvent) => {
    const [x, y] = spot(e)
    const d = down.current
    if (d && Math.hypot(x - d.x, y - d.y) > GOES) d.moved = true
    const mouse = e.pointerType === 'mouse'
    if (d || mouse) at.current?.over(x, y, { pressed: !!d, mouse, moved: !!d?.moved })
  }
  const lift = (e: PointerEvent) => {
    const d = down.current
    down.current = undefined
    if (d && !d.moved && e.type === 'pointerup') at.current?.press?.(d.x, d.y)
    if (e.type !== 'pointerup' || e.pointerType !== 'mouse') at.current?.gone()
  }
  const keys = (e: KeyboardEvent) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key] as -1 | 1 | undefined
    if (way) at.current?.step?.(way)
    else if (e.key !== 'Escape' || !at.current?.quits?.()) return
    e.preventDefault()
    e.stopPropagation()
  }
  const reads = label && {
    ...{ role: 'slider', tabIndex: 0, 'aria-label': label, 'aria-valuetext': says },
    ...{ 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 100 },
    onKeyDown: keys,
    onBlur: () => at.current?.gone(),
  }
  return (
    <div
      ref={box}
      className={className}
      dir="ltr"
      {...(reads || { 'aria-hidden': true })}
      onPointerDown={(e) => {
        const [x, y] = spot(e)
        down.current = { x, y, moved: false }
        if (label) e.currentTarget.setPointerCapture(e.pointerId)
        over(e)
      }}
      onPointerMove={over}
      onPointerUp={lift}
      onPointerCancel={lift}
      onPointerLeave={lift}
    >
      <canvas ref={paper} />
      {parts.map((name) => (
        <i
          key={name}
          className={name}
          ref={(el) => {
            if (el) lies.current.set(name, el)
            else lies.current.delete(name)
          }}
        />
      ))}
    </div>
  )
}

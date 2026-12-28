/** One picture that never leaves the page. What it shows bends into what it shows next. */

import type { InkName } from '@stillmine/tokens'
import { type ReactNode, useEffect, useRef } from 'react'
import { FaceId, Key } from '../../icons.tsx'
import usdc from '../../logos/usdc.svg'
import xlm from '../../logos/xlm.svg'
import { inkOf } from '../shape.ts'
import {
  between,
  blend,
  DARK,
  drawn,
  drawnOver,
  glides,
  type Moment,
  type Rgb,
  TALES,
  type Tale,
  type TaleId,
  type ThingId,
} from './lines.ts'
import './told.css'

/** How long one picture takes to become the next. */
const BENDS = 760
const said = ([r, g, b]: Rgb) => `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`

/** Somebody, before their money's there and after. */
const Somebody = ({ glad }: { glad?: boolean }) => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="17.5" cy="20" r="3.4" />
    <circle cx="30.5" cy="20" r="3.4" />
    <path d={glad ? 'M14.5 28.5a9.8 9.8 0 0 0 19 0' : 'M18 31.5h12'} />
  </svg>
)
const THINGS: [ThingId, ReactNode][] = [
  ['key', <Key key="key" size={24} />],
  ['you', <Somebody key="you" glad />],
  ['them', <Somebody key="them" />],
  ['glad', <Somebody key="glad" glad />],
  ['xlm', <img key="xlm" src={xlm} alt="" />],
  ['usdc', <img key="usdc" src={usdc} alt="" />],
  ['pass', <FaceId key="pass" size={56} />],
]

interface Drawn {
  is: Moment
  a: Rgb
  b: Rgb
}
/** Colours as light as yellow, where a yellow line can't be seen. */
const LIGHT: InkName[] = ['yellow', 'sky', 'apricot']
export const isLight = (address: string) => LIGHT.includes(inkOf(address))

export function Told({
  now,
  opens,
  dark,
  low,
  things: own = {},
}: {
  now: TaleId
  /** It begins as our icon, and winds open. */
  opens?: boolean
  /** It stands on a colour as light as yellow, so what's yellow in it is dark. */
  dark?: boolean
  /** It has more to say under it, so nothing above and below what's drawn. */
  low?: boolean
  /** Who and what it's really about, in place of anybody and the dollar. */
  things?: Partial<Record<ThingId, ReactNode>>
}) {
  const lines = useRef<(SVGPathElement | null)[]>([])
  const things = useRef<Partial<Record<ThingId, HTMLSpanElement | null>>>({})
  /** What was drawn last, so another scene can begin in the middle of one. */
  const last = useRef<Drawn>(undefined)
  /** The scene that's on, and what it began from. */
  const scene = useRef<{ now: TaleId; was: Drawn | undefined }>(undefined)
  useEffect(() => {
    const told: Tale = TALES[now]
    const tale = dark && told.a[2] === 31 ? { ...told, a: DARK } : told
    if (scene.current?.now !== now) scene.current = { now, was: last.current }
    const was = scene.current.was
    const first = !was && opens
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const draw = (ms: number) => {
      const part = was ? glides(ms, 0, BENDS) : 1
      // The mark opens once. When they're back at it, it's open.
      const is = tale.at(now === 'hello' && !first ? tale.rests : ms)
      const at = was ? between(was.is, is, part) : is
      // It's one colour in our icon, and the second line gets its own as it opens.
      const [a, b] = was
        ? [blend(was.a, tale.a, part), blend(was.b, tale.b, part)]
        : [tale.a, first ? blend(tale.a, tale.b, glides(ms, 420, 1100)) : tale.b]
      last.current = { is: at, a, b }
      const [one, two, over] = lines.current
      const put = (el: SVGPathElement | null | undefined, d: string, colour: Rgb) => {
        el?.setAttribute('d', d)
        el?.setAttribute('stroke', said(colour))
        el?.setAttribute('stroke-width', at.thick.toFixed(2))
      }
      put(two, drawn(at.b), b)
      put(one, drawn(at.a), a)
      put(over, drawnOver(at), b)
      for (const [id] of THINGS) {
        const pose = at.things[id]
        const el = things.current[id]
        if (!el) continue
        el.style.setProperty('opacity', pose && pose.is > 0.02 ? '1' : '0')
        if (!pose) continue
        const to = (v: number) => `calc(var(--pic) * ${(v / 300).toFixed(4)})`
        el.style.setProperty(
          'transform',
          `translate(${to(pose.x)}, ${to(pose.y)}) scale(${Math.max(0.001, pose.is).toFixed(3)}) rotate(${pose.turn.toFixed(1)}deg)`,
        )
      }
    }
    const ends = Math.max(tale.rests, was ? BENDS : 0)
    if (calm) return draw(ends + BENDS)
    draw(0)
    const began = performance.now()
    let frame = requestAnimationFrame(function step(t) {
      const ms = Math.max(0, t - began)
      draw(Math.min(ms, ends))
      if (ms < ends) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [now, opens, dark])
  return (
    <div className="told" data-low={low || undefined} aria-hidden="true">
      <svg viewBox="-30 -30 360 360" aria-hidden="true">
        {[1, 0, 2].map((i) => (
          <path
            key={i}
            ref={(el) => {
              lines.current[i] = el
            }}
            strokeLinecap={i === 2 ? 'butt' : 'round'}
          />
        ))}
      </svg>
      {THINGS.map(([id, what]) => (
        <span
          key={id}
          className="told-thing"
          data-is={id}
          ref={(el) => {
            things.current[id] = el
          }}
        >
          {own[id] ?? what}
        </span>
      ))}
    </div>
  )
}

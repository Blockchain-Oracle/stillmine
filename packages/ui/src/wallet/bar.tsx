/**
 * The four places, and the plus between them. On a phone it floats over the page, on a computer it stands in the page's
 * first line. A pill slides to the place they're in, and a finger can be dragged along it.
 */
import { t } from '@lingui/core/macro'
import { type PointerEvent, useRef, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { Clock, Grown, House, Plant } from '../icons/bold.tsx'
import { Trend } from '../icons/bold-market.tsx'
import type { Icon } from '../icons/few.tsx'
import { useSaved } from './bindings.tsx'
import { keeps, onlyUp, reading } from './frame.tsx'
import { Note } from './note.tsx'
import { Plus } from './plus.tsx'
import { useSlide } from './slide.ts'

const PLACES: { to: string; name: string; Icon: Icon; On?: Icon }[] = [
  {
    to: '/',
    get name() {
      return t`Home`
    },
    Icon: House,
  },
  {
    to: '/explore',
    get name() {
      return t`Explore`
    },
    Icon: Trend,
  },
  {
    to: '/earn',
    get name() {
      return t`Earn`
    },
    ...{ Icon: Plant, On: Grown },
  },
  {
    to: '/activity',
    get name() {
      return t`Activity`
    },
    Icon: Clock,
  },
]
/** The place a page belongs to. Explore's kinds are pages too, and so is each thing on its list. */
const placeOf = (at: string) =>
  /^\/(coin|round|perp)\//.test(at)
    ? '/explore'
    : at.startsWith('/way/')
      ? '/earn'
      : PLACES.find(({ to }) => at === to || (to !== '/' && at.startsWith(`${to}/`)))?.to

/** How each place was left: what they picked there, and how far down they had read. */
const left = new Map<string, { at: string; state: object }>()
/** A finger this far to the side means the bar, and not the place under it. */
const DRAGS = 12

export function Bar({ at, wide, open }: { at: string; wide: boolean; open: boolean }) {
  const { id } = useSaved()
  const [, go] = useLocation()
  const here = placeOf(at)
  const row = useRef<HTMLElement>(null)
  /** The place under their finger. It opens when they let go. */
  const [over, setOver] = useState<string>()
  const finger = useRef<{ x: number; drags?: boolean }>(undefined)
  const dragged = useRef(false)
  const is = over ?? here
  const words = PLACES.map((p) => p.name).join()

  useSlide(row, '[data-now]', `${is}${words}${wide}`)

  const to = (place: string) => {
    if (place === here) return onlyUp()
    if (here) {
      const { from, under, deep, far, ...kept } = keeps()
      left.set(id + here, { at, state: { ...kept, read: reading()?.scrollTop } })
    }
    const was = left.get(id + place)
    go(was?.at ?? place, { state: was?.state })
  }

  const down = (e: PointerEvent) => {
    dragged.current = false
    finger.current = e.pointerType === 'mouse' ? undefined : { x: e.clientX }
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    const f = finger.current
    if (!f || (!f.drags && Math.abs(e.clientX - f.x) < DRAGS)) return
    if (!f.drags) e.currentTarget.setPointerCapture(e.pointerId)
    f.drags = true
    const [best] = [...e.currentTarget.querySelectorAll<HTMLElement>('a')]
      .map((a) => {
        const { left: x, width } = a.getBoundingClientRect()
        return { is: a.dataset.is, far: Math.abs(x + width / 2 - e.clientX) }
      })
      .sort((a, b) => a.far - b.far)
    if (!best?.is || best.is === over) return
    setOver(best.is)
    navigator.vibrate?.(5)
  }
  const up = (e: PointerEvent) => {
    dragged.current = !!finger.current?.drags
    finger.current = undefined
    setOver(undefined)
    if (dragged.current && over && over !== here && e.type === 'pointerup') to(over)
  }

  return (
    <>
      <Plus {...{ at, wide, open }}>
        <nav
          ref={row}
          className="wl-places"
          aria-label={t`Wallet`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onDragStart={(e) => e.preventDefault()}
        >
          <i />
          {PLACES.map(({ to: place, name, Icon, On = Icon }) => {
            const Now = place === is ? On : Icon
            return (
              <Link
                key={place}
                href={place}
                data-is={place}
                data-now={place === is || undefined}
                aria-current={place === here ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  if (!dragged.current) to(place)
                  dragged.current = false
                }}
              >
                {!wide && <Now size={23} />}
                {name}
              </Link>
            )
          })}
        </nav>
      </Plus>
      <Note />
    </>
  )
}

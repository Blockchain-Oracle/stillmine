/**
 * Everything they can start, one press from anywhere. The menu grows out of the button. Held down, it opens at once, and
 * the finger slides to a choice and lets go. It has an address, so Back closes it.
 */
import { t } from '@lingui/core/macro'
import { LEND, ROUNDS } from '@stillmine/core/config'
import { percent } from '@stillmine/core/say'
import { hasTrades } from '@stillmine/core/trade/query'
import { type PointerEvent, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { Bridge, Down, Plant, Plus as Sign, Swap, Up } from '../icons/bold.tsx'
import { Trend } from '../icons/bold-market.tsx'
import type { Icon } from '../icons/few.tsx'
import { laterWords, withWords } from '../language.tsx'
import { Button } from '../parts.tsx'
import { leave } from './above.ts'
import { useHome, useLends, useSaved, useStranger, useVisits } from './bindings.tsx'
import { useOpen } from './frame.tsx'
import { later } from './later.tsx'
import { note } from './note.tsx'
import { MANY, MOST } from './perps/at.ts'
import { timesOf } from './perps/words.ts'
import { NextIn } from './rounds/clock.ts'
import { type Start, useStarts } from './starts.ts'

/** A round they're in. Its code comes once Home stands. */
export const around = withWords(() => import('./rounds/around.tsx'), laterWords)
const PlusRing = later(() => around().then((m) => m.PlusRing), true)
const RunRows = later(() => around().then((m) => m.RunRows))

/** This long a press is a hold. */
const HOLD = 260

/** Milliseconds until the menu can't be seen anymore. */
const FADES = 260

/** Fine rings around the plus, waved as they are on a banknote. */
const ROSETTE = Array.from({ length: 16 }, (_, k) => {
  const [far, turn] = [70 + 44 * k, 0.55 * k]
  const points = Array.from({ length: 121 }, (_, i) => {
    const a = (i / 120) * 2 * Math.PI
    const r = far * (1 + 0.045 * Math.cos(9 * a + turn))
    return `${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`
  })
  return `M${points.join('L')}`
}).join('')

/** What a finger that slides over the menu is on. */
const under = (e: PointerEvent) =>
  document
    .elementFromPoint(e.clientX, e.clientY)
    ?.closest<HTMLElement>('.wl-start [data-start]:not([aria-disabled="true"])') ?? undefined

/** `children`: the bar it stands in the middle of. */
export function Plus({
  at,
  wide,
  open,
  children,
}: {
  at: string
  wide: boolean
  open: boolean
  children: ReactNode
}) {
  const { data: home } = useHome()
  const { network } = useSaved()
  const lends = useLends()(LEND[network].borrows)
  const [, go] = useLocation()
  const opens = useOpen()
  const start = useStarts()
  const menu = useRef<HTMLDivElement>(null)
  const plus = useRef<HTMLButtonElement>(null)
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined)
  const held = useRef(false)
  /** The press that ends a hold isn't a press of its own. */
  const skips = useRef(false)
  const over = useRef<HTMLElement>(undefined)
  const byKey = useRef(false)
  const visits = useVisits()
  const perps = hasTrades(network)
  // Also without a wallet on this network: something of theirs may still run on the other one.
  const mine = !useStranger()
  const most = timesOf(MOST)
  const empty = !!home && !home.opened && !visits

  // What runs in the menu runs only while it can be seen. It's on every page, closed.
  const [lasts, setLasts] = useState(open)
  useEffect(() => {
    if (open) return setLasts(true)
    const id = setTimeout(() => setLasts(false), FADES)
    return () => clearTimeout(id)
  }, [open])
  const shows = open || lasts

  const close = () => void (leave() || go(at, { replace: true }))
  const shut = useRef(close)
  shut.current = close
  useEffect(() => {
    if (!open) {
      if (menu.current?.contains(document.activeElement)) plus.current?.focus()
      return
    }
    const all = () => [...(menu.current?.querySelectorAll<HTMLElement>('button') ?? []), plus.current]
    if (byKey.current) all()[0]?.focus()
    const press = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return shut.current()
      if (e.key !== 'Tab') return
      const list = all()
      const now = list.indexOf(document.activeElement as HTMLElement)
      e.preventDefault()
      list[(now + (e.shiftKey ? -1 : 1) + list.length) % list.length]?.focus()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [open])

  const aim = (el: HTMLElement | undefined) => {
    if (el === over.current) return
    over.current?.removeAttribute('data-over')
    over.current = el
    if (!el) return
    el.setAttribute('data-over', '')
    navigator.vibrate?.(6)
  }
  const down = (e: PointerEvent<HTMLElement>) => {
    skips.current = false
    if (open || (e.pointerType === 'mouse' && e.button)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    hold.current = setTimeout(() => {
      held.current = true
      byKey.current = false
      navigator.vibrate?.(8)
      opens('/plus')
    }, HOLD)
  }
  const up = (e: PointerEvent) => {
    clearTimeout(hold.current)
    if (!held.current) return
    held.current = false
    skips.current = true
    const el = over.current
    aim(undefined)
    if (el && e.type === 'pointerup') el.click()
  }

  const press = (what: Start) => () => start(what, { from: at, replace: true })
  const first = t`Add money first`
  /** What can't be done yet is there, faint, and says why. */
  const one = (what: Start, waits: boolean) => ({
    type: 'button' as const,
    'data-start': what,
    'aria-disabled': waits || undefined,
    onClick: waits ? () => note(first) : press(what),
  })
  const four: [what: Start, name: string, Icon: Icon, waits: boolean][] = [
    ['pay', t`Pay`, Up, empty],
    ['paid', t`Get paid`, Down, false],
    ['swap', t`Swap`, Swap, empty],
    ['bridge', t`Bridge`, Bridge, false],
  ]
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Escape, Back and the button itself close it too */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the same */}
      <div className="wl-veil" data-on={open || undefined} onClick={close}>
        <svg aria-hidden="true">
          <path d={ROSETTE} />
        </svg>
      </div>
      <div className="wl-bar">
        {children}
        <button
          ref={plus}
          type="button"
          className="wl-plus"
          data-is="plus"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={open ? t`Close` : t`Start something`}
          onPointerDown={down}
          onPointerMove={(e) => held.current && aim(under(e))}
          onPointerUp={up}
          onPointerCancel={up}
          onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => {
            if (skips.current) {
              skips.current = false
              return
            }
            byKey.current = e.detail === 0
            if (open) close()
            else opens('/plus')
          }}
        >
          <Sign size={wide ? 20 : 22} />
          {mine && (
            <Suspense>
              <PlusRing />
            </Suspense>
          )}
        </button>
      </div>
      <div
        ref={menu}
        className="wl-start"
        role="dialog"
        aria-label={t`Start something`}
        data-on={open || undefined}
        inert={!open}
      >
        {mine && shows && (
          <Suspense>
            <RunRows at={at} />
          </Suspense>
        )}
        {empty && (
          <div className="wl-start-first">
            <p>{t`Add money first. Then you can pay, swap and earn.`}</p>
            <Button onClick={press('add')}>{t`Add money`}</Button>
          </div>
        )}
        <div className="wl-start-four">
          {four.map(([what, name, Icon, waits]) => (
            <button key={what} {...one(what, waits)}>
              <span>
                <Icon size={23} />
              </span>
              {name}
            </button>
          ))}
        </div>
        {ROUNDS[network] && (
          <button className="wl-start-row" {...one('round', empty)}>
            <span className="wl-ways">
              <Up size={17} />
              <Down size={17} />
            </span>
            <span className="sc-what">
              <b>{t`Up or Down`}</b>
              <small>{shows && <NextIn />}</small>
            </span>
          </button>
        )}
        {perps && (
          <button className="wl-start-row" {...one('perps', empty)}>
            <span>
              <Trend size={21} />
            </span>
            <span className="sc-what">
              <b>{t`Perps`}</b>
              <small>{t`Long or short ${MANY} coins, up to ${most}`}</small>
            </span>
          </button>
        )}
        <button className="wl-start-row" {...one('earn', empty)}>
          <span>
            <Plant size={21} />
          </span>
          <span className="sc-what">
            <b>{t`Earn`}</b>
            <small>{lends === undefined ? t`Lend, or borrow` : t`${percent(lends, 1)} a year on USDC`}</small>
          </span>
        </button>
      </div>
    </>
  )
}

/** One line of Explore. A press opens it, and holding it puts it on the watchlist without opening anything. */
import { plural, t } from '@lingui/core/macro'
import { moved, type Order, type Thing } from '@stillmine/core/market'
import { locale, ltr, percent } from '@stillmine/core/say'
import { type PointerEvent, type ReactNode, useRef } from 'react'
import { Seal } from '../../icons/bold.tsx'
import { Starred } from '../../icons/bold-market.tsx'
import { useMoney, useSaved, useStars } from '../bindings.tsx'
import { note } from '../note.tsx'
import { onlyPerp } from '../perps/at.ts'
import { Moved } from '../pieces.tsx'
import { Spark, ThingLogo } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'

/** The coin itself, or long and short on it. Those are two pages, so a list can have both. */
export type As = 'coin' | 'perp'
/** How a list calls the row that stands open. */
export const keyOf = (it: Pick<Thing, 'id'>, as?: As) => (as === 'perp' ? `~${it.id}` : it.id)

/** What a list needs to know about the page it's on. */
export interface Listing {
  onOpen: (it: Thing, as?: As) => void
  /** The one that stands open beside the list, on a computer. */
  opened?: string | undefined
  /** Others use its name too, and this is the real one. */
  sealed?: boolean | undefined
}

/** Held this long it isn't a press anymore. A finger that goes this far is reading on. */
const [HOLDS, STRAYS] = [480, 9]
function useStarByHolding(it: Thing) {
  const [stars, press] = useStars()
  const on = stars.includes(it.id)
  const finger = useRef<{ x: number; y: number; id: ReturnType<typeof setTimeout> }>(undefined)
  const held = useRef(false)
  const stop = () => {
    clearTimeout(finger.current?.id)
    finger.current = undefined
  }
  const name = nameOf(it)
  return {
    on,
    /** It was held, so letting go doesn't open it as well. */
    wasHeld: () => held.current,
    hand: {
      onPointerDown: (e: PointerEvent) => {
        stop()
        held.current = false
        if (e.pointerType === 'mouse') return
        const id = setTimeout(() => {
          held.current = true
          navigator.vibrate?.(12)
          press(it.id)
          note(on ? t`${name} is off your watchlist` : t`${name} is on your watchlist`)
        }, HOLDS)
        finger.current = { x: e.clientX, y: e.clientY, id }
      },
      onPointerMove: (e: PointerEvent) => {
        const f = finger.current
        if (f && Math.hypot(e.clientX - f.x, e.clientY - f.y) > STRAYS) stop()
      },
      onPointerUp: stop,
      onPointerCancel: stop,
    },
  }
}

/** The frame of a row, whatever it says. */
export function Row({
  of: it,
  as,
  small,
  badge,
  children,
  onOpen,
  opened,
  sealed,
}: Listing & {
  of: Thing
  as?: As | undefined
  small: ReactNode
  badge?: string | undefined
  children: ReactNode
}) {
  const { on, hand, wasHeld } = useStarByHolding(it)
  return (
    <li>
      <button
        type="button"
        className="sc-row ex-row"
        data-now={opened === keyOf(it, as) || undefined}
        onClick={() => !wasHeld() && onOpen(it, as)}
        onContextMenu={(e) => wasHeld() && e.preventDefault()}
        {...hand}
      >
        <ThingLogo of={it} plain={as === 'perp'} />
        <span className="sc-what">
          <b>
            <span>{nameOf(it)}</span>
            {sealed && (
              <i className="ex-seal" role="img" aria-label={t`The real one`}>
                <Seal size={16} />
              </i>
            )}
            {on && (
              <i className="ex-kept" role="img" aria-label={t`On your watchlist`}>
                <Starred size={14} />
              </i>
            )}
            {badge && <em>{badge}</em>}
          </b>
          <small>{small}</small>
        </span>
        {children}
      </button>
    </li>
  )
}

/** A name that says the same as the letters isn't said twice. */
const lettersOf = (it: Thing) => (it.code === it.name || it.code.length > 5 ? '' : it.code)
/** A price, what it did, and how much of it was traded today. `alike`: every row of the list is a perp, so none says it. */
export function PriceRow({
  of: it,
  by,
  as,
  alike,
  ...list
}: Listing & { of: Thing; by: Order; as?: As | undefined; alike?: boolean }) {
  const { price, rough } = useMoney()
  const { network } = useSaved()
  const letters = lettersOf(it)
  const volume = it.volume >= 1 && rough(it.volume)
  const { holders = 0, by: maker } = it
  const small =
    by === 'held' && holders
      ? plural(holders, { one: '# holds it', other: '# hold it' })
      : it.kind === 'cash' && maker
        ? t`${it.code}, by ${maker}`
        : [letters, volume && t`${volume} today`].filter(Boolean).join(', ') || maker
  const perp = as === 'perp' || (!as && !!onlyPerp(network, it))
  const badge = perp
    ? alike
      ? undefined
      : t`Perp`
    : it.rate && it.rate.how === 'lent'
      ? rateOf(it)
      : it.fresh
        ? t`New`
        : undefined
  return (
    <Row {...{ of: it, as, small, badge }} {...list}>
      <Spark of={it} />
      <span className="wl-worth">
        <b>{price(it.usd)}</b>
        {it.thin ? <small>{t`Hardly traded`}</small> : <Moved by={moved(it, '1D')} />}
      </span>
    </Row>
  )
}

export const rateOf = (it: Thing) => ltr(percent(it.rate?.own ?? 0, (it.rate?.own ?? 0) < 0.1 ? 2 : 1))
/** What pays, by what it pays. `put`: with so many dollars in it for a year. */
export function RateRow({ of: it, put, ...list }: Listing & { of: Thing; put?: number }) {
  const { money } = useMoney()
  const { in: unit = 'USD', own = 0, how } = it.rate ?? {}
  const called = new Intl.DisplayNames(locale(), { type: 'currency' }).of(unit.slice(0, 3)) ?? unit
  return (
    <Row of={it} small={how === 'lent' ? t`Lent out, with Blend` : `${it.code}, ${called}`} {...list}>
      <span className="wl-worth">
        <b>{rateOf(it)}</b>
        {put ? <small data-tone="in">{ltr(`+${money(put * own)}`)}</small> : <small>{t`a year`}</small>}
      </span>
    </Row>
  )
}
/** Everything that pays, the most first. */
export const paying = (things: readonly Thing[]) =>
  things.filter((it) => it.rate).sort((a, b) => (b.rate?.own ?? 0) - (a.rate?.own ?? 0))

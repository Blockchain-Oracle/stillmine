/**
 * How far XLM may fall before some of theirs is sold. A ruler from nothing to today's price: the tall marks are the room
 * there is. While they borrow, the border can be dragged, and further away means more XLM put down.
 */
import { t } from '@lingui/core/macro'
import { percent } from '@stillmine/core/say'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef } from 'react'
import { useMoney } from '../bindings.tsx'
import { Coin } from '../swap/note.tsx'

const XLM = { coin: 'native', at: 'stellar' } as const

export function Fall({
  sold,
  today,
  close,
  range,
  now,
  onPick,
}: {
  /** The price it's sold at. Nothing: nothing is owed, so nothing can be. */
  sold: number | undefined
  /** What XLM is at. Without it there's only the ruler. */
  today: number | undefined
  /** Said in red, before it happens. */
  close?: boolean
  /** The least and the most it can be set to, as a part of today's price. */
  range?: readonly [number, number] | undefined
  /** What they set it to. */
  now?: number
  onPick?: (fall: number) => void
}) {
  const { price } = useMoney()
  const box = useRef<HTMLDivElement>(null)
  const share = today ? Math.min(1, (sold ?? 0) / today) : 0.66
  // Said a little lower than it is, and never higher.
  const falls = Math.floor((1 - share) * 100) / 100
  const says = t`XLM can fall ${percent(falls, 0)}`
  const [low, high] = range ?? [0, 0]
  const may = !!onPick && !!range && high > low
  const pick = (fall: number) => onPick?.(Math.min(high, Math.max(low, Math.round(fall * 100) / 100)))
  const follow = (e: PointerEvent) => {
    const at = box.current?.getBoundingClientRect()
    if (at) pick(1 - (e.clientX - at.left) / at.width)
  }
  const keys = (e: KeyboardEvent) => {
    const from = now ?? falls
    // Further from today's price is safer, on either side of a page that's read from the right.
    const to = {
      ...{ ArrowUp: from + 0.01, ArrowLeft: from + 0.01, ArrowDown: from - 0.01, ArrowRight: from - 0.01 },
      ...{ Home: low, End: high },
    }[e.key]
    if (to === undefined) return
    e.preventDefault()
    pick(to)
  }
  return (
    <div className="mt" data-close={close || undefined} data-waits={!today || undefined}>
      <p className="mt-says">
        <b>{today ? (sold ? says : t`None of it can be sold`) : '\u00a0'}</b>
        {!!sold && <small>{t`Then some of yours is sold, to pay this back`}</small>}
      </p>
      <div
        ref={box}
        className="mt-rule"
        dir="ltr"
        style={{ '--sold': share } as CSSProperties}
        {...(may && {
          ...{ role: 'slider', tabIndex: 0, 'aria-label': t`How far XLM may fall` },
          ...{ 'aria-valuemin': Math.round(low * 100), 'aria-valuemax': Math.round(high * 100) },
          ...{ 'aria-valuenow': Math.round(falls * 100), 'aria-valuetext': says },
          onPointerDown: (e: PointerEvent) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            if (box.current) box.current.dataset.held = ''
            follow(e)
          },
          onPointerMove: (e: PointerEvent) => box.current?.dataset.held !== undefined && follow(e),
          onPointerUp: () => delete box.current?.dataset.held,
          onPointerCancel: () => delete box.current?.dataset.held,
          onKeyDown: keys,
        })}
      >
        <i className="mt-gone" />
        <i className="mt-room" />
        {!!sold && !!today && <i className="mt-edge" data-may={may || undefined} />}
        <Coin of={XLM} size={26} />
      </div>
      <p className="mt-ends" dir="ltr">
        <span dir="auto">{sold && today ? t`Sold at ${price(sold)}` : '\u00a0'}</span>
        <span dir="auto">{today ? t`Today ${price(today)}` : '\u00a0'}</span>
      </p>
    </div>
  )
}

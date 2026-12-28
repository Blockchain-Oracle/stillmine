/**
 * How far XLM may fall before some of theirs is sold. A ruler from nothing to today's price: the tall marks are the room
 * there is. While they borrow, the border can be dragged, and further away means more XLM put down.
 */
import { t } from '@lingui/core/macro'
import { percent } from '@stillmine/core/say'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import { useMoney } from '../bindings.tsx'
import { Coin } from '../swap/note.tsx'

const XLM = { coin: 'native', at: 'stellar' } as const
/** How long the border takes to where it's set. */
const GOES_MS = 520

/** A part that goes to where it's set, as a needle does. Under a finger it's there at once. */
function useGoes(to: number, held: boolean): number {
  const [at, put] = useState(to)
  const now = useRef(to)
  useEffect(() => {
    const from = now.current
    const set = (v: number) => {
      now.current = v
      put(v)
    }
    if (held || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return set(to)
    const start = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.min(1, Math.max(0, time - start) / GOES_MS)
      set(part < 1 ? from + (to - from) * (1 - (1 - part) ** 4) : to)
      if (part < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [to, held])
  return at
}

/** The marks up to the price it's sold at, and those from there to today's, which get taller. */
function marksOf(share: number, many: number, high: number) {
  const [foot, low] = [high - 3, high * 0.7]
  let [gone, room] = ['', '']
  for (let i = 0; i <= many; i++) {
    const at = i / many
    const x = (at * 100).toFixed(2)
    if (at < share) gone += `M${x} ${low}V${foot}`
    else {
      const part = share < 1 ? (at - share) / (1 - share) : 0
      room += `M${x} ${(high * (0.6 - 0.5 * part)).toFixed(1)}V${foot}`
    }
  }
  return { gone, room }
}

export function Fall({
  sold,
  today,
  close,
  range,
  now,
  onPick,
  short,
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
  /** On a card: low, beside its words. */
  short?: boolean
}) {
  const { price } = useMoney()
  const box = useRef<HTMLDivElement>(null)
  const [held, hold] = useState(false)
  const share = today ? Math.min(1, (sold ?? 0) / today) : 0.66
  const at = useGoes(share, held)
  // Said a little lower than it is, and never higher.
  const falls = Math.floor((1 - share) * 100) / 100
  const says = t`XLM can fall ${percent(falls, 0)}`
  const [low, high] = range ?? [0, 0]
  const may = !!onPick && !!range && high > low
  const pick = (fall: number) => onPick?.(Math.min(high, Math.max(low, Math.round(fall * 100) / 100)))
  const follow = (e: PointerEvent) => {
    const its = box.current?.getBoundingClientRect()
    if (its) pick(1 - (e.clientX - its.left) / its.width)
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
  const tall = short ? 40 : 52
  const { gone, room } = marksOf(at, short ? 20 : 46, tall)
  const soldAt = sold && today ? t`Sold at ${price(sold)}` : '\u00a0'
  return (
    <div
      className="mt"
      data-close={close || undefined}
      data-waits={!today || undefined}
      data-short={short || undefined}
    >
      <p className="mt-says">
        <b>{today ? (sold ? says : t`None of it can be sold`) : '\u00a0'}</b>
        {short ? (
          <small>{soldAt}</small>
        ) : (
          !!sold && <small>{t`Then some of yours is sold, to pay this back`}</small>
        )}
      </p>
      <div
        ref={box}
        className="mt-rule"
        dir="ltr"
        style={{ '--sold': at } as CSSProperties}
        data-held={held || undefined}
        {...(may && {
          ...{ role: 'slider', tabIndex: 0, 'aria-label': t`How far XLM may fall` },
          ...{ 'aria-valuemin': Math.round(low * 100), 'aria-valuemax': Math.round(high * 100) },
          ...{ 'aria-valuenow': Math.round(falls * 100), 'aria-valuetext': says },
          onPointerDown: (e: PointerEvent) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            hold(true)
            follow(e)
          },
          onPointerMove: (e: PointerEvent) => held && follow(e),
          onPointerUp: () => hold(false),
          onPointerCancel: () => hold(false),
          onKeyDown: keys,
        })}
      >
        <svg viewBox={`0 0 100 ${tall}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="mt-gone" d={gone} vectorEffect="non-scaling-stroke" />
          <path className="mt-room" d={room} vectorEffect="non-scaling-stroke" />
        </svg>
        {!!sold && !!today && <i className="mt-edge" data-may={may || undefined} />}
        <Coin of={XLM} size={short ? 22 : 26} />
      </div>
      {!short && (
        <p className="mt-ends" dir="ltr">
          <span dir="auto">{soldAt}</span>
          <span dir="auto">{today ? t`Today ${price(today)}` : '\u00a0'}</span>
        </p>
      )}
    </div>
  )
}

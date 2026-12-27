/** Our own keys for an amount: on the website when it's held in a hand, and in the phone app. */
import { t } from '@lingui/core/macro'
import { fingers, keyAt } from '@stillmine/core/send/fingers'
import { type TouchEvent, useLayoutEffect, useRef, useState } from 'react'
import { Backspace } from '../../icons.tsx'

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

export function Keys({ of: a }: { of: { point: string; press: (key: string) => void } }) {
  const press = useRef(a.press)
  useLayoutEffect(() => {
    press.current = a.press
  })
  const [on] = useState(() => fingers((key) => press.current(key)))
  const keys = [...DIGITS, a.point, '0', 'erase']
  // Found by where it is: Android tells only the key under the first finger, also about the second.
  const each =
    (tell: (finger: number, at: readonly [number, number], room: DOMRect) => void) => (e: TouchEvent) => {
      const room = e.currentTarget.getBoundingClientRect()
      for (const f of Array.from(e.changedTouches)) tell(f.identifier, [f.clientX, f.clientY], room)
    }
  return (
    <fieldset
      className="sc-keys"
      aria-label={t`Numbers`}
      onTouchStart={each((finger, at, room) => on.down(finger, keyAt(keys, at, room), at))}
      onTouchEnd={each(on.up)}
      onTouchCancel={each(on.gone)}
    >
      {keys.map((key) => (
        <button
          key={key}
          type="button"
          aria-label={key === 'erase' ? t`Delete` : undefined}
          // The cursor stays in the amount.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => on.click(key)}
        >
          {key === 'erase' ? <Backspace size={26} /> : key}
        </button>
      ))}
    </fieldset>
  )
}

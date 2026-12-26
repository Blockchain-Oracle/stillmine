/** The amount while it's typed, in the very place and size it keeps afterwards, and our own keys for a phone. */
import { t } from '@lingui/core/macro'
import { locale } from '@stillmine/core/say'
import {
  changed,
  cursorIn,
  erasedAhead,
  pastedAmount,
  pointIn,
  pressed,
  showTyped,
  type Typed,
} from '@stillmine/core/send/typing'
import {
  type CSSProperties,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Backspace } from '../../icons.tsx'

/**
 * A finger, and room for keys that don't cover anything. Anyone else has a keyboard, or their phone's own. `tall`: the
 * least height for it, in pixels.
 */
export function useKeys(tall = 620) {
  const touch = `(pointer: coarse) and (min-height: ${tall}px) and (max-width: 819px)`
  const watch = useCallback(
    (tell: () => void) => {
      const m = matchMedia(touch)
      m.addEventListener('change', tell)
      return () => m.removeEventListener('change', tell)
    },
    [touch],
  )
  return useSyncExternalStore(watch, () => matchMedia(touch).matches)
}
const byHand = () => matchMedia('(pointer: coarse)').matches

export function useAmount(value: string, onChange: (text: string) => void) {
  const box = useRef<HTMLInputElement>(null)
  const [at, setAt] = useState({ n: value.length })
  const point = pointIn(locale())
  const shown = showTyped(value, locale())
  const take = (next: Typed) => {
    onChange(next.value)
    setAt({ n: next.at })
  }
  return {
    ...{ box, value, shown, point, take, at },
    press: (key: string) => {
      const el = box.current
      const here = el && document.activeElement === el
      const [from, to] = here ? [el.selectionStart ?? 0, el.selectionEnd ?? 0] : [shown.length, shown.length]
      take(pressed(shown, from, to, key, point))
    },
  }
}
type Amount = ReturnType<typeof useAmount>

export function TypedCoins({
  of: a,
  code,
  wrong,
  keys,
  waits,
}: {
  of: Amount
  code: string
  wrong: boolean
  /** Ours are on the page, so the phone's own stay away. */
  keys: boolean
  /** A tab, which they may only be looking at: a phone's keyboard comes when they press the number. */
  waits?: boolean
}) {
  const { box, shown, at, point } = a
  // The marks between groups move as digits come, so the cursor is put back behind the same digit.
  // biome-ignore lint/correctness/useExhaustiveDependencies: after every change, also one that left the amount as it was
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    if (el.value !== shown) el.value = shown
    const i = cursorIn(shown, at.n, point)
    el.setSelectionRange(i, i)
  }, [at])
  const wide = (shown || '0').length + (code.length + 1) * 0.5
  return (
    <label className="sc-money sc-typed" style={{ '--signs': wide } as CSSProperties}>
      <span dir="ltr">
        <span>
          <span aria-hidden="true">{shown || '0'}</span>
          <input
            ref={box}
            // biome-ignore lint/a11y/noAutofocus: the page has one question, and this is its answer
            autoFocus={!waits || !byHand()}
            inputMode={keys ? 'none' : 'decimal'}
            enterKeyHint="next"
            autoComplete="off"
            placeholder="0"
            aria-label={t`Amount in ${code}`}
            aria-invalid={wrong}
            value={shown}
            onPaste={(e) => {
              e.preventDefault()
              const el = e.currentTarget
              const came = pastedAmount(e.clipboardData.getData('text'), locale())
              const [from, to] = [el.selectionStart ?? 0, el.selectionEnd ?? 0]
              a.take(pressed(shown, from, to, came, point))
            }}
            onChange={(e) => {
              const { inputType, data } = e.nativeEvent as InputEvent
              const el = e.currentTarget
              const end = el.selectionStart ?? el.value.length
              a.take(
                inputType === 'deleteContentForward'
                  ? erasedAhead(shown, el.value, end, point)
                  : changed(el.value, end, data, point),
              )
            }}
          />
        </span>
        <i>{` ${code}`}</i>
      </span>
    </label>
  )
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
export const Keys = ({ of: a }: { of: Amount }) => (
  <fieldset className="sc-keys" aria-label={t`Numbers`}>
    {[...DIGITS, a.point, '0', 'erase'].map((key) => (
      <button
        key={key}
        type="button"
        aria-label={key === 'erase' ? t`Delete` : undefined}
        // The cursor stays in the amount.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => a.press(key)}
      >
        {key === 'erase' ? <Backspace size={26} /> : key}
      </button>
    ))}
  </fieldset>
)

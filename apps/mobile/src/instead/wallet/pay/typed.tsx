/**
 * The amount while it's typed. With our own keys on the page nothing is typed in a field, so the digits are drawn, with a
 * cursor behind them. A phone too small for them brings its own keyboard, and then it's a real field.
 */
import { t } from '@lingui/core/macro'
import { locale } from '@stillmine/core/say'
import { changed, pastedAmount, pointIn, pressed, showTyped, type Typed } from '@stillmine/core/send/typing'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated } from 'react-native'
import { inTurn } from '../../../draw/hand.ts'
import { isStill } from '../../../draw/moves.tsx'
import { useHere } from '../../../draw/page.tsx'

export { Keys } from '../../../../../../packages/ui/src/wallet/pay/keys.tsx'
export { useKeys } from '../../../../../../packages/ui/src/wallet/pay/typed.tsx'

export function useAmount(value: string, onChange: (text: string) => void) {
  const point = pointIn(locale())
  const shown = showTyped(value, locale())
  const now = useRef<(key: string) => void>(undefined)
  now.current = (key) => onChange(pressed(shown, shown.length, shown.length, key, point).value)
  // Each key goes on from what the one before it left.
  const press = useCallback((key: string) => inTurn(() => now.current?.(key)), [])
  /** A part of what they have, or all of it. The cursor is always at the end here. */
  const take = (next: Typed) => onChange(next.value)
  return { value, shown, point, press, take, onChange }
}

export function TypedInput({
  of: { shown, point, onChange },
  code,
  wrong,
  keys,
  waits,
  id,
}: {
  of: ReturnType<typeof useAmount>
  code: string
  wrong: boolean
  keys: boolean
  waits?: boolean
  id?: string
}) {
  if (!keys)
    return (
      <input
        id={id}
        // biome-ignore lint/a11y/noAutofocus: the page asks for one thing, and this is where it's typed
        autoFocus={!waits}
        inputMode="decimal"
        enterKeyHint="next"
        placeholder="0"
        aria-label={t`Amount in ${code}`}
        aria-invalid={wrong}
        value={shown}
        onChange={(e) => {
          const { value } = e.currentTarget
          // A digit or two were typed or erased. More than that came from somewhere else at once.
          const typed = Math.abs(value.length - shown.length) < 3
          const came = value.startsWith(shown) ? value.slice(shown.length) : ''
          onChange(typed ? changed(value, value.length, came, point).value : pastedAmount(value, locale()))
        }}
      />
    )
  return (
    <span className="ty" role="status" aria-label={`${t`Amount in ${code}`}: ${shown || '0'}`}>
      {!shown && <Cursor />}
      <span className={shown ? undefined : 'ty-none'}>{shown || '0'}</span>
      {!!shown && <Cursor />}
    </span>
  )
}
/** Where the next digit goes, as tall as they are. It takes no room, so nothing moves when it leaves. */
export function Cursor() {
  const { size, color } = useHere().node.drawn.letters
  const [seen] = useState(() => new Animated.Value(1))
  useEffect(() => {
    if (isStill()) return
    const to = (toValue: number) =>
      Animated.timing(seen, { toValue, duration: 90, delay: 440, useNativeDriver: true })
    const run = Animated.loop(Animated.sequence([to(0), to(1)]))
    run.start()
    return () => run.stop()
  }, [seen])
  return (
    <Animated.View
      style={{
        width: 2.5,
        height: size * 0.8,
        marginStart: 1,
        marginEnd: -3.5,
        borderRadius: 2,
        backgroundColor: color,
        opacity: seen,
      }}
    />
  )
}

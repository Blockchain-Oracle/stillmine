/** The amount while it's typed, in the very place and size it keeps afterwards. On a phone it's always typed with our keys. */
import { t } from '@lingui/core/macro'
import { locale } from '@stillmine/core/say'
import { pointIn, pressed, showTyped } from '@stillmine/core/send/typing'
import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react'
import { Animated } from 'react-native'
import { inTurn } from '../../../draw/hand.ts'
import { useHere } from '../../../draw/page.tsx'

export const useKeys = () => true

export function useAmount(value: string, onChange: (text: string) => void) {
  const point = pointIn(locale())
  const shown = showTyped(value, locale())
  const now = useRef<(key: string) => void>(undefined)
  now.current = (key) => onChange(pressed(shown, shown.length, shown.length, key, point).value)
  // Each key goes on from what the one before it left.
  const press = useCallback((key: string) => inTurn(() => now.current?.(key)), [])
  return { value, shown, point, press }
}
type Amount = ReturnType<typeof useAmount>

/** Its parts stand in a line by themselves, because one of them isn't a word. */
const LINE = { display: 'flex', alignItems: 'baseline' }
/**
 * A phone writes an amount lower than where it says its line is, by a tenth of its size: half of what the line's height
 * leaves over. What stands beside it goes down as far: the cursor all the way, and the coin, which is written lower
 * itself, by what's left.
 */
const LOWER = 0.1
const COIN = { position: 'relative', top: `${LOWER * (1 / 0.46 - 1)}em` } as const
const FAINT = { color: 'color-mix(in srgb, currentColor 50%, transparent)' }
export function TypedCoins({ of: { shown }, code }: { of: Amount; code: string }) {
  const wide = (shown || '0').length + (code.length + 1) * 0.5
  return (
    <div className="sc-money" style={{ '--signs': wide } as CSSProperties}>
      <span dir="ltr" style={LINE} role="status" aria-label={`${t`Amount in ${code}`}: ${shown || '0'}`}>
        {!shown && <Cursor />}
        {shown || <span style={FAINT}>0</span>}
        {shown && <Cursor />}
        <i style={COIN}>{` ${code}`}</i>
      </span>
    </div>
  )
}
/** Where the next digit goes, as tall as they are. It takes no room, so nothing moves when it leaves. */
function Cursor() {
  const { size, color } = useHere().node.drawn.letters
  const [seen] = useState(() => new Animated.Value(1))
  useEffect(() => {
    const to = (toValue: number) =>
      Animated.timing(seen, { toValue, duration: 90, delay: 440, useNativeDriver: true })
    const run = Animated.loop(Animated.sequence([to(0), to(1)]))
    run.start()
    return () => run.stop()
  }, [seen])
  return (
    <Animated.View
      style={{
        top: size * LOWER,
        width: 2.5,
        height: size * 0.74,
        marginStart: 1,
        marginEnd: -3.5,
        borderRadius: 2,
        backgroundColor: color,
        opacity: seen,
      }}
    />
  )
}

export { Keys } from '../../../../../../packages/ui/src/wallet/pay/keys.tsx'

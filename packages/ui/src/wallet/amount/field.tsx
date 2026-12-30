/**
 * The amount itself: large, with the phone's own keyboard under it. A press picks it whole, so the first key replaces it,
 * and after that they write at its end. The real field lies over the drawn number and can't be seen. The phone app has a
 * field of its own.
 */
import { locale } from '@stillmine/core/say'
import { changed, pastedAmount, pointIn, showTyped } from '@stillmine/core/send/typing'
import { type CSSProperties, useEffect, useRef, useState } from 'react'

/** What Safari and the others call putting something in, or taking something away. */
const WRITES = /^(insertText|insertFromPaste|insertReplacementText|delete)/
/** More signs than this and it's written smaller, and past the second smaller again. */
const [LONG, LONGEST] = [8, 12]
/** Pressing one of these leaves the keyboard where it is. */
export const KEEPS = 'data-keeps'

export interface FieldProps {
  /** The digits, with a point: "12.5". */
  text: string
  /** Their money's own sign, on the side where they write it. */
  before: string
  /** Smaller, after it: a coin's name, or the sign of money that's written behind. */
  after: string
  label: string
  over: boolean
  /** It was turned round, so it comes in from the other side. */
  turns: boolean
  onType: (text: string) => void
}
export function Field({ text, before, after, label, over, turns, onType }: FieldProps) {
  const box = useRef<HTMLInputElement>(null)
  const [here, setHere] = useState(false)
  const [all, setAll] = useState(false)
  const point = pointIn(locale())
  const shown = showTyped(text, locale())
  const signs = before.length + (shown || '0').length + after.length * 0.7

  const now = useRef({ all, onType })
  now.current = { all, onType }
  // Safari puts the first key behind what's picked when the text was changed by us, so it's taken before it gets there.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const first = (e: InputEvent) => {
      if (!now.current.all) return
      setAll(false)
      if (!WRITES.test(e.inputType)) return
      e.preventDefault()
      const came = e.data ?? e.dataTransfer?.getData('text') ?? ''
      now.current.onType(
        e.inputType.startsWith('delete') ? '' : pastedAmount(came, locale()) || firstOf(came),
      )
    }
    el.addEventListener('beforeinput', first)
    return () => el.removeEventListener('beforeinput', first)
  }, [])
  // A finger anywhere else puts the keyboard away. The slide and the quick amounts work with it open.
  useEffect(() => {
    if (!here) return
    const away = (e: globalThis.PointerEvent) => {
      const at = e.target as Element
      if (e.pointerType === 'touch' && !at.closest(`.am-sum, .sl, [${KEEPS}]`)) box.current?.blur()
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [here])
  // They write at the end, wherever the finger came down.
  const toEnd = () => box.current?.setSelectionRange(shown.length, shown.length)
  return (
    <label
      className="am-sum"
      data-none={!text || undefined}
      data-over={over || undefined}
      data-all={(here && all && !!text) || undefined}
      data-long={signs > LONGEST ? 'most' : signs > LONG ? 'more' : undefined}
      style={{ '--signs': Math.ceil(signs) } as CSSProperties}
    >
      <span key={before + after} className="am-digits" data-turns={turns || undefined} aria-hidden="true">
        <b>
          {before}
          {shown || '0'}
        </b>
        <i />
        {after && <small dir="ltr">{after}</small>}
      </span>
      <input
        ref={box}
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        autoCorrect="off"
        aria-label={label}
        aria-invalid={over}
        value={shown}
        onFocus={() => [setHere(true), setAll(true)]}
        onBlur={() => [setHere(false), setAll(false)]}
        onClick={toEnd}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') {
            // Escape leaves the number, and only then whatever it stands in.
            e.stopPropagation()
            e.currentTarget.blur()
          }
          if (e.key.startsWith('Arrow')) setAll(false)
        }}
        onPaste={(e) => {
          e.preventDefault()
          setAll(false)
          onType(pastedAmount(e.clipboardData.getData('text'), locale()))
        }}
        onChange={(e) => {
          const { value, selectionStart } = e.currentTarget
          const { data } = e.nativeEvent as InputEvent
          setAll(false)
          onType(changed(value, selectionStart ?? value.length, data, point).value)
        }}
      />
    </label>
  )
}
/** A point alone is the start of "0.5". */
const firstOf = (came: string) => (/^[.,٫]$/.test(came) ? '0.' : '')

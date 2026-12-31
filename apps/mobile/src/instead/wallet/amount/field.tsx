/**
 * The amount itself, with the phone's own keyboard under it. The real field lies over the drawn number and can't be seen.
 * A press picks it whole, so the first key replaces it, and after that they write at its end.
 */
import { locale } from '@stillmine/core/say'
import { changed, pastedAmount, pointIn, showTyped } from '@stillmine/core/send/typing'
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { type FieldProps, KEEPS } from '../../../../../../packages/ui/src/wallet/amount/field.tsx'
import { Cursor } from '../pay/typed.tsx'

export { type FieldProps, KEEPS }

/** More signs than this and it's written smaller, and past the second smaller again. */
const [LONG, LONGEST] = [8, 12]

export function Field({ text, before, after, label, over, onType }: FieldProps) {
  const box = useRef<HTMLInputElement>(null)
  const [here, setHere] = useState(false)
  const [all, setAll] = useState(false)
  const point = pointIn(locale())
  const shown = showTyped(text, locale())
  const signs = before.length + (shown || '0').length + after.length * 0.7
  useEffect(() => {
    if (!here) return
    const el = box.current
    return () => el?.blur()
  }, [here])
  /** What was handed on last. A busy phone tells of several keys before it draws again, and each goes on from the last. */
  const last = useRef(text)
  last.current = text
  /** What was there when it was picked, and what the phone's field has in it since, which hears of a change a moment late. */
  const picked = useRef<{ old: string; has: string }>(undefined)
  const pick = () => {
    const old = showTyped(last.current, locale())
    picked.current = { old, has: old }
    setAll(true)
  }
  const read = (value: string) => {
    const was = showTyped(last.current, locale())
    const over = picked.current
    const first = !!over && over.has === over.old
    const came = over && value.startsWith(over.has) ? value.slice(over.has.length) : ''
    if (over && came) {
      const had = first ? '' : was
      over.has = value
      if (first && came.length > 1) return pastedAmount(came, locale())
      return changed(had + came, had.length + came.length, came, point).value
    }
    picked.current = undefined
    // Taken away from what was picked whole. Anything else was put in its place at once.
    if (first && was.startsWith(value)) return ''
    // One key more or less was pressed. Anything else came from somewhere else at once.
    if (Math.abs(value.length - was.length) > 1) return pastedAmount(value, locale())
    return changed(value, value.length, value.startsWith(was) ? value.slice(was.length) : '', point).value
  }
  const type = (value: string) => {
    setAll(false)
    last.current = read(value)
    onType(last.current)
  }
  return (
    <label
      className="am-sum"
      data-none={!text || undefined}
      data-over={over || undefined}
      data-all={(here && all && !!text) || undefined}
      data-long={signs > LONGEST ? 'most' : signs > LONG ? 'more' : undefined}
      style={{ '--signs': Math.ceil(signs) } as CSSProperties}
    >
      <span className="am-digits" aria-hidden="true">
        <b>
          {before}
          {shown || '0'}
        </b>
        {here && !(all && text) && <Cursor />}
        {after && <small dir="ltr">{after}</small>}
      </span>
      <input
        ref={box}
        inputMode="decimal"
        enterKeyHint="done"
        autoCorrect="off"
        aria-label={label}
        aria-invalid={over}
        value={shown}
        onFocus={() => [setHere(true), pick()]}
        onBlur={() => [setHere(false), setAll(false)]}
        onChange={(e) => type(e.currentTarget.value)}
      />
    </label>
  )
}

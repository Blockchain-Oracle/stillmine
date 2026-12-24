/** Where recovery words or a secret key are typed. Nothing in it is saved, sent, checked for spelling or remembered. */
import { putWord, readTyped } from '@stillmine/core/bring/words'
import { typedProblem } from '@stillmine/core/words'
import { type ReactNode, useRef, useState } from 'react'
import { Wrong } from './pieces.tsx'

export function useTyped() {
  const [text, setText] = useState('')
  const [left, setLeft] = useState(false)
  return { text, setText, setLeft, typed: readTyped(text, left) }
}

/** Password managers would offer to save it. Each has its own way of being told no. */
const NOT_A_PASSWORD = { 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true }

export function WordsField({
  of: { text, setText, setLeft, typed },
  wrong,
  onEnter,
  children,
}: {
  of: ReturnType<typeof useTyped>
  /** Something found out after looking, shown in the same place. */
  wrong?: string
  onEnter: () => void
  /** What to say while nothing is wrong. */
  children: ReactNode
}) {
  const [shown, setShown] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const hint = 'Recovery words or secret key'
  const put = (next: string) => {
    setText(next)
    field.current?.focus()
  }
  const paste = async () => {
    const found = await navigator.clipboard.readText().catch(() => '')
    if (!found) return
    put(found)
    // Any other app can read what was copied, so it doesn't stay there.
    if (['words', 'secret'].includes(readTyped(found, true).is))
      void navigator.clipboard.writeText('').catch(() => undefined)
  }
  const says = typedProblem(typed, shown)?.text ?? wrong
  const offers: [string, () => void][] =
    typed.is === 'wrong-word'
      ? typed.near.map((w) => [w, () => put(putWord(text, typed.at, w))])
      : typed.is === 'more'
        ? typed.next.map((w) => [w, () => put(`${text.replace(/[a-z]+$/i, w)} `)])
        : []

  return (
    <>
      <div className="wl-field">
        <span className="wl-grow wl-words" data-hidden={(!shown && !!text) || undefined}>
          <span aria-hidden="true">{text || hint}</span>
          <textarea
            ref={field}
            rows={1}
            value={text}
            aria-label={hint}
            placeholder={hint}
            aria-invalid={!!says}
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="next"
            {...NOT_A_PASSWORD}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => setLeft(true)}
            onFocus={() => setLeft(false)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              onEnter()
            }}
          />
        </span>
        {text ? (
          <button type="button" className="wl-pill" aria-pressed={shown} onClick={() => setShown(!shown)}>
            {shown ? 'Hide' : 'Show'}
          </button>
        ) : (
          'clipboard' in navigator &&
          'readText' in navigator.clipboard && (
            <button type="button" className="wl-pill" onClick={paste}>
              Paste
            </button>
          )
        )}
      </div>
      <div className="wl-under">
        {says ? (
          <Wrong>{says}</Wrong>
        ) : typed.is === 'more' && typed.count ? (
          <p>{typed.count === 1 ? '1 word' : `${typed.count} words`} so far</p>
        ) : (
          children
        )}
        {!!offers.length && (
          <fieldset className="wl-offers" aria-label="Did you mean">
            {typed.is === 'wrong-word' && <span aria-hidden="true">Did you mean</span>}
            {offers.map(([word, use]) => (
              <button
                key={word}
                type="button"
                className="wl-pill"
                // The cursor stays in the field, so a phone's keyboard doesn't jump.
                onPointerDown={(e) => e.preventDefault()}
                onClick={use}
              >
                {word}
              </button>
            ))}
          </fieldset>
        )}
      </div>
    </>
  )
}

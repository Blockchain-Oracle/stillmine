/**
 * Where recovery words or a secret key are typed: a numbered place for each word, the way they stand on paper. Nothing in
 * it is saved, sent, checked for spelling or remembered.
 */
import { plural, t } from '@lingui/core/macro'
import { putWord, readTyped } from '@stillmine/core/bring/words'
import { typedProblem } from '@stillmine/core/words/more'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { copied, Wrong } from '../pieces-more.tsx'

export function useTyped() {
  const [text, setText] = useState('')
  const [left, setLeft] = useState(false)
  return { text, setText, setLeft, typed: readTyped(text, left) }
}

/** Password managers would offer to save it. Each has its own way of being told no. */
const NOT_A_PASSWORD = { 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true }
/** One long run, and no word has twenty letters. */
const isKey = (text: string) => /^\s*[sg][a-z2-7]{12}/i.test(text) && !/\s/.test(text.trim())
const [SHORT, LONG] = [12, 24]

export function WordsField({
  of: { text, setText, setLeft, typed },
  wrong,
  backup,
  onEnter,
  children,
}: {
  of: ReturnType<typeof useTyped>
  /** Something found out after looking, shown in the same place. */
  wrong?: string | undefined
  /** Backup words were asked for, and those are never a key. */
  backup?: boolean
  onEnter: () => void
  /** What to say while nothing is wrong. */
  children: ReactNode
}) {
  const [shown, setShown] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const words = text.split(/\s+/).filter(Boolean)
  /** A space after the last one starts the next. */
  const next = !text || /\s$/.test(text) ? words.length : words.length - 1
  /** One before it that they went back to. */
  const [back, setBack] = useState<number>()
  const at = back ?? next
  const key = !backup && isKey(text)
  const places = backup || words.length > SHORT || (next >= SHORT && typed.is === 'more') ? LONG : SHORT

  // The cursor goes where the next word is, and a phone's keyboard stays where it was.
  const moved = useRef(at)
  useLayoutEffect(() => {
    if (moved.current !== at) field.current?.focus({ preventScroll: true })
    moved.current = at
  }, [at])

  const put = (all: string) => {
    setBack(undefined)
    setText(all)
    field.current?.focus()
  }
  const change = (value: string) => {
    if (key || isKey(value)) return setText(value.trim())
    const typedHere = value.split(/[^a-z]+/i).filter(Boolean)
    const over = /[^a-z]$/i.test(value)
    if (back !== undefined) {
      const rest = words.with(back, typedHere[0] ?? '')
      if (typedHere.length > 1) rest.splice(back, 1, ...typedHere)
      setText(`${rest.join(' ')}${/\s$/.test(text) ? ' ' : ''}`)
      if (over || typedHere.length > 1) setBack(undefined)
      return
    }
    setText([...words.slice(0, next), ...typedHere].join(' ') + (over || (!value && next) ? ' ' : ''))
  }
  const paste = async (from: HTMLElement) => {
    const found = await copied(from)
    if (!found) return
    put(
      isKey(found)
        ? found.trim()
        : found
            .toLowerCase()
            .replace(/[^a-z]+/g, ' ')
            .trim(),
    )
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

  const input = (
    <input
      ref={field}
      type={key && !shown ? 'password' : 'text'}
      value={key ? text : (words[at] ?? '')}
      aria-label={key ? t`Your secret key` : t`Word ${at + 1}`}
      aria-invalid={!!says}
      spellCheck={false}
      autoCapitalize="none"
      autoComplete="off"
      autoCorrect="off"
      enterKeyHint="next"
      {...NOT_A_PASSWORD}
      onChange={(e) => change(e.target.value)}
      onBlur={() => setLeft(true)}
      onFocus={() => setLeft(false)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          onEnter()
        }
        // Back over the edge of one word is into the one before it.
        if (e.key === 'Backspace' && !e.currentTarget.value && at && back === undefined) {
          e.preventDefault()
          setText(words.join(' '))
        }
      }}
    />
  )
  return (
    <div className="gt-body wd" dir="ltr">
      {key ? (
        <div className="wd-key">{input}</div>
      ) : (
        <ol className="wd-all" data-many={places === LONG || undefined}>
          {Array.from({ length: Math.max(places, Math.min(words.length, LONG)) }, (_, i) => {
            const bad = typed.is === 'wrong-word' && typed.at === i + 1
            const word = words[i]
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: a place for a word never moves
              <li key={i} data-now={i === at || undefined} data-wrong={bad || undefined}>
                <i>{i + 1}</i>
                {i === at ? (
                  input
                ) : word ? (
                  <button type="button" aria-label={t`Word ${i + 1}`} onClick={() => setBack(i)}>
                    {shown || bad ? word : '•••••'}
                  </button>
                ) : (
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={() => field.current?.focus()}
                  />
                )}
              </li>
            )
          })}
        </ol>
      )}
      <div className="wd-under">
        <div className="wl-under">
          {says ? (
            <Wrong>{says}</Wrong>
          ) : typed.is === 'more' && typed.count && !key ? (
            <p>{plural(typed.count, { one: '# word so far', other: '# words so far' })}</p>
          ) : (
            children
          )}
        </div>
        {text ? (
          <button type="button" className="wl-pill" aria-pressed={shown} onClick={() => setShown(!shown)}>
            {shown ? t`Hide` : t`Show`}
          </button>
        ) : (
          'clipboard' in navigator &&
          'readText' in navigator.clipboard && (
            <button type="button" className="wl-pill" onClick={(e) => paste(e.currentTarget)}>
              {t`Paste`}
            </button>
          )
        )}
      </div>
      <fieldset className="wl-offers wd-offers" aria-label={t`Did you mean`}>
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
    </div>
  )
}

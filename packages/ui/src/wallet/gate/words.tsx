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
const wordsIn = (text: string) => {
  const words = text.split(/\s+/).filter(Boolean)
  /** A space after the last one starts the next. */
  return { words, next: !text || /\s$/.test(text) ? words.length : words.length - 1 }
}
/**
 * The field lies over the place of the word that's typed now, and is the same one for all of them. Made new for every
 * word, a phone's keyboard lost it for a moment, and the letters typed in that moment.
 */
const placeOf = (next: number, places: number) => {
  const at = Math.min(next, places - 1)
  return {
    top: Math.floor(at / ACROSS) * ((places === LONG ? 38 : 44) + GAP),
    left: `${((at % ACROSS) * 100) / ACROSS}%`,
    marginLeft: ((at % ACROSS) * GAP) / ACROSS,
    // Every place is full. It isn't seen anymore, but Enter and Backspace still work in it.
    ...(next > at && ({ opacity: 0, pointerEvents: 'none' } as const)),
  }
}
/** As in gate.css. */
const [ACROSS, GAP] = [3, 6]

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
  const { words, next } = wordsIn(text)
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

  // Quick fingers are ahead of the page, so every letter is added to what was typed and not to what was drawn last.
  const latest = useRef({ text, back })
  latest.current = { text, back }
  const keep = (all: string, still?: number) => {
    latest.current = { text: all, back: still }
    setText(all)
    setBack(still)
  }
  /** What was just taken out of the field. On a phone, a letter typed before it's empty still comes with it in front. */
  const taken = useRef('')
  const put = (all: string) => {
    taken.current = ''
    keep(all)
    field.current?.focus()
  }
  const change = (all: string) => {
    if (key || isKey(all)) return keep(all.trim())
    const { text, back } = latest.current
    const { words, next } = wordsIn(text)
    const before = taken.current
    const value = before && all !== before && all.startsWith(before) ? all.slice(before.length) : all
    if (value === all) taken.current = ''
    const typedHere = value.split(/[^a-z]+/i).filter(Boolean)
    // All of them at once were pasted, and those are what counts.
    if (typedHere.length >= SHORT) return keep(typedHere.join(' '))
    const over = /[^a-z]$/i.test(value)
    if (over) taken.current = all
    if (back === undefined)
      return keep([...words.slice(0, next), ...typedHere].join(' ') + (over || (!value && next) ? ' ' : ''))
    const rest = words.with(back, typedHere[0] ?? '')
    if (typedHere.length > 1) rest.splice(back, 1, ...typedHere)
    keep(`${rest.join(' ')}${/\s$/.test(text) ? ' ' : ''}`, over || typedHere.length > 1 ? undefined : back)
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
      style={key ? undefined : placeOf(at, places)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          onEnter()
        }
        // Back over the edge of one word is into the one before it.
        if (e.key === 'Backspace' && !e.currentTarget.value && at && back === undefined) {
          e.preventDefault()
          taken.current = ''
          keep(words.join(' '))
        }
      }}
    />
  )
  return (
    <div className="gt-body wd" dir="ltr">
      <div className={key ? 'wd-key' : 'wd-all'} data-many={places === LONG || undefined}>
        {!key && (
          <ol>
            {Array.from({ length: places }, (_, i) => {
              const bad = typed.is === 'wrong-word' && typed.at === i + 1
              const word = words[i]
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: a place for a word never moves
                <li key={i} data-now={i === at || undefined} data-wrong={bad || undefined}>
                  <i>{i + 1}</i>
                  {i === at ? null : word ? (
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
        {input}
      </div>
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

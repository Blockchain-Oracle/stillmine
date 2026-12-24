/** Words to write down, and the check that somebody did. Kept in memory only, for as long as the page is open. */
import { type FormEvent, useEffect, useState } from 'react'
import { Button } from '../../parts.tsx'
import { Page } from '../frame.tsx'
import { TextButton } from '../pieces.tsx'

const words = () => import('@stillmine/core/keys/words')
export const useNewWords = () => {
  const [all, setAll] = useState<string[]>()
  useEffect(() => {
    let here = true
    void words().then(({ newWords }) => here && setAll(newWords().split(' ')))
    return () => {
      here = false
    }
  }, [])
  return all
}

/** `onDone` runs when three of them were typed back. */
export function Written({
  all,
  back,
  onDone,
  title = 'Write these down',
  say = 'On paper, in this order. Whoever has them has your money.',
}: {
  all: string[]
  back: () => void
  onDone: () => void
  title?: string
  say?: string
}) {
  const [asked, setAsked] = useState<number[]>()
  const [typed, setTyped] = useState<Record<number, string>>({})
  const [wrong, setWrong] = useState<number[]>([])
  if (!asked)
    return (
      <Page title={title} back={back}>
        <p className="wl-say">{say}</p>
        <ol className="wl-written">
          {all.map((w, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a word can come twice, its place can't
            <li key={i}>
              <span>{i + 1}</span>
              {w}
            </li>
          ))}
        </ol>
        <div className="wl-foot">
          <Button onClick={() => void words().then(({ ask }) => setAsked(ask()))}>I wrote them down</Button>
        </div>
      </Page>
    )

  const said = (n: number) => (typed[n] ?? '').trim().toLowerCase()
  const check = (e: FormEvent) => {
    e.preventDefault()
    const bad = asked.filter((n) => said(n) !== all[n - 1])
    setWrong(bad)
    if (!bad.length) onDone()
  }
  return (
    <Page title="Check three of them" back={back}>
      <form onSubmit={check} className="contents" autoComplete="off">
        <div className="wl-three">
          {asked.map((n, i) => (
            <label key={n} className="wl-field wl-word-n">
              <span>Word {n}</span>
              <input
                // biome-ignore lint/a11y/noAutofocus: this page asks one thing
                autoFocus={!i}
                value={typed[n] ?? ''}
                onChange={(e) => {
                  setTyped({ ...typed, [n]: e.target.value })
                  setWrong(wrong.filter((w) => w !== n))
                }}
                aria-invalid={wrong.includes(n)}
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                data-1p-ignore
                data-lpignore="true"
                data-bwignore
              />
              {wrong.includes(n) && <small role="alert">Not this one</small>}
            </label>
          ))}
        </div>
        <div className="wl-foot">
          <Button type="submit" disabled={!asked.every(said)}>
            Check
          </Button>
          <TextButton
            onClick={() => {
              setAsked(undefined)
              setTyped({})
              setWrong([])
            }}
          >
            See them again
          </TextButton>
        </div>
      </form>
    </Page>
  )
}

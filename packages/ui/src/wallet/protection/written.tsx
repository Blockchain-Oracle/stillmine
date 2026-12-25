/** Words to write down, and the check that somebody did. Kept in memory only, for as long as the page is open. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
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
  title = t`Write these down`,
  say = t`On paper, in this order. Whoever has them has your money.`,
  end,
}: {
  all: string[]
  back: () => void
  onDone: () => void
  title?: string
  say?: string
  end?: ReactNode
}) {
  const [asked, setAsked] = useState<number[]>()
  const [typed, setTyped] = useState<Record<number, string>>({})
  const [wrong, setWrong] = useState<number[]>([])
  if (!asked)
    return (
      <Page title={title} back={back} end={end}>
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
          <Button
            onClick={() => void words().then(({ ask }) => setAsked(ask()))}
          >{t`I wrote them down`}</Button>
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
    <Page title={t`Check three of them`} back={back} end={end}>
      <form onSubmit={check} className="contents" autoComplete="off">
        <div className="wl-three">
          {asked.map((n, i) => (
            <label key={n} className="wl-field wl-word-n">
              <span>
                <Trans>Word {n}</Trans>
              </span>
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
              {wrong.includes(n) && (
                <small role="alert">
                  <Trans>Not this one</Trans>
                </small>
              )}
            </label>
          ))}
        </div>
        <div className="wl-foot">
          <Button type="submit" disabled={!asked.every(said)}>
            {t`Check`}
          </Button>
          <TextButton
            onClick={() => {
              setAsked(undefined)
              setTyped({})
              setWrong([])
            }}
          >
            {t`See them again`}
          </TextButton>
        </div>
      </form>
    </Page>
  )
}

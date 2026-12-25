/** Words to write down, and the check that somebody did. Kept in memory only, for as long as the page is open. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type ReactNode, useEffect, useState } from 'react'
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

/** `onDone` runs when three of them were found again in their places. */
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
  const [asked, setAsked] = useState<{ n: number; among: string[] }[]>()
  const [picked, setPicked] = useState<Record<number, string>>({})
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
            onClick={() =>
              void words().then(({ ask, choices }) =>
                setAsked(ask().map((n) => ({ n, among: choices(all, n) }))),
              )
            }
          >{t`I wrote them down`}</Button>
        </div>
      </Page>
    )

  const right = (n: number) => picked[n] === all[n - 1]
  const check = () => {
    const bad = asked.filter(({ n }) => !right(n)).map(({ n }) => n)
    setWrong(bad)
    if (!bad.length) onDone()
  }
  return (
    <Page title={t`Check three of them`} back={back} end={end}>
      <p className="wl-say">
        <Trans>Tap the word you wrote in each place.</Trans>
      </p>
      {asked.map(({ n, among }) => (
        <fieldset key={n} className="wl-tap" data-n={n}>
          <legend>
            <Trans>Word {n}</Trans>
            {wrong.includes(n) && (
              <small role="alert">
                <Trans>Not this one</Trans>
              </small>
            )}
          </legend>
          {among.map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={picked[n] === w}
              onClick={() => {
                setPicked({ ...picked, [n]: w })
                setWrong(wrong.filter((x) => x !== n))
              }}
            >
              {w}
            </button>
          ))}
        </fieldset>
      ))}
      <div className="wl-foot">
        <Button disabled={!asked.every(({ n }) => picked[n])} onClick={check}>
          {t`Check`}
        </Button>
        <TextButton
          onClick={() => {
            setAsked(undefined)
            setPicked({})
            setWrong([])
          }}
        >
          {t`See them again`}
        </TextButton>
      </div>
    </Page>
  )
}

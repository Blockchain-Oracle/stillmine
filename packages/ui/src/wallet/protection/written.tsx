/** Words to write down, and the check that somebody did. Kept in memory only, for as long as the page is open. */
import { t } from '@lingui/core/macro'
import { useEffect, useState } from 'react'
import { Button } from '../../parts.tsx'
import { Title } from '../frame.tsx'
import { SeeRest, TextButton, Wrong } from '../pieces.tsx'
import { useWhole } from '../whole.ts'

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

/** Nobody says they wrote down words they haven't seen: on a small screen the button first shows the rest. */
export function Written({
  all,
  title,
  say,
  onDone,
}: {
  all: string[]
  title: string
  say: string
  onDone: () => void
}) {
  const { end, seen, down } = useWhole()
  return (
    <>
      <Title className="sc-title">{title}</Title>
      <p className="sc-say">{say}</p>
      <ol className="sc-words">
        {all.map((w, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a word can come twice, its place can't
          <li key={i}>
            <span>{i + 1}</span>
            {w}
          </li>
        ))}
      </ol>
      <span ref={end} />
      <div className="sc-foot">
        {seen ? <Button onClick={onDone}>{t`I wrote them down`}</Button> : <SeeRest onClick={down} />}
      </div>
    </>
  )
}

/** Three of their places, one at a time. `onDone` runs once all three were found. */
export function Checked({
  all,
  onDone,
  onAgain,
}: {
  all: string[]
  onDone: () => void
  onAgain: () => void
}) {
  const [asked, setAsked] = useState<{ n: number; among: string[] }[]>([])
  const [at, setAt] = useState(0)
  const [not, setNot] = useState<string[]>([])
  useEffect(() => {
    let here = true
    void words().then(
      ({ ask, choices }) => here && setAsked(ask().map((n) => ({ n, among: choices(all, n) }))),
    )
    return () => {
      here = false
    }
  }, [all])
  const now = asked[at]
  if (!now) return null
  const { n, among } = now
  const last = not.at(-1)
  const pick = (w: string) => {
    if (w !== all[n - 1]) return setNot([...not, w])
    if (at === asked.length - 1) return onDone()
    setNot([])
    setAt(at + 1)
  }
  return (
    <>
      <p className="sc-count">{t`${at + 1} of ${asked.length}`}</p>
      <Title className="sc-title">{t`Which one is word ${n}?`}</Title>
      <div key={n} className="sc-pick" data-n={n}>
        {among.map((w) => (
          <button key={w} type="button" disabled={not.includes(w)} onClick={() => pick(w)}>
            {w}
          </button>
        ))}
      </div>
      <Wrong>{last ? t`“${last}” isn’t word ${n}.` : undefined}</Wrong>
      <div className="sc-foot">
        <TextButton onClick={onAgain}>{t`See them again`}</TextButton>
      </div>
    </>
  )
}

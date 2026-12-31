/**
 * Everything between two people, on one thread. It's pulled to whoever paid: what they gave hangs on their side, what was
 * given to them on the other. The coin is the bead on it.
 */
import { t } from '@lingui/core/macro'
import { isRunning, type Memo, paidTo } from '@stillmine/core/flow'
import { activity, type Item } from '@stillmine/core/read/activity'
import { cameIn } from '@stillmine/core/read/arrivals'
import { coinsIn } from '@stillmine/core/read/find'
import { type CSSProperties, memo, useMemo } from 'react'
import { useAround } from '../../data.tsx'
import { Picture } from '../../icons/bold-more.tsx'
import { Spinner } from '../../parts.tsx'
import { useHide, useHome, useKnown, useNames, useSaved, useWallet } from '../bindings.tsx'
import { useHistory } from '../history.ts'
import { BY_ITSELF, Older } from '../older.tsx'
import { Again } from '../pieces.tsx'
import { Thumb } from '../pieces-more.tsx'
import { useReceiptOf, useSaid, withKeys } from '../rows.tsx'
import { Coin } from '../swap/note.tsx'

type Side = 'theirs' | 'yours'
const sideOf = (i: Item): Side => (i.from === 'stellar' && cameIn(i.row) ? 'theirs' : 'yours')
/** A picture nobody asked for can be an advert, so it isn't drawn. */
const beadOf = (i: Item) => {
  if (i.from === 'here' && isRunning(i.action)) return <Spinner size={22} />
  const item = i.from === 'stellar' ? i.row.item : i.action.what.kind === 'give' && i.action.what.item
  if (!item) return <Coin of={{ coin: coinsIn(i)[0]?.id ?? 'native', at: 'stellar' }} size={32} />
  return 'strange' in item && item.strange ? <Picture size={18} /> : <Thumb item={item} />
}

/** What they wrote on it. A stranger's words aren't repeated, and an exchange's number says nothing to anyone. */
function wordsIn(i: Item, named: boolean): string | undefined {
  if (i.from === 'here')
    return i.action.what.kind === 'send' && i.action.what.memo?.kind === 'text'
      ? i.action.what.memo.value
      : undefined
  const { memo: m, kind } = i.row
  return m?.kind === 'text' && !i.stranger && (kind === 'sent' || named) ? m.value : undefined
}

/** Where the thread runs, in a strip this wide. The first one comes from the middle. */
const AT = { middle: 44, theirs: 26, yours: 62 }
const [WIDE, BEND, APART] = [88, 46, 2.6]
const STRANDS = [-APART, 0, APART]
/** Three strands that cross each time it bends, and once more on the way to the next one. */
const Strands = memo(({ from, to, ends }: { from: keyof typeof AT; to: Side; ends: boolean }) => {
  const [a, b] = [AT[from], AT[to]]
  return (
    <span className="th-way" aria-hidden="true">
      <svg width={WIDE} height={BEND} viewBox={`0 0 ${WIDE} ${BEND}`} aria-hidden="true">
        <path d={STRANDS.map((k) => `M${a + k} 0C${a + k} 28 ${b - k} 14 ${b - k} ${BEND}`).join('')} />
      </svg>
      {!ends && (
        <svg viewBox={`0 0 ${WIDE} 100`} preserveAspectRatio="none" aria-hidden="true">
          <path d={STRANDS.map((k) => `M${b - k} 0C${b - k} 50 ${b + k} 50 ${b + k} 100`).join('')} />
        </svg>
      )}
    </span>
  )
})

/** `memo`: many people can share an exchange's address, and only this tells them apart. */
export function Thread({ of, memo: theirMemo }: { of: string; memo?: Memo | undefined }) {
  const { guard } = useSaved()
  const { actions } = useWallet()
  const { data: home, isError, isFetching, refetch } = useHome()
  const { pages, older, is } = useHistory()
  const around = useAround()
  const known = useKnown(pages?.rows)
  const names = useNames()
  const hide = useHide()
  const said = useSaid()
  const receipt = useReceiptOf()
  const now = Math.floor(around.now / 60_000) * 60_000
  const prices = home?.prices
  const value = theirMemo?.value
  const all = useMemo(() => {
    const theirs = (m?: Memo) => !value || m?.value === value
    const between = activity(
      actions.filter(
        (a) => paidTo(a.what) === of && theirs(a.what.kind === 'send' ? a.what.memo : undefined),
      ),
      (pages?.rows ?? []).filter((r) => r.who === of && r.kind !== 'app' && theirs(r.memo)),
      // A stranger's are listed too, and marked.
      { ...{ now, guard, known, strangers: true }, ...(prices && { prices }) },
    )
    return withKeys([...between.now, ...between.months.flatMap((m) => m.items)])
  }, [actions, pages, of, value, now, guard, known, prices])
  const named = !!names(of)
  const more = !!pages?.more
  if (!pages)
    return isError || !around.online ? (
      <Again busy={isFetching} onClick={() => void refetch()}>{t`Couldn’t load what’s between you.`}</Again>
    ) : (
      <ol className="th" role="status" aria-label={t`Loading`}>
        {(['theirs', 'yours'] as const).map((side, n) => (
          <li key={side} data-side={side}>
            <Strands from={n ? 'theirs' : 'middle'} to={side} ends={!!n} />
            <span className="th-one">
              <span className="th-bead ghost" />
              <span className="th-says">
                <span className="ghost" />
              </span>
            </span>
          </li>
        ))}
      </ol>
    )
  return (
    <section aria-label={t`Between you`}>
      {all.length > 0 && (
        <ol className="th" data-more={more || undefined}>
          {all.map(([key, i], n) => {
            const side = sideOf(i)
            const before = all[n - 1]?.[1]
            const { end, tone, note } = said(i)
            const words = wordsIn(i, named)
            return (
              <li key={key} data-side={side}>
                <Strands
                  from={before ? sideOf(before) : 'middle'}
                  to={side}
                  ends={n === all.length - 1 && !more}
                />
                <button type="button" className="th-one" onClick={() => receipt(i)}>
                  <span className="th-bead">{beadOf(i)}</span>
                  <span className="th-says">
                    <span className="sr-only">{side === 'theirs' ? t`They paid` : t`You paid`} </span>
                    {end && (
                      <b data-tone={tone} style={{ '--letters': end.length } as CSSProperties}>
                        {hide(end)}
                      </b>
                    )}
                    {words && <span dir="auto">{words}</span>}
                    <small>{note}</small>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
      {more ? (
        <Older most={BY_ITSELF} count={all.length} online={around.online} {...{ older, is }} />
      ) : (
        !all.length && <p className="th-none">{t`Nothing between you yet.`}</p>
      )}
    </section>
  )
}

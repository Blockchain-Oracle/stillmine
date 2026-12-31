/** What a drawer over the note lets them pick: one of their coins, or when money sent by link comes back. */
import { plural, t } from '@lingui/core/macro'
import { atMinute, LINK, minuteIn } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import type { Held } from '@stillmine/core/read/holdings'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { Plus, Search } from '../../icons/bold.tsx'
import { Close, Tick } from '../../icons/bold-more.tsx'
import { useHide, useMoney } from '../bindings.tsx'
import { brief, fullDate } from '../pieces.tsx'
import { TextButton } from '../pieces-more.tsx'
import { useCoinName } from '../swap/coins-there.ts'
import { Coin } from '../swap/note.tsx'

/** With more than this, they can search. */
const FEW = 7

/** Nobody can pay with what they don't have, so only theirs are here. */
export function Coins({
  of,
  now,
  all,
  onPick,
  onOther,
}: {
  of: readonly Held[]
  now?: string | undefined
  /** Also what they've added and have none of: it can still come in. */
  all?: boolean
  onPick: (coin: string) => void
  /** For one they don't have yet. */
  onOther?: () => void
}) {
  const { money } = useMoney()
  const hide = useHide()
  const named = useCoinName()
  const [, go] = useLocation()
  const [text, setText] = useState('')
  const mine = all ? of : of.filter((h) => h.free > 0n)
  const find = text.trim().toLowerCase()
  const fits = mine.filter(
    (h) => !find || [h.code, h.name, named(h.id), h.id].some((x) => x?.toLowerCase().includes(find)),
  )
  return (
    <div className="ch">
      {mine.length > FEW && (
        <label className="pk-find">
          <Search size={20} />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t`Search your coins`}
            aria-label={t`Search your coins`}
            autoComplete="off"
            spellCheck={false}
          />
          {text && (
            <button type="button" aria-label={t`Clear`} onClick={() => setText('')}>
              <Close size={16} />
            </button>
          )}
        </label>
      )}
      <ul>
        {fits.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              className="pk-row"
              aria-current={h.id === now || undefined}
              onClick={() => onPick(h.id)}
            >
              <Coin of={{ coin: h.id, at: 'stellar' }} size={42} />
              <span className="pk-what">
                <b>{named(h.id) ?? h.name}</b>
                <small>{h.code}</small>
              </span>
              <span className="pk-has">
                <b>{hide(brief(fromUnits(h.free)))}</b>
                {h.usd !== undefined && <small>{hide(money(h.usd))}</small>}
              </span>
            </button>
          </li>
        ))}
        {onOther && (
          <li>
            <button type="button" className="pk-row" onClick={onOther}>
              <span className="pk-plus">
                <Plus size={20} />
              </span>
              <span className="pk-what">
                <b>{t`Another coin`}</b>
              </span>
            </button>
          </li>
        )}
      </ul>
      {!mine.length && (
        <div className="pk-none">
          <p>{t`There’s nothing in this wallet to pay with yet.`}</p>
          <TextButton
            onClick={() => go('/add', { state: { from: '/send/amount' } })}
          >{t`Add money`}</TextButton>
        </div>
      )}
      {!!mine.length && !fits.length && <p className="pk-none">{t`You don’t have a coin like that.`}</p>}
    </div>
  )
}

export const Dates = ({ now, onPick }: { now?: number | undefined; onPick: (days: number) => void }) => (
  <div className="ch">
    <p className="ch-says">{t`That’s if nobody takes it. You can cancel any time before.`}</p>
    <ul>
      {LINK.days.map((days) => (
        <li key={days}>
          <button
            type="button"
            className="pk-row"
            aria-current={days === now || undefined}
            onClick={() => onPick(days)}
          >
            <span className="pk-what">
              <b>{plural(days, { one: 'In # day', other: 'In # days' })}</b>
              <small>{fullDate(atMinute(minuteIn(days, Date.now())))}</small>
            </span>
            {days === now && <Tick size={20} />}
          </button>
        </li>
      ))}
    </ul>
  </div>
)

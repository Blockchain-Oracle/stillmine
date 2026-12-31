/** Looking for a coin to add. The known ones first, then every other one on Stellar that has the name they type. */
import { plural, t } from '@lingui/core/macro'
import { readCoin, readMaker } from '@stillmine/core/read/assets'
import { locale } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { useQueryClient } from '@tanstack/react-query'
import { Fragment, useDeferredValue, useEffect, useRef, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Search } from '../../icons/bold.tsx'
import { Close } from '../../icons/bold-more.tsx'
import { useHome, useMaker, usePaused, useSaved } from '../bindings.tsx'
import { useFound } from '../coin-asks.ts'
import { offline, TextButton } from '../pieces-more.tsx'
import { useCoinName, useTraded } from '../swap/coins-there.ts'
import { Coin } from '../swap/note.tsx'

/** More with one name than this is nearly all copies. */
const SHOWN = 8
const count = (n: number) =>
  new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n)

export function Find({ onPick }: { onPick: (coin: string) => void }) {
  const { network } = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const maker = useMaker()
  const named = useCoinName()
  const { known, waits } = useTraded()
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  // A phone's keyboard would cover half the list, so only a computer starts in the field.
  useEffect(() => {
    if (matchMedia('(hover: hover)').matches) field.current?.focus()
  }, [])
  const typed = text.trim()
  const asked = useDeferredValue(usePaused(typed, 350))
  const q = useFound(asked)
  const client = useQueryClient()
  /** What Stellar just said about it is said again on the next step, without asking. */
  const pick = (id: string) => {
    if (q.data?.some((a) => a.id === id)) client.setQueryData(['coins', network, id], q.data)
    onPick(id)
  }
  const looks = !!typed && (typed !== asked || q.isFetching)
  const mine = new Set(home?.coins.map((c) => c.id))
  const low = typed.toLowerCase()
  const first = known.filter(
    (c) => !mine.has(c.id) && (!low || [c.code, c.name].some((x) => x?.toLowerCase().includes(low))),
  )
  const has = new Set(first.map((c) => c.id))
  const rest =
    typed && typed === asked
      ? (q.data ?? []).filter((a) => !has.has(a.id) && (a.holders > 0 || a.id === typed)).slice(0, SHOWN)
      : []
  const made = readMaker(typed)
  const called = readCoin(typed)?.code ?? typed
  const row = (id: string, name: string, ...under: string[]) => (
    <li key={id}>
      <button type="button" className="pk-row" onClick={() => pick(id)}>
        <Coin of={{ coin: id, at: 'stellar' }} size={42} />
        <span className="pk-what">
          <b>{name}</b>
          {/* Each on its own, or a language that runs the other way mixes them up. */}
          <small>
            {under.map((part, i) => (
              <Fragment key={part}>
                {i > 0 && ' · '}
                <bdi>{part}</bdi>
              </Fragment>
            ))}
          </small>
        </span>
      </button>
    </li>
  )
  return (
    <div className="pk">
      <label className="pk-find">
        <Search size={20} />
        <input
          ref={field}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t`Name, like AQUA`}
          aria-label={t`The coin’s name`}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {text && (
          <button type="button" aria-label={t`Clear`} onClick={() => [setText(''), field.current?.focus()]}>
            <Close size={16} />
          </button>
        )}
      </label>
      <div className="pk-list" aria-busy={looks}>
        {first.length > 0 && (
          <section>
            <h3>{t`Known coins`}</h3>
            <ul>
              {first.map((c) =>
                row(c.id, c.name ?? c.code, c.code, maker({ id: c.id, issuer: c.issuer ?? '' })),
              )}
            </ul>
          </section>
        )}
        {rest.length > 0 && (
          <section>
            <h3>{made ? t`Made by ${short(made)}` : t`Everything called ${called}`}</h3>
            <ul>
              {rest.map((a) =>
                row(
                  a.id,
                  named(a.id) ?? a.code,
                  ...(mine.has(a.id)
                    ? [t`You have it`]
                    : [
                        maker(a),
                        plural(a.holders, {
                          one: `${count(a.holders)} holder`,
                          other: `${count(a.holders)} holders`,
                        }),
                      ]),
                ),
              )}
            </ul>
          </section>
        )}
        {(looks || (waits && !typed)) && online && !rest.length && (
          <div className="pk-waits" role="status" aria-label={t`Looking for coins`}>
            {[120, 92].map((w) => (
              <p key={w}>
                <span className="ghost" />
                <span className="ghost" style={{ width: w }} />
              </p>
            ))}
          </div>
        )}
        {!online ? (
          <p className="pk-none" role="status">
            {offline()}
          </p>
        ) : q.isError && typed ? (
          <p className="pk-none" role="status">
            {t`Couldn’t reach Stellar.`}
            <TextButton onClick={() => void q.refetch()}>{t`Try again`}</TextButton>
          </p>
        ) : (
          typed &&
          !looks &&
          !first.length &&
          !rest.length && (
            <p className="pk-none" role="status">
              {made ? (
                t`That address made no coin anybody holds.`
              ) : (
                <>
                  {q.data && `${t`Nobody holds a coin with that name.`} `}
                  {t`Check the spelling, or paste its maker’s address.`}
                </>
              )}
            </p>
          )
        )}
      </div>
    </div>
  )
}

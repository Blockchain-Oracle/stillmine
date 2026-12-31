/** Which coin, and on which network. Theirs first, then everything that can be had, each name once. */
import { plural, t } from '@lingui/core/macro'
import { toStellar } from '@stillmine/core/across/circle'
import type { Shows } from '@stillmine/core/config'
import { type OtherId, USDC } from '@stillmine/core/config'
import { PLACES, SOLANA } from '@stillmine/core/config/others'
import { fromUnits } from '@stillmine/core/money'
import type { Held } from '@stillmine/core/read/holdings'
import { short } from '@stillmine/core/words'
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Caret, Search } from '../../icons/bold.tsx'
import { Close } from '../../icons/bold-more.tsx'
import { useThere } from '../across/bringing.ts'
import { useHide, useMoney, useNetwork } from '../bindings.tsx'
import { brief } from '../pieces.tsx'
import { TextButton } from '../pieces-more.tsx'
import { type One, useCoinName, useTraded } from './coins-there.ts'
import { Coin, Mark } from './note.tsx'
import { isSide, nameOf, type Place, type Side } from './sides.ts'

/** Names shown of the ones anybody made, until they ask for all of them. */
const FEW = 6
/** Networks drawn on the dollar's own row. */
const MARKED = 4
/** The most common ones, as one picture. */
const ALL: Place[] = ['stellar', 'ethereum', 'base', 'solana']

export function Picker({
  now,
  of,
  gives,
  at,
  onPick,
}: {
  now: Side
  /** What they hold here. */
  of: readonly Held[]
  /** It's for what they give. Nobody can give what they don't have, so only theirs are here. */
  gives: boolean
  /** Their connected wallet's addresses, to say what's on each network. */
  at?: Shows
  onPick: (s: Side) => void
}) {
  const network = useNetwork()
  const dollar = USDC[network]
  const { money } = useMoney()
  const hide = useHide()
  const named = useCoinName()
  const { known, rest, waits, failed, asks, again } = useTraded()
  const { has } = useThere(at ?? {})
  const [text, setText] = useState('')
  const [only, setOnly] = useState<Place>()
  const [open, setOpen] = useState<string | undefined>(now.at === 'stellar' ? undefined : dollar)
  const [more, setMore] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // A phone's keyboard would cover half the list, so only a computer starts in the field.
  useEffect(() => {
    if (matchMedia('(hover: hover)').matches) field.current?.focus()
  }, [])
  const others: OtherId[] = useMemo(
    () => [...PLACES[network].map((p) => p.id), SOLANA[network].id],
    [network],
  )

  const find = text.trim().toLowerCase()
  const places: Place[] = ['stellar', ...others]
  const said = find.length > 1 ? places.find((p) => nameOf(p).toLowerCase().startsWith(find)) : undefined
  const on = only ?? said
  const fits = (c: One) =>
    !find || !!said || [c.code, c.name, c.id].some((x) => x?.toLowerCase().includes(find))
  const here = !on || on === 'stellar'
  const there = (p: OtherId) => has.find((h) => h.id === p)?.units

  const mine = here ? of.filter((h) => h.units > 0n && fits({ ...h, name: named(h.id) ?? h.name })) : []
  const holds = new Set(mine.map((h) => h.id))
  const dollars = fits({ id: dollar, code: 'USDC', name: named(dollar) })
  const all =
    !gives && here ? known.filter((c) => !holds.has(c.id) && fits(c) && (c.id !== dollar || !!on)) : []
  const loose = !gives && here ? rest.map((m) => m.filter(fits)).filter((m) => m.length) : []
  const shown = more || find ? loose : loose.slice(0, FEW)

  const row = (s: Side, name: string, under: string, end?: ReactNode) => (
    <button
      type="button"
      className="pk-row"
      aria-current={isSide(s, now) || undefined}
      onClick={() => onPick(s)}
    >
      <Coin of={s} size={42} />
      <span className="pk-what">
        <b>{name}</b>
        <small>{under}</small>
      </span>
      {end}
    </button>
  )
  const amount = (units: bigint, usd?: number) => (
    <span className="pk-has">
      <b>{hide(brief(fromUnits(units)))}</b>
      {usd !== undefined && <small>{hide(money(usd))}</small>}
    </span>
  )
  /** A name with more than one thing behind it opens in the row. */
  const folds = (
    key: string,
    first: Side,
    name: string,
    under: string,
    end: ReactNode,
    inside: ReactNode,
  ) => {
    const shut = open !== key
    return (
      <>
        <button
          type="button"
          className="pk-row"
          aria-expanded={!shut}
          onClick={() => setOpen(shut ? key : undefined)}
        >
          <Coin of={first} size={42} />
          <span className="pk-what">
            <b>{name}</b>
            <small>{under}</small>
          </span>
          {end}
          <Caret size={16} />
        </button>
        <div className="pk-fold" data-open={!shut || undefined} inert={shut}>
          <div>
            <div className="pk-places">{inside}</div>
          </div>
        </div>
      </>
    )
  }
  // What they have of it here stands under "Yours", so this row is about the other networks.
  const spread: Place[] = gives || holds.has(dollar) ? others : ['stellar', ...others]
  const away = spread.filter((p) => p !== 'stellar').length
  const usdc = () =>
    folds(
      dollar,
      { coin: dollar, at: 'stellar' },
      'USD Coin',
      spread.length === away
        ? plural(away, { one: 'On # other network', other: 'On # other networks' })
        : plural(spread.length, { one: 'On # network', other: 'On # networks' }),
      <span className="pk-marks" aria-hidden="true">
        {spread.slice(0, MARKED).map((p) => (
          <Mark key={p} at={p} />
        ))}
        <i dir="ltr">+{spread.length - MARKED}</i>
      </span>,
      spread.map((p) => {
        const units = p === 'stellar' ? undefined : there(p)
        return (
          <button
            key={p}
            type="button"
            aria-current={isSide({ coin: dollar, at: p }, now) || undefined}
            onClick={() => onPick({ coin: dollar, at: p })}
          >
            <Mark at={p} />
            <b>{nameOf(p)}</b>
            {!!units && <small>{hide(brief(fromUnits(toStellar(units))))}</small>}
          </button>
        )
      }),
    )

  /** The arrows walk the list, and Enter in the field takes the first. */
  const walk = (e: KeyboardEvent) => {
    const typing = e.target === field.current
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && !(e.key === 'Enter' && typing)) return
    const rows = [...(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])].filter(
      (b) => !b.closest('[inert]'),
    )
    e.preventDefault()
    if (e.key === 'Enter') return rows[0]?.click()
    const i = rows.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowUp' && i <= 0) field.current?.focus()
    else rows[i + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
  }
  const far = on && on !== 'stellar' ? on : undefined
  const folded = !on && dollars
  const nothing = !mine.length && !folded && !all.length && !loose.length && !(far && dollars)
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the arrow keys walk from one row to the next
    <div className="pk" onKeyDown={walk}>
      <nav className="pk-nets" aria-label={t`Networks`}>
        <button type="button" aria-pressed={!only} onClick={() => setOnly(undefined)}>
          <span className="pk-all" aria-hidden="true">
            {ALL.map((p) => (
              <Mark key={p} at={p} />
            ))}
          </span>
          <b>{t({ message: 'All', context: 'All networks, on a small button' })}</b>
        </button>
        {places.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={only === p}
            onClick={() => setOnly(only === p ? undefined : p)}
          >
            <Mark at={p} />
            <b>{nameOf(p)}</b>
          </button>
        ))}
      </nav>
      <div className="pk-side">
        <label className="pk-find">
          <Search size={20} />
          <input
            ref={field}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t`Search coins and networks`}
            aria-label={t`Search coins and networks`}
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
        <div className="pk-list" ref={list}>
          {!!mine.length && (
            <section>
              <h3>{t`Yours`}</h3>
              <ul>
                {mine.map((h) => (
                  <li key={h.id}>
                    {row(
                      { coin: h.id, at: 'stellar' },
                      named(h.id) ?? h.code,
                      h.code,
                      amount(h.units, h.usd),
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(folded || (!!far && dollars) || !!all.length) && (
            <section>
              <h3>{far ? t`On ${nameOf(far)}` : gives ? t`Bring it over` : t`All coins`}</h3>
              <ul>
                {folded && <li>{usdc()}</li>}
                {far && dollars && (
                  <li>
                    {row(
                      { coin: dollar, at: far },
                      'USD Coin',
                      t`USDC on ${nameOf(far)}`,
                      there(far) !== undefined && amount(toStellar(there(far) ?? 0n)),
                    )}
                  </li>
                )}
                {all.map((c) => (
                  <li key={c.id}>{row({ coin: c.id, at: 'stellar' }, c.name ?? c.code, c.code)}</li>
                ))}
              </ul>
            </section>
          )}
          {!gives && here && waits && (
            <div className="pk-waits" role="status" aria-label={t`Looking for coins`}>
              {[120, 92, 140].map((w) => (
                <p key={w}>
                  <span className="ghost" />
                  <span className="ghost" style={{ width: w }} />
                </p>
              ))}
            </div>
          )}
          {!gives && here && failed && !asks && (
            <p className="pk-none" role="status">
              {t`Couldn’t read the rest of the coins.`}
              <TextButton onClick={() => void again()}>{t`Try again`}</TextButton>
            </p>
          )}
          {!!loose.length && (
            <section>
              <h3>{network === 'testnet' ? t`Made by anyone on Testnet` : t`More coins`}</h3>
              <ul>
                {shown.map((makers) => {
                  const [first] = makers as [One]
                  const by = (c: One) => short(c.issuer ?? '')
                  const side: Side = { coin: first.id, at: 'stellar' }
                  return (
                    <li key={first.code}>
                      {makers.length === 1
                        ? row(side, first.code, by(first))
                        : folds(
                            first.code,
                            side,
                            first.code,
                            plural(makers.length, { one: '# maker', other: '# makers' }),
                            null,
                            makers.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                aria-current={now.coin === c.id || undefined}
                                onClick={() => onPick({ coin: c.id, at: 'stellar' })}
                              >
                                <b>{by(c)}</b>
                              </button>
                            )),
                          )}
                    </li>
                  )
                })}
              </ul>
              {shown.length < loose.length && (
                <button type="button" className="pk-more" onClick={() => setMore(true)}>
                  {t`Show ${loose.length - shown.length} more`}
                </button>
              )}
            </section>
          )}
          {nothing && !waits && !failed && (
            <p className="pk-none">
              {gives && !find
                ? t`You have nothing here yet.`
                : t`Nothing called “${text.trim()}” trades here.`}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

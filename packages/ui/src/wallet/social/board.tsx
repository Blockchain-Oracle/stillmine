/** Who really did well: everybody who shows their trades, by what was won in seven or thirty days. */
import { plural, t } from '@lingui/core/macro'
import { sumsOf } from '@stillmine/core/market/results'
import { BOARD_DAYS, type BoardDays, OPENS_WITH, type Place } from '@stillmine/core/social'
import { useMemo, useState } from 'react'
import { useOnline } from '../../data.tsx'
import { People } from '../../icons/bold.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { useHide, useNow, useSaved } from '../bindings.tsx'
import { Subs } from '../explore/words.tsx'
import { Face } from '../face.tsx'
import { useKept } from '../frame.tsx'
import { isLost, Undone } from '../undone.tsx'
import { useBoard, useOwn } from './asks.ts'
import { fansOf } from './person.tsx'
import { type Kind, Sift, type Sifted } from './sift.tsx'
import { Tiny } from './threads.tsx'
import { calledOf, Ghosts, type Opens, Part, type Stands, toneOf, useCents } from './words.tsx'

const DAY = 86_400
/** With fewer than this a kind goes on with everybody else. */
const FEW = 3

export function Board({ now, onOpen }: { now?: Stands | undefined; onOpen: Opens }) {
  const [days, setDays] = useKept<BoardDays>('days', 30)
  const [is, setIs] = useKept<Sifted>('sift', {})
  const online = useOnline()
  const asked = useBoard(days)
  const { data, places, isFetching, refetch } = asked
  const { owner } = useSaved()
  const [all, setAll] = useState(false)
  const { kind = 'all' } = is
  const names = BOARD_DAYS.map((d) => [`${d}`, plural(d, { one: '# day', other: '# days' })] as const)
  const fits = kind === 'all' ? places : places?.filter((p) => p.kinds.includes(kind as Exclude<Kind, 'all'>))
  const rest = kind !== 'all' && fits && fits.length < FEW ? places?.filter((p) => !fits.includes(p)) : []
  const row = (p: Place) => (
    <PlaceRow
      key={p.address}
      of={p}
      at={(places?.indexOf(p) ?? 0) + 1}
      now={now?.k === 'person' && now.who === p.address}
      onPress={() => onOpen(p.address === owner ? { k: 'me' } : { k: 'person', who: p.address })}
    />
  )
  // Nobody has a place while only a few are on it. Until then it says how somebody becomes one of the first.
  if (data && !data.places.length) return <Opening people={data.people} onMe={() => onOpen({ k: 'me' })} />
  return (
    <section className="so-list">
      <header className="so-tops">
        <Subs
          name={t`How far back`}
          all={names}
          now={`${days}`}
          onPick={(d) => setDays(Number(d) as BoardDays)}
        />
        <Sift {...{ is }} onIs={setIs} />
      </header>
      {data && <OwnRow {...{ days, places: data.places }} onOpen={() => onOpen({ k: 'me' })} />}
      {!fits ? (
        isLost(asked, online) ? (
          <Undone
            title={t`Couldn’t get the leaderboard`}
            icon={People}
            busy={isFetching}
            again={() => void refetch()}
          />
        ) : (
          <Ghosts many={8} label={t`Getting the leaderboard`} />
        )
      ) : (
        <>
          {(all ? fits : fits.slice(0, SHOWN)).map(row)}
          {!all && fits.length > SHOWN && (
            <button type="button" className="so-all" onClick={() => setAll(true)}>
              {t`Show all ${fits.length}`}
            </button>
          )}
          {!fits.length && <p className="so-soft">{t`Nobody finished five of those in ${days} days.`}</p>}
          {!!rest?.length && <Part title={t`In everything`}>{rest.slice(0, SHOWN).map(row)}</Part>}
          <p className="so-foot so-threads">
            {t`Each thread is one finished trade. Up won, down lost, and its length is the money. From five trades on.`}
          </p>
        </>
      )}
    </section>
  )
}
const SHOWN = 50

export function PlaceRow({
  of: p,
  at,
  now,
  onPress,
}: {
  of: Place
  at: number
  now?: boolean
  onPress: () => void
}) {
  const { brief } = useCents()
  return (
    <button type="button" className="sc-row so-row so-place" data-now={now || undefined} onClick={onPress}>
      <i>{at}</i>
      <Face of={p.address} name={p.name} />
      <span className="sc-what">
        <b>
          <span>{calledOf(p.address, p.name)}</span>
        </b>
        <small>{t`Won ${p.well} of ${p.many}`}</small>
      </span>
      <Tiny line={p.line} />
      <span className="wl-worth">
        <b data-tone={toneOf(p.won)}>{brief(p.won)}</b>
        {p.fans > 0 && <small>{fansOf(p.fans)}</small>}
      </span>
    </button>
  )
}

/** Their own place, over everybody's. It's there whether anybody else can see it or not. */
function OwnRow({ days, places, onOpen }: { days: BoardDays; places: readonly Place[]; onOpen: () => void }) {
  const { owner } = useSaved()
  const { data } = useOwn()
  const now = useNow(60_000)
  const hide = useHide()
  const { brief } = useCents()
  const mine = places.findIndex((p) => p.address === owner)
  const since = now / 1_000 - days * DAY
  const list = useMemo(() => data?.done.filter((x) => (x.closed ?? 0) >= since) ?? [], [data, since])
  if (!list.length) return null
  const { won, well, many } = sumsOf(list)
  const shown = data?.since !== undefined
  return (
    <button type="button" className="sc-row so-row so-place so-own" onClick={onOpen}>
      <i>{mine >= 0 ? mine + 1 : ''}</i>
      <Face of={owner} name={data?.name} />
      <span className="sc-what">
        <b>
          <span>{t`You`}</span>
        </b>
        <small>{shown ? t`Won ${well} of ${many}` : t`Only you see it`}</small>
      </span>
      <Tiny line={list.map((x) => x.won)} />
      <span className="wl-worth">
        <b data-tone={toneOf(won)}>{hide(brief(won))}</b>
        <small>{shown ? fansOf(data?.fans ?? 0) : t`Show it`}</small>
      </span>
    </button>
  )
}

const BARS = [0.5, 0.9, 0.35, 0.7, 0.45, 1, 0.6, 0.4, 0.8, 0.55]
function Opening({ people, onMe }: { people: number; onMe: () => void }) {
  const { data } = useOwn()
  const shown = data?.since !== undefined
  const missing = Math.max(1, OPENS_WITH - people)
  return (
    <section className="so-list so-opening">
      <div className="so-seats" role="img" aria-label={t`${people} of ${OPENS_WITH} people`}>
        {BARS.map((tall, i) => (
          <i key={tall} data-is={i < people || undefined} style={{ height: `${tall * 100}%` }} />
        ))}
      </div>
      <h2>
        {plural(missing, {
          one: 'It opens with one more person',
          other: 'It opens with # more people',
        })}
      </h2>
      <p>
        {people < 1
          ? t`Whoever shows their trades has a place on it, by what they really won. Yours can be the first.`
          : plural(people, {
              one: 'One person shows their trades already. Everybody who does has a place on it, by what they really won.',
              other:
                '# people show their trades already. Everybody who does has a place on it, by what they really won.',
            })}
      </p>
      <button type="button" className="so-go" onClick={onMe}>
        {shown ? t`See my page` : t`Show my trades`}
        <Onward size={18} />
      </button>
    </section>
  )
}

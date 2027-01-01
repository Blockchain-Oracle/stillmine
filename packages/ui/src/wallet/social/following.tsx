/** Whom they follow and what those people did. With nobody yet: who'd be worth it, and why. */
import { t } from '@lingui/core/macro'
import type { Did, Lately, Place } from '@stillmine/core/social'
import { useMemo } from 'react'
import { useOnline } from '../../data.tsx'
import { People, Plus } from '../../icons/bold.tsx'
import { useMarket, useNow, useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { useKept } from '../frame.tsx'
import { nameOf } from '../thing-names.ts'
import { isLost, Undone } from '../undone.tsx'
import { useBoard, useFollows, useLately, useLive, useOwn, useThing, whenOf } from './asks.ts'
import { Sift, type Sifted } from './sift.tsx'
import { Tiny } from './threads.tsx'
import { calledOf, coinOf, DidRow, Ghosts, type Opens, Part, type Stands, SwapRow } from './words.tsx'

const [SUGGESTS, ROWS] = [5, 40]
/** Whoever holds this long or longer holds for days. In seconds. */
const DAYS = 2 * 86_400

export const FollowButton = ({ who, name }: { who: string; name: string }) => {
  const { has, press } = useFollows()
  const on = has(who)
  return (
    <button
      type="button"
      className="so-follow"
      aria-pressed={on}
      aria-label={on ? t`Following ${name}. Stop` : t`Follow ${name}`}
      onClick={() => press(who)}
    >
      {on ? t`Following` : t`Follow`}
    </button>
  )
}

export function Following({
  now,
  onOpen,
  onBoard,
}: {
  now?: Stands | undefined
  onOpen: Opens
  onBoard: () => void
}) {
  const { all, has } = useFollows()
  const lately = useLately()
  const { list, isFetching, refetch } = lately
  const { list: swaps, at } = useLive()
  const online = useOnline()
  const clock = useNow(30_000) / 1_000
  const [is, setIs] = useKept<Sifted>('sift', {})
  const { kind = 'all' } = is
  const names = useMemo(() => new Map(list?.map((d) => [d.address, d.name])), [list])
  // Ours are told by our server, and those who aren't here by Stellar's own record of the last hour.
  const did = useMemo(() => {
    const ours = (list ?? []).filter((d) => has(d.address)).map((d) => ({ at: whenOf(d.trade), d }))
    const theirs = (swaps ?? []).filter((s) => has(s.who) && !names.has(s.who)).map((s) => ({ at: s.at, s }))
    return [...ours, ...theirs].sort((a, b) => b.at - a.at)
  }, [list, swaps, has, names])
  const fits = did.filter((x) => kind === 'all' || ('d' in x ? x.d.trade.kind : 'coin') === kind)
  const row = (x: { d: Did } | { s: Lately }) =>
    'd' in x ? (
      <DidRow key={`${x.d.address}${x.d.trade.id}`} of={x.d} at={clock} {...{ now, onOpen }} />
    ) : (
      <SwapRow key={x.s.id} of={x.s} {...{ at, now, onOpen }} />
    )
  if (!all.length)
    return (
      <section className="so-list">
        <Suggested onOpen={onOpen} />
        {!!list?.length && (
          <Part title={t`What people did lately`}>{list.slice(0, 8).map((d) => row({ d }))}</Part>
        )}
        <p className="so-foot">
          {t`Follow somebody and what they do shows up here. They see how many follow them, never who.`}
        </p>
        <button type="button" className="so-all" onClick={onBoard}>{t`Find somebody`}</button>
      </section>
    )
  return (
    <section className="so-list">
      <div className="so-faces">
        {all.map((who) => (
          <button key={who} type="button" onClick={() => onOpen({ k: 'person', who })}>
            <Face of={who} name={names.get(who)} size={56} />
            <span>{calledOf(who, names.get(who))}</span>
          </button>
        ))}
        <button type="button" data-find="" onClick={onBoard}>
          <i>
            <Plus size={22} />
          </i>
          <span>{t`Find`}</span>
        </button>
      </div>
      <Part title={t`What they did`} also={<Sift {...{ is }} onIs={setIs} />}>
        {!list && !swaps ? (
          isLost(lately, online) ? (
            <Undone
              title={t`Couldn’t get what they did`}
              icon={People}
              busy={isFetching}
              again={() => void refetch()}
            />
          ) : (
            <Ghosts many={6} label={t`Getting what they did`} />
          )
        ) : fits.length ? (
          fits.slice(0, ROWS).map(row)
        ) : (
          <p className="so-soft">
            {kind === 'all'
              ? t`Nobody you follow traded in the last days.`
              : t`None of those in the last days.`}
          </p>
        )}
      </Part>
    </section>
  )
}

/** Who'd suit them, by what they trade themselves. Worked out here, so nobody is told. */
function Suggested({ onOpen }: { onOpen: Opens }) {
  const { places } = useBoard(30)
  const { owner } = useSaved()
  const { data: own } = useOwn()
  const { data: market } = useMarket()
  const thing = useThing()
  const mine = useMemo(() => new Set([...(own?.done ?? []), ...(own?.open ?? [])].map((x) => x.coin)), [own])
  const others = places?.filter((p) => p.address !== owner).slice(0, SUGGESTS)
  if (!others?.length) return null
  const why = (p: Place) => {
    const both = p.coins.find((c) => mine.has(c))
    const [first = '', second] = p.coins.map((c) => (market ? coinOf(thing(c)) : nameOf(thing(c))))
    if (both) return t`Trades ${coinOf(thing(both))} too`
    if (p.kinds.length === 1 && p.kinds[0] === 'round') return t`Only Up or Down rounds`
    if (p.holds >= DAYS) return t`Holds for days`
    if (p.well * 3 >= p.many * 2) return t`Won ${p.well} of their last ${p.many}`
    return second ? t`Trades ${first} and ${second}` : t`Trades ${first}`
  }
  return (
    <Part title={t`Suggested for you`}>
      {others.map((p) => (
        <div key={p.address} className="so-suggests">
          <button
            type="button"
            className="sc-row so-row"
            onClick={() => onOpen({ k: 'person', who: p.address })}
          >
            <Face of={p.address} name={p.name} />
            <span className="sc-what">
              <b>
                <span>{calledOf(p.address, p.name)}</span>
              </b>
              <small>{why(p)}</small>
            </span>
            <Tiny line={p.line} />
          </button>
          <FollowButton who={p.address} name={calledOf(p.address, p.name)} />
        </div>
      ))}
    </Part>
  )
}

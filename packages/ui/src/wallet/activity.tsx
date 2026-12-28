/** Everything that happened, newest first, back to the first one ever. */
import { t } from '@lingui/core/macro'
import { type Activity, activity, type Item } from '@stillmine/core/read/activity'
import { choices, fits, startOf } from '@stillmine/core/read/find'
import { memo, type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../data.tsx'
import { Button } from '../parts.tsx'
import { TestMoney } from './add.tsx'
import { Began } from './began.tsx'
import { useHome, useKnown, useNews, useSaved, useWallet } from './bindings.tsx'
import { Field, Filter, type Picked, Sums, useMarked, useSays } from './finding.tsx'
import { FirstReceipt } from './first-receipt.tsx'
import { Title, useKept, useReadTo } from './frame.tsx'
import { useHistory } from './history.ts'
import { InOut, InOutWaits } from './inout.tsx'
import { ActivityNeeds, useNeeds, useWrong } from './need.tsx'
import { BY_ITSELF, Older } from './older.tsx'
import { Again, Unread, Waiting } from './pieces.tsx'
import { Rows } from './rows.tsx'
import { useView } from './send/view.ts'
import { Sheet } from './sheet.tsx'
import { Spam } from './spam.tsx'
import './swap/swap.css'
import './activity.css'

/** The same, on the way to a month they picked. */
const TO_A_MONTH = 25

/** `top`: whose wallet this is, and the way to the others. */
export function ActivityPage({ top }: { top: ReactNode }) {
  const q = useHome()
  const { actions } = useWallet()
  const { guard, network, place } = useSaved()
  const { pages, older, is } = useHistory()
  const around = useAround()
  const { online } = around
  const [, go] = useLocation()
  const page = useReadTo()
  const box = useRef<HTMLDivElement>(null)
  const { view, open, close } = useView<'filter'>('/activity')
  const [picked, setPicked] = useKept<Picked>('picked', {})
  const [words, setWords] = useKept('words', '')
  const [strangers, setStrangers] = useKept('strangers', false)
  const says = useSays()
  // Search can send them here while the page is open already.
  const came = useHistoryState<{ sent?: number; words?: string } | null>()
  const sent = came?.sent
  // biome-ignore lint/correctness/useExhaustiveDependencies: once each time they're sent
  useEffect(() => {
    if (sent) setWords(came?.words ?? '')
  }, [sent])
  const news = useNews()
  /** The news they've seen come in. Looking for something draws the list again, and that isn't news. */
  const [told, setTold] = useState<typeof news>()
  // The time only matters for "Today", so a list of a thousand isn't sorted again every few seconds.
  const now = Math.floor(around.now / 60_000) * 60_000
  const known = useKnown(pages?.rows)
  const prices = q.data?.prices
  // Typing never waits for a long list.
  const typed = useDeferredValue(words.trim())
  const looks = !!typed || Object.keys(picked).length > 0
  const how = useMemo(
    () => ({ ...{ now, known, guard, strangers }, ...(prices && { prices }) }),
    [now, known, guard, strangers, prices],
  )
  const whole = useMemo(() => activity(actions, pages?.rows ?? [], how), [actions, pages, how])
  const list = useMemo(
    () =>
      looks
        ? activity(actions, pages?.rows ?? [], { ...how, only: fits({ ...picked, words: typed }, says) })
        : whole,
    [looks, actions, pages, how, picked, typed, says, whole],
  )
  const [everything, found] = useMemo(() => [whole, list].map(flat) as [Item[], Item[]], [whole, list])
  const has = useMemo(() => choices(everything), [everything])
  const count = found.length
  const needs = useNeeds(q.data)
  const need = useWrong(needs, q.data)
  /** On top already. */
  const going = list.now.filter((i) => i.from !== 'here' || i.action.id !== need?.id)
  const unread = !q.data && (q.isError || !online)
  const loading = !q.data && !unread
  /** The money is told first. Until the list has had its turn too, nothing is wrong with it. */
  const reading = loading || (!!q.data && !pages && q.isFetching)
  const oldest = pages?.rows.at(-1)?.at
  /** There's more to read that could be what they're looking for. */
  const more = !!pages?.more && !(picked.month && oldest && oldest < startOf(picked.month))
  const fresh = news === told ? undefined : news?.hashes
  /** Nothing ever happened here, so there's nothing to look for either. */
  const never = !!pages && !everything.length && !pages.more && !list.tiny
  useMarked(box, typed, found)

  const pick = (p: Picked) => [setTold(news), setPicked(p)]
  return (
    <main className="sc sw ac" ref={page}>
      <header className="sc-top sw-top">{top}</header>
      <div className="sw-main">
        <div className="sw-title">
          <Title className="">{t`Activity`}</Title>
          {network === 'testnet' && <span>{t`Testnet`}</span>}
        </div>
        <ActivityNeeds need={need} />
        {!looks && (reading ? <InOutWaits /> : !never && <InOut home={q.data} />)}
        {(reading || (pages && !never)) && (
          <Field
            {...{ picked, words, has }}
            inert={!pages}
            onPicked={pick}
            onWords={(w) => [setTold(news), setWords(w)]}
            onFilter={() => open('filter')}
          />
        )}
        {looks && <Sums items={found} coin={picked.coin} since={more ? oldest : undefined} />}
        <div className="ac-list" ref={box}>
          {q.data?.history?.behind && !need?.stale && (
            <Again busy={q.isFetching} onClick={() => void q.refetch()}>
              {t`Couldn’t load the newest ones.`}
            </Again>
          )}
          {going.length > 0 && <Group name={t`On its way`} items={going} />}
          {list.tiny > 0 && (
            <Spam count={list.tiny} shown={strangers} onTurn={() => setStrangers(!strangers)} />
          )}
          {list.months.map((m) => (
            <Group key={m.name} name={m.name} items={m.items} fresh={fresh} />
          ))}
          {reading && (
            <section>
              <h2>
                <span className="ghost" style={{ width: 88, height: 14 }} />
              </h2>
              <Waiting label={t`Loading your activity`} of={[132, 120, 126, 110, 138]} />
            </section>
          )}
          {more && (
            <Older
              key={`${typed} ${Object.values(picked).join()}`}
              // A month is somewhere for certain, so it's read until it's there.
              most={picked.month ? TO_A_MONTH : BY_ITSELF}
              {...{ older, is, count, online }}
            />
          )}
          {pages && !more && !looks && oldest && <Began at={oldest} />}
          {pages && looks && !count && !more && !list.tiny && (
            <div className="ac-none">
              <h2>{t`Nothing like that`}</h2>
              <Button quiet onClick={() => [pick({}), setWords('')]}>{t`Show everything`}</Button>
            </div>
          )}
        </div>
        {unread && (
          <div className="ac-none">
            <Unread online={online} busy={q.isFetching} onAgain={() => q.refetch()} />
          </div>
        )}
        {q.data && !pages && !reading && (
          <div className="ac-none">
            <h2>{t`Couldn’t load your activity`}</h2>
            <p>{t`Your money is fine. This is only the list.`}</p>
            <Button busy={q.isFetching} onClick={() => q.refetch()}>{t`Try again`}</Button>
          </div>
        )}
        {never && (
          <div className="ac-none ac-first">
            <FirstReceipt />
            <h2>{t`Your first receipt lands here`}</h2>
            <p>{t`Everything you send, get and swap has one.`}</p>
            {place.friendbot && <TestMoney />}
            <Button
              quiet={!!place.friendbot}
              onClick={() => go('/receive', { state: { from: '/activity' } })}
            >{t`Get paid`}</Button>
          </div>
        )}
      </div>
      <Sheet
        of={
          view && pages
            ? {
                ...{ name: t`Filter`, view: 'filter' },
                children: (
                  <Filter
                    {...{ picked, count, more, says }}
                    words={typed}
                    items={everything}
                    onPicked={pick}
                    onClose={close}
                  />
                ),
              }
            : undefined
        }
        onClose={close}
      />
    </main>
  )
}
/** What's on its way too, newest first. */
const flat = (a: Activity) => [...a.now, ...a.months.flatMap((m) => m.items)]

/** `fresh`: what landed while they were looking opens its own room. */
const Group = memo(({ name, items, fresh }: { name: string; items: Item[]; fresh?: string[] }) => (
  <section aria-label={name}>
    <h2>{name}</h2>
    <Rows
      items={items}
      many
      look={(i) => (i.from === 'stellar' && fresh?.includes(i.row.hash) ? 'wl-fresh' : '')}
    />
  </section>
))

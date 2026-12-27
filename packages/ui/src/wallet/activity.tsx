/** Everything that happened, newest first, back to the first one ever. */
import { t } from '@lingui/core/macro'
import { type Activity, activity, type Item } from '@stillmine/core/read/activity'
import { choices, fits, startOf } from '@stillmine/core/read/find'
import { memo, type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Button, Spinner } from '../parts.tsx'
import { useHome, useKnown, useNews, useSaved, useWallet } from './bindings.tsx'
import { Field, Filter, type Picked, Sums, useMarked, useSays } from './finding.tsx'
import { Title, useKept, useReadTo } from './frame.tsx'
import { useHistory } from './history.ts'
import { ActivityNeeds, useNeeds, useWrong } from './need.tsx'
import { Again, Unread, Waiting } from './pieces.tsx'
import { Rows } from './rows.tsx'
import { useView } from './send/view.ts'
import { Sheet } from './sheet.tsx'
import { Spam } from './spam.tsx'
import './swap/swap.css'
import './activity.css'

/** Pages read by themselves while nothing on them fits. Then they decide whether to go on. */
const BY_ITSELF = 5
/** The same, on the way to a month they picked. */
const TO_A_MONTH = 25

/** `top`: whose wallet this is, and the way to the others. */
export function ActivityPage({ top }: { top: ReactNode }) {
  const q = useHome()
  const { actions } = useWallet()
  const { guard, network } = useSaved()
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
          <div className="ac-none">
            <h2>{t`Nothing here yet`}</h2>
            <p>{t`Money you send and receive shows here.`}</p>
            <Button onClick={() => go('/receive', { state: { from: '/activity' } })}>{t`Get paid`}</Button>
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

/** Reads the next page before they reach the end of this one. */
function Older({
  older,
  is,
  count,
  most,
  online,
}: {
  older: () => Promise<void>
  is: 'idle' | 'busy' | 'failed'
  count: number
  most: number
  online: boolean
}) {
  const end = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const empty = useRef({ count, pages: 0 })
  useEffect(() => {
    if (!end.current) return
    const seen = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), { rootMargin: '600px' })
    seen.observe(end.current)
    return () => seen.disconnect()
  }, [])
  if (empty.current.count !== count) empty.current = { count, pages: 0 }
  const tired = empty.current.pages >= most
  useEffect(() => {
    if (!near || is !== 'idle' || !online || tired) return
    empty.current.pages++
    void older()
  }, [near, is, online, tired, older])
  return (
    <div ref={end} className="wl-older">
      {is === 'failed' ? (
        <Again
          onClick={() => {
            empty.current.pages = 0
            void older()
          }}
        >
          {t`Couldn’t load older ones.`}
        </Again>
      ) : tired ? (
        <button
          type="button"
          className="wl-text"
          onClick={() => {
            empty.current.pages = 0
            void older()
          }}
        >
          {t`Look further back`}
        </button>
      ) : (
        online && (
          <span role="status" aria-label={t`Loading older ones`}>
            <Spinner />
          </span>
        )
      )}
    </div>
  )
}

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

/** Everything that happened, newest first, back to the first one ever. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { activity, FILTERS, type Filter, type Item } from '@stillmine/core/read/activity'
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Button, Spinner } from '../parts.tsx'
import { State, useBalance } from './balance.tsx'
import { useHome, useKnown, useNews, useSaid, useSaved, useWallet } from './bindings.tsx'
import { Title, useKept } from './frame.tsx'
import { useHistory } from './history.ts'
import { ActivityNeeds, useNeeds, useWrong } from './need.tsx'
import { Again, Unread, Waiting, Words } from './pieces.tsx'
import { Own } from './protection/own.tsx'
import { Rows } from './rows.tsx'
import { Scene } from './scene.tsx'

const NAMES: Record<Filter, string> = {
  get all() {
    return t`All`
  },
  get sent() {
    return t`Sent`
  },
  get received() {
    return t`Received`
  },
  get swaps() {
    return t`Swaps`
  },
  get security() {
    return t`Security`
  },
}
const NONE: Record<Filter, string> = {
  get all() {
    return t`Nothing here yet`
  },
  get sent() {
    return t`Nothing sent yet`
  },
  get received() {
    return t`Nothing received yet`
  },
  get swaps() {
    return t`No swaps yet`
  },
  get security() {
    return t`No security changes yet`
  },
}
/** Pages read by themselves while nothing on them fits. Then they decide whether to go on. */
const BY_ITSELF = 5

/** `top`: whose wallet this is, and the way to the others. */
export function ActivityPage({ top }: { top: ReactNode }) {
  const q = useHome()
  const { actions } = useWallet()
  const { guard } = useSaved()
  const { pages, older, is } = useHistory()
  const around = useAround()
  const { online } = around
  const [, go] = useLocation()
  const [filter, setFilter] = useKept<Filter>('filter', 'all')
  const [strangers, setStrangers] = useKept('strangers', false)
  const news = useNews()
  /** The news they've seen come in. Picking other words draws the list again, and that isn't news. */
  const [told, setTold] = useState<typeof news>()
  // The time only matters for "Today", so a list of a thousand isn't sorted again every few seconds.
  const now = Math.floor(around.now / 60_000) * 60_000
  const known = useKnown(pages?.rows)
  const prices = q.data?.prices
  const list = useMemo(
    () =>
      activity(actions, pages?.rows ?? [], {
        now,
        filter,
        known,
        guard,
        strangers,
        ...(prices && { prices }),
      }),
    [actions, pages, now, filter, known, guard, strangers, prices],
  )
  const count = list.months.reduce((n, m) => n + m.items.length, 0)
  const nothing = !list.now.length && !count
  const needs = useNeeds(q.data)
  const need = useWrong(needs, q.data)
  /** On top already. */
  const going = list.now.filter((i) => i.from !== 'here' || i.action.id !== need?.id)
  const unread = !q.data && (q.isError || !online)
  const loading = !q.data && !unread
  /** The money is told first. Until the list has had its turn too, nothing is wrong with it. */
  const reading = loading || (!!q.data && !pages && q.isFetching)
  const { above, held } = useBalance(q.data, unread)
  const { ask } = needs
  const said = useSaid(news)
  const fresh = news === told ? undefined : news?.hashes

  return (
    <Scene
      state={q.data?.opened && !q.data.oldKey && !ask?.unsure ? 'safe' : undefined}
      {...{ top, above, held }}
      chip={<State {...{ loading }} news={said} home={q.data} unsure={ask?.unsure} />}
    >
      <Title className="sr-only">{t`Activity`}</Title>
      <ActivityNeeds need={need} />
      <div className="sc-days">
        {(pages ? pages.rows.length > 0 : reading) && (
          <Words
            name={t`Show`}
            all={FILTERS.map((f) => [f, NAMES[f]] as const)}
            now={filter}
            onPick={(f) => [setTold(news), setFilter(f)]}
          />
        )}
        {q.data?.history?.behind && !need?.stale && (
          <Again busy={q.isFetching} onClick={() => void q.refetch()}>
            {t`Couldn’t load the newest ones.`}
          </Again>
        )}
        {going.length > 0 && <Group name={t`On its way`} items={going} />}
        {list.tiny > 0 && (
          <button
            type="button"
            className="wl-extra"
            aria-expanded={strangers}
            onClick={() => setStrangers(!strangers)}
          >
            <Trans>
              {list.tiny} likely spam · <u>{strangers ? t`Hide` : t`Show`}</u>
            </Trans>
          </button>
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
        {pages?.more && <Older key={filter} older={older} is={is} count={count} online={online} />}
      </div>
      {unread && <Unread online={online} busy={q.isFetching} onAgain={() => q.refetch()} />}
      {q.data && !pages && !reading && (
        <>
          <h2 className="sc-title">{t`Couldn’t load your activity`}</h2>
          <p className="sc-say">{t`Your money is fine. This is only the list.`}</p>
          <div className="sc-foot">
            <Button busy={q.isFetching} onClick={() => q.refetch()}>{t`Try again`}</Button>
          </div>
        </>
      )}
      {pages && nothing && !pages.more && (
        <>
          <h2 className="sc-title">{NONE[filter]}</h2>
          {filter === 'all' && (
            <>
              <p className="sc-say">{t`Money you send and receive shows here.`}</p>
              <div className="sc-foot">
                <Button onClick={() => go('/receive', { state: '/activity' })}>{t`Get paid`}</Button>
              </div>
            </>
          )}
        </>
      )}
    </Scene>
  )
}

/** Reads the next page before they reach the end of this one. */
function Older({
  older,
  is,
  count,
  online,
}: {
  older: () => Promise<void>
  is: 'idle' | 'busy' | 'failed'
  count: number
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
  const tired = empty.current.pages >= BY_ITSELF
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

/** A tab whose screens aren't built yet says so, and nothing more. */
export const NotYet = ({ top, title, children }: { top: ReactNode; title: string; children: string }) => (
  <Own step={title} top={top}>
    <Title className="sc-title">{title}</Title>
    <p className="sc-say">{children}</p>
  </Own>
)

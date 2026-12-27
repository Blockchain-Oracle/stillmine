/** Everything that happened, in the phone's app. The website and the extension have a newer page of the same name. */
import { t } from '@lingui/core/macro'
import { activity, type Item } from '@stillmine/core/read/activity'
import { fits, KINDS, type Kind } from '@stillmine/core/read/find'
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../../../packages/ui/src/data.tsx'
import { Button, Spinner } from '../../../../../packages/ui/src/parts.tsx'
import { Came, useBalance } from '../../../../../packages/ui/src/wallet/balance.tsx'
import {
  useHome,
  useKnown,
  useNews,
  useSaid,
  useSaved,
  useWallet,
} from '../../../../../packages/ui/src/wallet/bindings.tsx'
import { Title, useKept } from '../../../../../packages/ui/src/wallet/frame.tsx'
import { useHistory } from '../../../../../packages/ui/src/wallet/history.ts'
import { ActivityNeeds, useNeeds, useWrong } from '../../../../../packages/ui/src/wallet/need.tsx'
import { Again, Unread, Waiting, Words } from '../../../../../packages/ui/src/wallet/pieces.tsx'
import { Rows } from '../../../../../packages/ui/src/wallet/rows.tsx'
import { Scene } from '../../../../../packages/ui/src/wallet/scene.tsx'
import { Spam } from '../../../../../packages/ui/src/wallet/spam.tsx'
import { inDrawer } from '../../../../../packages/ui/src/wallet/swap/over.ts'

type Filter = 'all' | Kind
const FILTERS: readonly Filter[] = ['all', ...KINDS]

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
  get earn() {
    return t`Earn`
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
  get earn() {
    return t`Nothing lent or borrowed yet`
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
        only: filter === 'all' ? undefined : fits({ kind: filter }),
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
  const { unsure } = needs
  const said = useSaid(news)
  const fresh = news === told ? undefined : news?.hashes

  return (
    <Scene
      state={q.data?.opened && !q.data.oldKey && !unsure ? 'safe' : undefined}
      {...{ top, above, held }}
      chip={!inDrawer && said && <Came of={said} />}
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
                <Button
                  onClick={() => go('/receive', { state: { from: '/activity' } })}
                >{t`Get paid`}</Button>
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

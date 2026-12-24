/** Everything that happened, newest first, back to the first one ever. */
import { accountOf } from '@stillmine/core/address'
import { isPaid } from '@stillmine/core/people'
import { activity, FILTERS, type Filter, type Item } from '@stillmine/core/read/activity'
import { notesFor } from '@stillmine/core/read/view'
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Button, Spinner } from '../parts.tsx'
import { useHome, useWaited, useWallet } from './bindings.tsx'
import { Page } from './frame.tsx'
import { useHistory } from './history.ts'
import { NeedsYou, useNeeds } from './home.tsx'
import { Ghost, Net, Unread, Words } from './pieces.tsx'
import { Rows } from './rows.tsx'
import type { Showing } from './sheets.tsx'

const NAMES: Record<Filter, string> = {
  all: 'All',
  sent: 'Sent',
  received: 'Received',
  swaps: 'Swaps',
  security: 'Security',
}
const NONE: Record<Filter, string> = {
  all: 'Nothing here yet',
  sent: 'Nothing sent yet',
  received: 'Nothing received yet',
  swaps: 'No swaps yet',
  security: 'No security changes yet',
}
/** Pages read by themselves while nothing on them fits. Then they decide whether to go on. */
const BY_ITSELF = 5

export function ActivityPage({ show }: { show: (s: Showing) => void }) {
  const q = useHome()
  const { actions, people, wallets } = useWallet()
  const { pages, older, is } = useHistory()
  const around = useAround()
  const { online } = around
  const waited = useWaited(2_000)
  const [, go] = useLocation()
  const [filter, setFilter] = useState<Filter>('all')
  const [strangers, setStrangers] = useState(false)
  // The time only matters for "Today", so a list of a thousand isn't sorted again every few seconds.
  const now = Math.floor(around.now / 60_000) * 60_000
  const known = useMemo(
    () =>
      new Set([
        ...(pages?.rows ?? []).flatMap((r) => (isPaid(r) ? [r.who] : [])),
        ...[...people.map((p) => p.address), ...wallets.map((w) => w.owner)].map(accountOf),
      ]),
    [pages, people, wallets],
  )
  const prices = q.data?.prices
  const list = useMemo(
    () => activity(actions, pages?.rows ?? [], { now, filter, known, strangers, ...(prices && { prices }) }),
    [actions, pages, now, filter, known, strangers, prices],
  )
  const count = list.months.reduce((n, m) => n + m.items.length, 0)
  const nothing = !list.now.length && !count
  const all = useNeeds(q.data)
  // What finishes by itself needs nobody.
  const needs = all.ask?.calm ? { ...all, ask: undefined } : all
  const isStuck = (i: Item) => i.from === 'here' && i.action.state === 'halfway' && !!i.action.stuck
  const stuck = list.now.filter(isStuck)
  const going = list.now.filter((i) => !isStuck(i))
  const unread = !q.data && (q.isError || !online)
  /** The list may be missing the very payment they came to look for. */
  const old =
    (q.isError || !online || waited ? notesFor(q, around)[0] : undefined) ??
    (q.data?.history?.behind ? 'Couldn’t load the newest ones' : undefined)

  return (
    <Page title="Activity" end={<Net />}>
      {pages && pages.rows.length > 0 && (
        <Words name="Show" all={FILTERS.map((f) => [f, NAMES[f]] as const)} now={filter} onPick={setFilter} />
      )}
      {old && (
        <p className="wl-say" role="status">
          {old}
        </p>
      )}
      {(stuck.length > 0 || (filter === 'all' && (needs.left || needs.warn || needs.ask))) && (
        <section className="wl-latest" aria-label="Needs you">
          <h2>Needs you</h2>
          {stuck.length > 0 && <Rows items={stuck} show={show} />}
          {filter === 'all' && <NeedsYou needs={needs} />}
        </section>
      )}
      {going.length > 0 && <Group name="On its way" items={going} show={show} />}
      {list.tiny > 0 && (
        <button
          type="button"
          className="wl-extra"
          aria-expanded={strangers}
          onClick={() => setStrangers(!strangers)}
        >
          {list.tiny} likely spam · {strangers ? 'Hide' : 'Show'}
        </button>
      )}
      {list.months.map((m) => (
        <Group key={m.name} name={m.name} items={m.items} show={show} />
      ))}
      {!q.data && !unread && (
        <div className="wl-latest" role="status" aria-label="Loading your activity">
          <h2>
            <span className="ghost" style={{ width: 88, height: 14 }} />
          </h2>
          {[132, 120, 126, 132, 120].map((w, n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: they never change places
            <Ghost key={n} name={w} mark="wl-mark" />
          ))}
        </div>
      )}
      {unread && <Unread online={online} busy={q.isFetching} onAgain={() => q.refetch()} />}
      {q.data && !pages && (
        <Broken title="Couldn’t load your activity" text="Your money is fine. This is only the list.">
          <Button className="mt-4 !h-12 !w-auto" busy={q.isFetching} onClick={() => q.refetch()}>
            Try again
          </Button>
        </Broken>
      )}
      {pages &&
        nothing &&
        !pages.more &&
        (filter === 'all' ? (
          <Broken title={NONE.all} text="Money you send and receive shows here.">
            <Button className="mt-4 !h-12 !w-auto" onClick={() => go('/receive', { state: '/activity' })}>
              Receive
            </Button>
          </Broken>
        ) : (
          <Broken title={NONE[filter]} />
        ))}
      {pages?.more && <Older key={filter} older={older} is={is} count={count} online={online} />}
    </Page>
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
      {is === 'failed' || tired ? (
        <button
          type="button"
          className="wl-text"
          onClick={() => {
            empty.current.pages = 0
            void older()
          }}
        >
          {is === 'failed' ? 'Couldn’t load older ones. Try again' : 'Look further back'}
        </button>
      ) : (
        online && (
          <span role="status" aria-label="Loading older ones">
            <Spinner />
          </span>
        )
      )}
    </div>
  )
}

const Broken = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => (
  <div className="wl-broken">
    <h2>{title}</h2>
    {text && <p>{text}</p>}
    {children}
  </div>
)

const Group = memo(({ name, items, show }: { name: string; items: Item[]; show: (s: Showing) => void }) => (
  <section className="wl-latest" aria-label={name}>
    <h2>{name}</h2>
    <Rows items={items} show={show} many />
  </section>
))

/** A tab whose screens aren't built yet says so, and nothing more. */
export const NotYet = ({ title, back, children }: { title: string; back?: string; children: string }) => (
  <Page title={title} back={back}>
    <p className="wl-say">{children}</p>
  </Page>
)

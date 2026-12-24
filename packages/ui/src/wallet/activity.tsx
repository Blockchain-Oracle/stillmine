import { activity } from '@stillmine/core/read/activity'
import { notesFor } from '@stillmine/core/read/view'
import type { ReactNode } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Button } from '../parts.tsx'
import { useHome, useSaved, useWaited, useWallet } from './bindings.tsx'
import { Page } from './frame.tsx'
import { Ghost, Unread } from './pieces.tsx'
import { Happened } from './rows.tsx'
import type { Showing } from './sheets.tsx'

export function ActivityPage({ show }: { show: (s: Showing) => void }) {
  const q = useHome()
  const { actions } = useWallet()
  const { owner, place } = useSaved()
  const around = useAround()
  const { now, online } = around
  const waited = useWaited(2_000)
  const [, go] = useLocation()
  const history = q.data?.history
  const { now: running, months } = activity(actions, history?.rows ?? [], now)
  const nothing = !running.length && !months.length
  const unread = !q.data && (q.isError || !online)
  /** The list may be missing the very payment they came to look for. */
  const old =
    (q.isError || !online || waited ? notesFor(q, around)[0] : undefined) ??
    (history?.behind ? 'Couldn’t load the newest ones' : undefined)

  return (
    <Page title="Activity">
      {old && (
        <p className="wl-say" role="status">
          {old}
        </p>
      )}
      {running.length > 0 && (
        <Group name="On its way">
          {running.map((i) => (
            <li key={i.id}>
              <Happened item={i} show={show} />
            </li>
          ))}
        </Group>
      )}
      {months.map((m) => (
        <Group key={m.name} name={m.name}>
          {m.items.map((i) => (
            <li key={i.id}>
              <Happened item={i} show={show} />
            </li>
          ))}
        </Group>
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
      {q.data && !history && (
        <div className="wl-broken">
          <h2>Couldn’t load your activity</h2>
          <p>Your money is fine. This is only the list.</p>
          <Button className="mt-4 !h-12 !w-auto" busy={q.isFetching} onClick={() => q.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {history && nothing && (
        <div className="wl-broken">
          <h2>Nothing here yet</h2>
          <p>Money you send and receive shows here.</p>
          <Button className="mt-4 !h-12 !w-auto" onClick={() => go('/receive', { state: '/activity' })}>
            Receive
          </Button>
        </div>
      )}
      {history?.more && (
        <a
          href={`${place.explorer}/account/${owner}`}
          target="_blank"
          rel="noreferrer"
          className="wl-text mt-2 grid place-items-center"
        >
          See older ones on the public record
        </a>
      )}
    </Page>
  )
}

const Group = ({ name, children }: { name: string; children: ReactNode }) => (
  <section className="wl-latest" aria-label={name}>
    <h2>{name}</h2>
    <ul>{children}</ul>
  </section>
)

/** A tab whose screens aren't built yet says so, and nothing more. */
export const NotYet = ({ title, back, children }: { title: string; back?: string; children: string }) => (
  <Page title={title} back={back}>
    <p className="wl-say">{children}</p>
  </Page>
)

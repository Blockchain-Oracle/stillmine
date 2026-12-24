import { type NetworkId, TIME } from '@stillmine/core/config'
import { showAmount } from '@stillmine/core/money'
import { useEffect, useState } from 'react'
import { useAccount } from './data.tsx'
import { Button, Quiet, Row, Shimmer } from './parts.tsx'

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** True once `at` is more than a minute ago, without asking anyone. */
function useOld(at: number) {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), TIME.block)
    return () => clearInterval(id)
  }, [])
  return at > 0 && now - at > TIME.old
}

/** What an address holds: first load, live, old, offline, never used, and couldn't read. Failed never looks empty. */
export function Balance({ network, address }: { network: NetworkId; address: string }) {
  const q = useAccount(network, address)
  const old = useOld(q.dataUpdatedAt)
  const offline = q.fetchStatus === 'paused'

  if (!q.data) {
    if (offline)
      return (
        <div className="grid gap-1 py-14 text-center">
          <p className="text-title">You’re offline</p>
          <p className="font-normal text-muted">This balance hasn’t been loaded on this device before.</p>
        </div>
      )
    if (q.isError)
      return (
        <div className="grid justify-items-center gap-1 py-14 text-center">
          <p className="text-title">Couldn’t reach Stellar</p>
          <p className="font-normal text-muted">The money is fine. We just couldn’t read it.</p>
          <Button quiet className="mt-3 !w-auto" busy={q.isFetching} onClick={() => q.refetch()}>
            Try again
          </Button>
        </div>
      )
    return (
      <div role="status" aria-label="Loading">
        <Shimmer className="mx-auto my-1 h-8 w-36 rounded-chip" />
        <div className="mt-6">
          {[0, 1, 2].map((n) => (
            <div
              key={n}
              className="flex h-14 items-center justify-between border-line border-t first:border-0"
            >
              <Shimmer className="h-3.5 w-20 rounded-full" />
              <Shimmer className="h-3.5 w-16 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  const [xlm, ...others] = q.data.coins
  const amount = showAmount(xlm?.amount ?? '0')
  // The big size holds twelve characters on a 320 px screen. Longer amounts step down instead of wrapping.
  const size = amount.length > 18 ? 'text-title' : amount.length > 12 ? 'text-amount' : 'text-balance'
  return (
    <div>
      <p className={`${size} whitespace-nowrap text-center tabular-nums`}>{amount} XLM</p>
      {(offline || q.isError || old) && (
        <Quiet>
          {offline ? 'You’re offline. ' : q.isError ? 'Couldn’t reach Stellar. ' : ''}Updated{' '}
          {clock(q.dataUpdatedAt)}
        </Quiet>
      )}
      {!q.data.opened && (
        <Quiet>Nobody has sent this address any XLM yet. It opens with its first payment.</Quiet>
      )}
      <ul className="mt-6">
        {others.map((c) => (
          <Row
            key={c.id}
            title={c.code}
            note={c.issuer && `${c.issuer.slice(0, 4)}…${c.issuer.slice(-4)}`}
            end={showAmount(c.amount)}
          />
        ))}
      </ul>
    </div>
  )
}

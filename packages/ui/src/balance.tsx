import type { NetworkId } from '@stillmine/core/config'
import { showAmount } from '@stillmine/core/money'
import { accountView } from '@stillmine/core/read/view'
import { useAccount, useAround } from './data.tsx'
import { Button, Quiet, Row, Shimmer } from './parts.tsx'

/** What an address holds. Failed never looks empty. */
export function Balance({ network, address }: { network: NetworkId; address: string }) {
  const q = useAccount(network, address)
  const view = accountView(q, useAround())

  if (view.kind === 'loading')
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

  if (view.kind === 'missing')
    return (
      <div className="grid justify-items-center gap-1 py-14 text-center">
        <p className="text-title">{view.title}</p>
        <p className="text-balance font-normal text-muted">{view.text}</p>
        {view.retry && (
          <Button quiet className="mt-3 !w-auto" busy={q.isFetching} onClick={() => q.refetch()}>
            Try again
          </Button>
        )}
      </div>
    )

  const [xlm, ...others] = view.account.coins
  const amount = showAmount(xlm?.amount ?? '0')
  // The big size holds twelve characters on a 320 px screen. Longer amounts step down instead of wrapping.
  const size = amount.length > 18 ? 'text-title' : amount.length > 12 ? 'text-amount' : 'text-total'
  return (
    <div>
      <p className={`${size} whitespace-nowrap text-center tabular-nums`}>{amount} XLM</p>
      {view.notes.map((n) => (
        <Quiet key={n}>{n}</Quiet>
      ))}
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

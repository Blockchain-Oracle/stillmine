/**
 * Money that lands while they're on any page but Home, which has a line for it. The start of its receipt comes out of the
 * top edge, with whoever paid on it. A press opens the rest.
 */
import { t } from '@lingui/core/macro'
import type { Arrival } from '@stillmine/core/read/arrivals'
import { ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { useLocation } from 'wouter'
import { useCalled, useHome, useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { brief, fromWhom } from '../pieces.tsx'
import { Coin } from '../swap/note.tsx'
import { Slip, useSlip } from './slip.tsx'

/** `news`: watched for by whoever draws this, so nothing is missed while this code is still on its way. `told`: whatever is on screen already says it. `under`: the page the receipt goes over. */
export function Arriving({ news, told, under }: { news: Arrival | undefined; told: boolean; under: string }) {
  const { now: a, leaves, away } = useSlip(news, () => told)
  const { id } = useSaved()
  const { data } = useHome()
  const called = useCalled()
  const [at, go] = useLocation()
  if (!a) return null
  const from = a.hashes.length === 1 && !a.across ? a.from : undefined
  const row = data?.history?.rows.find((r) => r.hash === a.hashes[0] && r.coin?.id === a.coin)
  const open = () => {
    away()
    if (a.hashes.length > 1 || !row) return go('/activity')
    go(`/activity/${encodeURIComponent(row.id)}`, {
      // One drawer takes the other one's place, so Back still goes to the page.
      replace: at !== under,
      state: { row, of: id, from: under },
    })
  }
  return (
    <Slip
      key={a.hashes[0]}
      {...{ leaves }}
      face={
        from ? (
          <Face of={from} name={called(from) === short(from) ? undefined : called(from)} size={46} />
        ) : (
          <Coin of={{ coin: a.coin, at: 'stellar' }} size={46} />
        )
      }
      title={ltr(`+${brief(a.amount)}\u00a0${a.code}`)}
      text={t`From ${fromWhom(a, called)}`}
      onOpen={open}
      onAway={away}
    />
  )
}

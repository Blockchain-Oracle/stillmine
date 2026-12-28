/** The way to what others say about dollars that cross: the other network's own public record, and Circle's. */
import { t } from '@lingui/core/macro'
import { saidAbout } from '@stillmine/core/across/circle'
import { OTHERS, type OtherId } from '@stillmine/core/config'
import { recordAt } from '@stillmine/core/config/others'
import type { ReactNode } from 'react'
import { useSaved } from '../bindings.tsx'

const There = ({ to, children }: { to: string; children: ReactNode }) => (
  <a href={to} target="_blank" rel="noreferrer" className="wl-text grid place-items-center">
    {children}
  </a>
)
/**
 * Circle's own words about it, once it's late. They're all it takes to bring it to its end, and anyone may do that: whose
 * it is stands in them.
 */
export function ByHand({ from, hash }: { from: Parameters<typeof saidAbout>[1]; hash: string }) {
  const { network } = useSaved()
  return <There to={saidAbout(network, from, hash)}>{t`See what Circle says`}</There>
}
export function RecordThere({ at, hash }: { at: OtherId; hash: string }) {
  const { network } = useSaved()
  return <There to={recordAt(network, at, hash)}>{t`See it on ${OTHERS[at].name}`}</There>
}

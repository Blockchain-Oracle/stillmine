/** What somebody asks for, and every payment that came since. */
import type { NetworkId } from '@stillmine/core/config'
import type { Ask } from '@stillmine/core/people/links'
import { toLink } from '@stillmine/core/people/make-link'
import { cameSince } from '@stillmine/core/read/arrivals'
import { shownSince } from '@stillmine/core/read/query'
import type { Row } from '@stillmine/core/read/rows'
import { useQuery } from '@tanstack/react-query'
import { ownOf, useHome, useSaved, useWallet } from '../bindings.tsx'

/** It's kept with the page itself, so Back and a reload find it, however long they were away. */
export interface Asked {
  coin: string
  amount: string
  note: string
  /** Whose address is in it, where, and when the link was made. */
  to?: string
  network?: NetworkId
  at?: number
  /** Whoever they mean to send it to. It isn't in the link: anyone who has that can pay it. */
  who?: string
  /** What paid it. Kept once it's seen: newer payments push it out of the history's first page. */
  paid?: Row
  /** The page Back goes to. */
  from?: string
}
export const isAsked = (s: unknown): s is Asked =>
  !!s && typeof s === 'object' && 'amount' in s && 'coin' in s
export const NOTHING: Asked = { coin: 'native', amount: '', note: '' }
/** As much as fits in a link and is still read before paying. */
export const NOTE = 80

/** With more than this in it, its squares get too small for a camera on a phone's screen. */
const READS = 331
/** What the code holds: as much of the note as a camera can still read. The link has all of it. */
export function inCode(ask: Ask): string {
  const all = toLink(ask)
  if (all.length <= READS || !ask.note) return all
  const signs = [...ask.note]
  while (signs.length) {
    signs.pop()
    const less = toLink({ ...ask, note: `${signs.join('').trimEnd()}…` })
    if (less.length <= READS) return less
  }
  const { note: _, ...rest } = ask
  return toLink(rest)
}

/** Every payment since the link was made, however many there were. */
export function useCameSince(at: number, enough: boolean): Row[] {
  const { owner, network, guard } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { rows = [], more } = home?.history ?? {}
  const last = rows.at(-1)
  const { data: older = [] } = useQuery({
    queryKey: [network, owner, 'since', at],
    queryFn: ({ signal }) => shownSince(network, owner, at, signal),
    // Home's page of the history goes back far enough for nearly everyone.
    enabled: !enough && !!more && !!last && (last.landed ?? last.at) > at,
    ...{ staleTime: Number.POSITIVE_INFINITY, gcTime: 0, refetchInterval: false, meta: { passing: true } },
  })
  const has = new Set(rows.map((r) => r.hash))
  return cameSince([...rows, ...older.filter((r) => !has.has(r.hash))], at, ownOf(actions, guard))
}

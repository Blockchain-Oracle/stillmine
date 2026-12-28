/**
 * Which network an address is for. One like `0x…` can't say it: the same one works on all of them. Solana's are only
 * Solana's.
 */
import { t } from '@lingui/core/macro'
import { isSame } from '@stillmine/core/across/address'
import type { Who } from '@stillmine/core/across/who'
import { OTHERS, type OtherId } from '@stillmine/core/config'
import { PLACES } from '@stillmine/core/config/others'
import type { Row } from '@stillmine/core/read/rows'
import { useQueries } from '@tanstack/react-query'
import { ChevronRight } from '../../icons.tsx'
import { useSaved } from '../bindings.tsx'
import { PlaceMark } from './marks.tsx'
import { dollars, feeQuery } from './says.ts'

const MOST = 3
export interface Paid {
  to: string
  there: OtherId
  at: number
}
/** Whom they paid on other networks, the last one first. */
export const paidThere = (rows: readonly Row[]): Paid[] => {
  const all: Paid[] = []
  for (const r of rows) {
    const { id, who } = r.across ?? {}
    if (r.kind !== 'sent' || !id || !who || all.some((p) => p.there === id && isSame(p.to, who))) continue
    all.push({ to: who, there: id, at: r.at })
  }
  return all
}
export const someOf = (all: readonly Paid[]) => all.slice(0, MOST)

export function Places({
  to,
  paid,
  now,
  only,
  who,
  onPick,
}: {
  to: string
  paid: readonly Paid[]
  now?: OtherId
  /** The one that their code names, or the only one it can be for. */
  only?: OtherId
  /** What Solana says about it. */
  who?: Who
  onPick: (there: OtherId) => void
}) {
  const { network } = useSaved()
  const all = only ? [only] : PLACES[network].map((p) => p.id)
  const fees = useQueries({ queries: all.map((id) => feeQuery(network, id, who)) })
  const before = paid.filter((p) => isSame(p.to, to)).map((p) => p.there)
  const list = only ? all : [...before, ...all.filter((id) => !before.includes(id))]
  const name = only && OTHERS[only].name
  const title = name ? t`It’s for ${name}` : t`Which network is it for?`
  return (
    <section aria-label={title}>
      <h2 className="sc-head">{title}</h2>
      <p className="sc-say">
        {only === 'solana'
          ? who?.is === 'new'
            ? t`Nobody has used this address yet, so check it’s right.`
            : t`This isn’t a Stellar address. Ones like it are only on Solana.`
          : name
            ? t`This isn’t a Stellar address. Their code says which network they want it on.`
            : t`This isn’t a Stellar address. Ask them if you aren’t sure: sent on the wrong one, it can be lost.`}
      </p>
      <ul className="sc-list">
        {list.map((id) => {
          const fee = fees[all.indexOf(id)]
          return (
            <li key={id}>
              <button
                type="button"
                className="sc-row"
                aria-current={id === now || undefined}
                onClick={() => onPick(id)}
              >
                <PlaceMark id={id} />
                <span className="sc-what">
                  <b>{OTHERS[id].name}</b>
                  <small>
                    {before.includes(id)
                      ? t`You paid them here before`
                      : fee?.data !== undefined
                        ? t`Costs ${dollars(fee.data)}`
                        : fee?.isError
                          ? t`Couldn’t read what it costs`
                          : '\u00a0'}
                  </small>
                </span>
                <ChevronRight size={22} />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

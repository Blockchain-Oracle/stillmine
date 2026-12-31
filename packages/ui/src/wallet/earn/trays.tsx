/** What every tray of Earn has: which side of it they're on, and the wait while a coin gets its place. */
import { t } from '@lingui/core/macro'
import type { WayId } from '@stillmine/core/earn/ways'
import type { Earn } from '@stillmine/core/flow'
import { ltr, percent } from '@stillmine/core/say'
import { ON_ITS_WAY } from '@stillmine/core/words'
import type { RefObject } from 'react'
import { useOnline } from '../../data.tsx'
import { Forth } from '../../icons/bold-more.tsx'
import { useMoney } from '../bindings.tsx'
import { End, useFirst } from '../market/after.tsx'
import { codeOf, Logo } from '../pieces.tsx'

/** What was slid for, for the words that come after it. In dollars. */
export interface Said {
  usd?: number
  /** What it brings or costs in a year, and where the loan ends then. */
  year?: number
  ends?: string | undefined
  all?: boolean
  way?: WayId
  /** Lumens that moved. */
  xlm?: bigint
  /** Some lay behind the loan already. */
  more?: boolean
}
/** Where a loan ends. Testnet's pool keeps a price of its own, so there it's a fall: the graph beside it shows the real price. */
export function useEnds({ same, price: now }: { same: boolean; price: number | undefined }) {
  const { price } = useMoney()
  return (at: number | undefined) => {
    if (at === undefined) return '—'
    return same || !now ? price(at) : t`${ltr(percent(Math.max(0, 1 - at / now), 0))} lower`
  }
}
export type Task = 'in' | 'out' | 'borrow' | 'back' | 'more' | 'less'
export interface TrayOf {
  onMade: (id: string, said: Said) => void
  onClose: (() => void) | undefined
  /** They changed something in it. Until then the page beside it doesn't follow. */
  onUse: () => void
  /** Nothing may be closed while their passkey is asking. */
  holds: RefObject<boolean>
}
/** One dollar, in the smallest units of one. */
export const DOLLAR = 10_000_000n

/** Two sides of one thing: putting in and taking out, paying back and borrowing more. */
export function Two<K extends string>({
  now,
  of,
  off,
  onPick,
}: {
  now: K
  of: readonly (readonly [K, string])[]
  off: boolean
  onPick: (to: K) => void
}) {
  return (
    <div className="or-sides ea-two" data-way={of[1]?.[0] === now ? 'second' : 'first'}>
      <i />
      {of.map(([is, name]) => (
        <button
          key={is}
          type="button"
          aria-pressed={is === now}
          disabled={off}
          onClick={() => is !== now && onPick(is)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

/** The first of a coin needs a place in their wallet. That's a change to the address, and it takes a while. */
export function Adding({ coin, title }: { coin: string; title: string }) {
  const online = useOnline()
  useFirst()
  const code = codeOf(coin)
  return (
    <End
      logo={<Logo id={coin} code={code} />}
      done={0.03}
      title={title}
      says={t`Making a place for ${code} in your wallet. About 30 seconds, so keep this page open.`}
    >
      {!online && <p className="or-step">{ON_ITS_WAY.offline.title}</p>}
    </End>
  )
}

/** How something is now, and how it is then. */
export function Then({ name, is, then, bad }: { name: string; is: string; then: string; bad?: boolean }) {
  return (
    <div className="ea-then">
      <dt>{name}</dt>
      <dd {...(bad && { 'data-bad': '' })}>
        <s>{is}</s>
        <Forth size={13} />
        {then}
      </dd>
    </div>
  )
}

/** The part of an action that says another coin pays for it. */
export const paidWith = (
  p: { id: string; code: string; units: bigint; own: boolean },
  moves: number,
): Pick<Earn, 'pays'> =>
  p.own
    ? {}
    : { pays: { coin: { id: p.id, code: p.code }, amount: `${p.units}`, route: '', costs: '0', moves } }

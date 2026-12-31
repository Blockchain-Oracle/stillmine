/** What they have, and how the wallet stands. */

import { plural, t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { Arrival } from '@stillmine/core/read/arrivals'
import { holdings, pooled, unpriced } from '@stillmine/core/read/holdings'
import type { Home } from '@stillmine/core/read/home'
import { isBetween, mineOf } from '@stillmine/core/read/mine'
import { ltr } from '@stillmine/core/say'
import { useRef } from 'react'
import { useOnline } from '../data.tsx'
import { Seal } from '../icons/bold.tsx'
import { ArrowDown, type Icon, Key } from '../icons.tsx'
import { useCalled, useHide, useHome, useMoney, usePool, useWaited, useWallet } from './bindings.tsx'
import { Coins, Cross } from './drawn.tsx'
import { useUnsure } from './need.tsx'
import { brief, fromWhom } from './pieces.tsx'
import { useRides } from './rides.ts'
import { Money } from './scene.tsx'

/** Milliseconds that a number from before may stand. Longer than any of the lists takes to be read again. */
const STANDS = 10_000

/**
 * Lending, betting and trading only move money from one list to another, and the lists are read one after the other.
 * Until both know of it, the number from before stands. Without this it dips by that money for a moment.
 */
function useSteady(total: number | undefined, between: boolean): number | undefined {
  const tooLong = useWaited(STANDS, between)
  const before = useRef(total)
  const stands = between && !tooLong && before.current !== undefined
  if (!stands) before.current = total
  return stands ? before.current : total
}

/** `failed`: nothing is known, and nothing answers. */
export function useBalance(home: Home | undefined, failed: boolean) {
  const { actions, prefs, network } = useWallet()
  const { money } = useMoney()
  const hide = useHide()
  const pool = usePool()
  const every = home && holdings(home, actions)
  const there = home ? pooled(pool.data, home.prices) : []
  const rides = useRides()
  // Whoever never lent anything isn't told about a pool. With older pages still to come, nobody knows.
  const { history } = home ?? {}
  const noPool =
    !!home?.opened &&
    !pool.data &&
    (!history || !!history.more || history.rows.some((r) => r.kind === 'earn'))
  const missing = noPool || rides.missing
  /** Everything of theirs, less what they owe. Until all of it was asked for there's no number, or it would jump. */
  const waits = (noPool && pool.isLoading) || rides.waits
  const mine = every && !waits ? mineOf(every, there, rides.usd) : undefined
  const theirs = actions.filter((a) => a.owner === home?.address && a.network === network)
  const total = useSteady(
    mine?.total,
    isBetween(theirs, { home: home?.block, earn: pool.data?.block, ...rides.read }),
  )
  const none = every ? unpriced(every) : 0
  return {
    ...{ every, mine, total, waits, rides },
    there,
    /** Nothing is missing from it, so its past can be worked out. */
    whole: !missing,
    // Until it has all been read there's nothing to say about it.
    above:
      !home?.opened || !every
        ? ''
        : waits
          ? ''
          : missing
            ? t`Some of it couldn’t be read`
            : total === undefined
              ? t`No price right now`
              : none
                ? plural(none, { one: '# coin has no price', other: '# coins have no price' })
                : '',
    held:
      every && !waits ? (
        <Cross of={hide(total === undefined ? 'coins' : money(total))}>
          {total === undefined ? (
            <Coins amount={hide(brief(every.find((h) => h.id === 'native')?.amount ?? '0'))} code="XLM" />
          ) : (
            <Money usd={prefs.hidden ? undefined : total} says={t`Hidden`} />
          )}
        </Cross>
      ) : failed ? (
        <p className="sc-money">—</p>
      ) : (
        <span className="ghost sc-waits" role="status" aria-label={t`Loading your balance`} />
      ),
  }
}

/** How the wallet stands: a mark, and the words for it. No words until Stellar has been read. */
export function useStanding(isNew: boolean): [mark: Icon | undefined, words: string] {
  const { data: home, isError } = useHome()
  const online = useOnline()
  // A fresh answer usually takes less than this. Said any sooner, the line would only flicker.
  const slow = useWaited(TIME.slow)
  const unsure = useUnsure(home)
  if (!home)
    return isNew
      ? [Seal, t`Quantum-safe`]
      : [undefined, slow && online && !isError ? t`Still trying to reach Stellar` : '']
  if (!home.opened) return [undefined, '']
  if (home.oldKey) return [Key, t`Not quantum-safe yet`]
  return unsure ? [undefined, unsure] : [Seal, t`Quantum-safe`]
}

/** Money that landed while they were looking. Read out at once. */
export function Came({ of: a }: { of: Pick<Arrival, 'amount' | 'code' | 'hashes' | 'from' | 'across'> }) {
  const called = useCalled()
  return (
    <span className="sc-chip sc-comes" role="alert">
      <ArrowDown size={18} />
      <span>{t`${ltr(`+${brief(a.amount)} ${a.code}`)} from ${fromWhom(a, called)}`}</span>
    </span>
  )
}

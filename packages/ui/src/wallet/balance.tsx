/** What they have and how the wallet stands. The same on Home and on Activity, so nothing moves from one to the other. */

import { plural, t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { Arrival } from '@stillmine/core/read/arrivals'
import { holdings, pooled, unpriced, worth } from '@stillmine/core/read/holdings'
import type { Home } from '@stillmine/core/read/home'
import { ltr } from '@stillmine/core/say'
import { ArrowDown, type Icon, Key, ShieldTick } from '../icons.tsx'
import { useCalled, useMoney, usePool, useWaited, useWallet } from './bindings.tsx'
import { Coins, Cross } from './drawn.tsx'
import { useOpen } from './frame.tsx'
import { brief, fromWhom } from './pieces.tsx'
import { Money } from './scene.tsx'

/** `failed`: nothing is known, and nothing answers. */
export function useBalance(home: Home | undefined, failed: boolean) {
  const { actions } = useWallet()
  const { money } = useMoney()
  const pool = usePool()
  /** What's lent is part of what they have. It's asked for at the same time, so the number is right the first time. */
  const asked = !pool.data && pool.isFetching && !pool.failureCount
  const every = home && !asked ? holdings(home, actions) : undefined
  const there = home ? pooled(pool.data?.mine, home.prices) : []
  const total = every && worth([...every, ...there])
  const none = every ? unpriced([...every, ...there]) : 0
  // Whoever never lent anything isn't told about a pool. With older pages still to come, nobody knows.
  const { history } = home ?? {}
  const missing = !pool.data && (!history || !!history.more || history.rows.some((r) => r.kind === 'earn'))
  return {
    ...{ every, there },
    // Until it has all been read there's nothing to say about it.
    above:
      !home?.opened || !every
        ? ''
        : missing
          ? t`Without what’s in the pool`
          : total === undefined
            ? t`No price right now`
            : none
              ? plural(none, { one: '# coin has no price', other: '# coins have no price' })
              : '',
    held: every ? (
      <Cross of={total === undefined ? 'coins' : money(total)}>
        {total === undefined ? (
          <Coins amount={brief(every.find((h) => h.id === 'native')?.amount ?? '0')} code="XLM" />
        ) : (
          <Money usd={total} />
        )}
      </Cross>
    ) : failed ? (
      <p className="sc-money">—</p>
    ) : (
      <span className="ghost sc-waits" role="status" aria-label={t`Loading your balance`} />
    ),
  }
}

/** One line under the number: money that just came, or how the wallet stands. Its room is there before its words are. */
export function State({
  news,
  home,
  unsure,
  loading,
}: {
  news?: Arrival
  home?: Home
  unsure?: string
  loading: boolean
}) {
  const called = useCalled()
  // A fresh answer usually takes less than this. Said any sooner, the line would only flicker.
  const slow = useWaited(TIME.slow) && loading
  const open = useOpen()
  const [Mark, words]: [Icon | undefined, string] = news
    ? [ArrowDown, t`${ltr(`+${brief(news.amount)} ${news.code}`)} from ${fromWhom(news, called)}`]
    : slow
      ? [undefined, t`Still trying to reach Stellar`]
      : !home?.opened
        ? [undefined, '']
        : home.oldKey
          ? [Key, t`Not quantum-safe yet`]
          : unsure
            ? [undefined, unsure]
            : [ShieldTick, t`Quantum-safe`]
  const inside = (
    <>
      {Mark && <Mark size={18} />}
      {words && <span>{words}</span>}
    </>
  )
  return (
    <div role="status">
      <Cross of={words}>
        {home?.opened && !news ? (
          <button type="button" className="sc-chip" onClick={() => open('/protection')}>
            {inside}
          </button>
        ) : (
          <span className="sc-chip">{inside}</span>
        )}
      </Cross>
    </div>
  )
}

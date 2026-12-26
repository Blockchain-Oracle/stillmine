/** How much of one coin, for which other. What they give is on the field, as when they pay. What they get is below it. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import { findCoins } from '@stillmine/core/read/assets'
import { ltr, percent } from '@stillmine/core/say'
import { FIX, sendProblem, WHY } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { SwitchVertical } from '../../icons/more.tsx'
import { AlertCircle } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, usePaused, useSaved } from '../bindings.tsx'
import { Coins } from '../drawn.tsx'
import { useAlsoLent } from '../earn/loan.ts'
import { Title, useOpen } from '../frame.tsx'
import { From, WhichCoin } from '../pay/from.tsx'
import { Keys, TypedCoins, useAmount, useKeys } from '../pay/typed.tsx'
import { brief, codeOf, Waiting } from '../pieces.tsx'
import { Own, useStands } from '../protection/own.tsx'
import { Scene } from '../scene.tsx'
import { WhichInto } from './coins.tsx'
import { pick, useSwap, writeSwap } from './draft.ts'
import { PriceChip } from './price.tsx'
import { trying, useLost, useRoute } from './says.ts'

/** Our own keys only where the tabs under them leave the room. */
const ROOM = 796
/** One of a coin, to say what it costs before anything is typed. */
const ONE = 10_000_000n

export function SwapPage({ top }: { top: ReactNode }) {
  const { wallet } = useAroundWallet()
  const { id, network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const [, go] = useLocation()
  const open = useOpen()
  const state = useStands()
  const keys = useKeys(ROOM)
  const { draft, home, spendable, give, giveId, into, units, problem, what, of } = useSwap()
  const lent = useAlsoLent(give?.id)
  const typed = useAmount(draft.amount, (amount) => writeSwap(id, { amount }))
  const [choosing, setChoosing] = useState<'give' | 'into'>()
  const code = codeOf(giveId)

  const asked = usePaused(units || ONE, 300)
  const q = useRoute(giveId, into.id, asked)
  const price = q.data ?? undefined
  /** The answer for the very amount on screen. */
  const sure = !!price && price.gives === units
  const gets = price && units ? (units * price.gets) / price.gives : undefined
  const none = q.data === null && asked === units
  const { lost, tells } = useLost(giveId, into.id, sure ? price : undefined)

  // Tried out while they're still looking at the number, so the next page opens ready.
  const ready = sure && online && what && [what.coin.id, what.into.id, what.amount, what.moves].join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ready` says everything about `what`
  useEffect(() => {
    if (!ready || !what) return
    const soon = setTimeout(() => void cache.prefetchQuery(trying(wallet, { network, owner }, what, of)), 400)
    return () => clearTimeout(soon)
  }, [ready])

  /** Its maker decides who may have it and take it back, so that's read before they add it. */
  useQuery({
    queryKey: ['coins', network, into.id],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], into.id, signal),
    enabled: !!home && !into.held,
    ...{ staleTime: 5 * 60_000, meta: { passing: true } },
  })
  const add = () => {
    writeSwap(id, { into: into.id })
    open('/protection/coin', { typed: into.id, meant: into.id })
  }

  if (home && !spendable.length && !home.coins.some((c) => Number(c.amount) > 0 && c.id !== 'native'))
    return (
      <Own step="nothing" top={top}>
        <Title className="sc-title">{t`Nothing to swap yet`}</Title>
        <p className="sc-say">
          <Trans>Once there’s money here, you can turn one coin into another.</Trans>
        </p>
        <div className="sc-foot">
          <Button onClick={() => go('/add')}>{t`Add money`}</Button>
        </div>
      </Own>
    )

  if (choosing)
    return (
      <Scene
        {...{ state, step: choosing }}
        above={t`You give`}
        held={<Coins amount={typed.shown || '0'} code={code} />}
        says=""
        onBack={() => setChoosing(undefined)}
      >
        {choosing === 'give' ? (
          <WhichCoin
            of={spendable}
            now={giveId}
            onPick={(coin) => {
              pick(id, 'give', coin, { give: giveId, into })
              setChoosing(undefined)
            }}
          />
        ) : (
          <WhichInto
            now={into.id}
            onPick={(coin) => {
              pick(id, 'into', coin, { give: giveId, into })
              setChoosing(undefined)
            }}
          />
        )}
      </Scene>
    )

  const says = problem && give ? sendProblem(problem, give.code) : undefined
  const failed = q.isError && online
  const wrong =
    ((problem === 'too-much' && lent) || says?.text) ??
    (none
      ? `${WHY['no-route']}. ${FIX['no-route']}`
      : failed && !price
        ? t`Couldn’t get a price.`
        : tells && t`You’d lose about ${percent(lost, 0)} on this swap.`)
  const next = (e: FormEvent) => {
    e.preventDefault()
    if (what && online && !none) go('/swap/check')
  }
  return (
    <Scene
      {...{ state, top }}
      step="amount"
      above={t`You give`}
      held={<TypedCoins of={typed} keys={keys} code={code} wrong={says?.field === 'amount'} waits={!keys} />}
      chip={
        wrong ? (
          <span className="sc-chip sc-wrong" role="alert">
            <AlertCircle size={18} />
            <span>{wrong}</span>
          </span>
        ) : (
          <PriceChip
            of={price && { give: code, get: into.code, ...price }}
            at={q.dataUpdatedAt}
            asks={q.isFetching}
          />
        )
      }
    >
      <form onSubmit={next} className="contents">
        <Title className="sr-only">{t`Swap`}</Title>
        {give ? (
          <div className="sc-swaps">
            <From
              coin={give}
              says={t`${ltr(`${brief(fromUnits(give.free))} ${give.code}`)} to spend`}
              onPick={spendable.length > 1 ? () => setChoosing('give') : undefined}
            >
              <button
                type="button"
                className="wl-pill"
                disabled={give.free === 0n}
                onClick={() => {
                  const all = fromUnits(give.free)
                  typed.take({ value: all, at: all.length })
                }}
              >
                <Trans>Max</Trans>
              </button>
            </From>
            <div className="sc-turn">
              <button
                type="button"
                aria-label={t`Turn them around`}
                disabled={!into.held?.free}
                onClick={() => pick(id, 'give', into.id, { give: giveId, into })}
              >
                <SwitchVertical size={20} />
              </button>
            </div>
            <From coin={into} says={t`You get`} onPick={() => setChoosing('into')}>
              {gets !== undefined && !none ? (
                <b className="sc-gets" data-about={!sure || undefined}>
                  {ltr(`${brief(fromUnits(gets))}\u00a0${into.code}`)}
                </b>
              ) : (
                units &&
                q.isFetching && (
                  <span
                    className="ghost"
                    role="status"
                    aria-label={t`Getting the price`}
                    style={{ width: 96, height: 20 }}
                  />
                )
              )}
            </From>
          </div>
        ) : (
          <Waiting label={t`Loading your coins`} of={[124, 56]} />
        )}
        <div className="sc-foot">
          {keys && <Keys of={typed} />}
          {!online ? (
            <Button disabled>{t`You’re offline`}</Button>
          ) : give && !into.held ? (
            <Button onClick={add}>{t`Add ${into.code} first`}</Button>
          ) : says ? (
            <Button disabled>{says.button}</Button>
          ) : none ? (
            <Button onClick={() => setChoosing('into')}>{t`Choose another coin`}</Button>
          ) : failed && !sure ? (
            <Button busy={q.isFetching} onClick={() => void q.refetch()}>{t`Try again`}</Button>
          ) : (
            <Button type="submit" disabled={!what}>{t`Continue`}</Button>
          )}
        </div>
      </form>
    </Scene>
  )
}

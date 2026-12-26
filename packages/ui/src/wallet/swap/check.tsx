/**
 * The swap, read once more before the passkey. The price is asked again while they read, and what stands here when they
 * press is exactly what's signed.
 */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { SWAP } from '@stillmine/core/config'
import type { Swap } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { ltr, percent } from '@stillmine/core/say'
import { atLeast } from '@stillmine/core/swap/check'
import { Happened, type Prepared, WouldFail } from '@stillmine/core/wallet'
import { ON_ITS_WAY } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Check, FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow, useSaved } from '../bindings.tsx'
import { Coins } from '../drawn.tsx'
import { Title, useWhileHere } from '../frame.tsx'
import { approving, unreached } from '../pay/explain.ts'
import { brief, exact, Fact, Facts, Soon, TextButton, Wrong } from '../pieces.tsx'
import { Own, useStands } from '../protection/own.tsx'
import { Scene } from '../scene.tsx'
import { useSwap, writeSwap } from './draft.ts'
import { PriceChip } from './price.tsx'
import { fixSwap, trying, useLost, whySwap } from './says.ts'

export function SwapCheckPage() {
  const { id } = useSaved()
  const [, go] = useLocation()
  const { draft, home, what: now, of } = useSwap()
  // What they chose on the page before. Money that comes or goes while they read doesn't change it.
  const [chosen, choose] = useState(now)
  if (!chosen && now) choose(now)
  const lost = !chosen && home ? '/swap' : undefined
  useEffect(() => {
    if (lost) go(lost, { replace: true })
  }, [lost, go])
  if (!chosen)
    return (
      <Own step="opening" onBack={() => go('/swap')}>
        {null}
      </Own>
    )
  return (
    <Checked
      {...{ of }}
      what={{ ...chosen, moves: draft.moves }}
      onMoves={(moves) => writeSwap(id, { moves })}
    />
  )
}

function Checked({ what, of, onMoves }: { what: Swap; of?: string; onMoves: (moves: number) => void }) {
  const { wallet } = useAroundWallet()
  const { id, network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const [, go] = useLocation()
  const state = useStands()
  const here = useWhileHere()
  const now = useNow()
  const [moving, setMoving] = useState(false)
  const [problem, setProblem] = useState<string>()
  /** From the press on, it stays as they read it. */
  const [pressed, setPressed] = useState<Prepared>()
  const busy = !!pressed
  const q = useQuery({
    ...trying(wallet, { network, owner }, what, of),
    // How far it may move doesn't change the price, so the page stays as it is while that's worked out.
    placeholderData: (last) => last,
    ...(busy && { refetchInterval: false, refetchOnWindowFocus: false, refetchOnReconnect: false }),
  })
  const ready = pressed ?? q.data
  const is = ready?.what.kind === 'swap' ? ready.what : undefined
  const price = is && { gives: BigInt(is.amount), gets: BigInt(is.gets) }
  const least = is && (is.moves === what.moves ? BigInt(is.least) : atLeast(BigInt(is.gets), what.moves))
  const { lost, tells, big, waits, alone, unheard } = useLost(what.coin.id, what.into.id, price)
  const no = !busy && q.error instanceof WouldFail ? q.error.reason : undefined
  const away = !busy && q.isError && !no && !(q.error instanceof Happened)
  /** They were in another tab. The new price comes first. */
  const old = now - q.dataUpdatedAt > 2 * SWAP.fresh
  const mayPress = !!ready && !q.isPlaceholderData && !old && !waits && online && !away
  const back = () => go('/swap')
  /** An earlier try went through after all. That one is what they should see, not another swap. */
  const over = q.error instanceof Happened ? q.error.id : undefined
  const see = (one: string) => {
    go(`/payment/${one}`, { replace: true })
    writeSwap(id, { amount: '', of: undefined })
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as soon as it's known
  useEffect(() => {
    if (over) see(over)
  }, [over])

  const swap = async () => {
    const p = q.data
    if (!p) return
    const page = here()
    setPressed(p)
    setProblem(undefined)
    try {
      const made = await wallet.pay(p, page)
      // Its number is used now. Kept, the next swap like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'swap'] })
      if (page.aborted) return
      see(made)
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return see(e.id)
      setProblem(approving(e))
      setPressed(undefined)
      void q.refetch()
    }
  }

  const many = (units: bigint) => ltr(`${exact(units)}\u00a0${what.into.code}`)
  const field = {
    ...{ state, above: t`You give` },
    held: <Coins amount={exact(what.amount)} code={what.coin.code} />,
    chip: (
      <PriceChip
        of={price && { give: what.coin.code, get: what.into.code, ...price }}
        at={q.dataUpdatedAt}
        asks={q.isFetching}
        still={busy || !!no || away}
      />
    ),
  }
  if (moving)
    return (
      <Scene {...field} step="moves" onBack={() => setMoving(false)}>
        <HowFar
          now={what.moves}
          least={price && ((moves) => many(atLeast(price.gets, moves)))}
          onPick={(moves) => {
            onMoves(moves)
            setMoving(false)
          }}
        />
      </Scene>
    )
  /** What they should know first is the page's own heading. */
  const [title, say] = no
    ? [whySwap(no), [t`Nothing was sent.`, fixSwap(no)].filter(Boolean).join(' ')]
    : !price
      ? [!online ? ON_ITS_WAY.offline.title : away ? t`No price right now` : t`Getting the price`, undefined]
      : tells
        ? [
            t`You lose about ${percent(lost, 0)} on this swap`,
            big
              ? t`This much at once moves the price. A smaller amount loses less.`
              : t`Few people trade these two, so the price is poor.`,
          ]
        : [
            t`You get ${ltr(`${brief(fromUnits(price.gets))}\u00a0${what.into.code}`)}`,
            alone
              ? t`Nobody else has a price for these two, so we can’t say if it’s a good one.`
              : unheard
                ? t`We couldn’t compare this price with another one.`
                : t`The price renews every ${SWAP.fresh / 1_000} seconds.`,
          ]
  const press = (
    <>
      {busy ? t`Waiting` : tells === 'asks' ? t`Swap anyway` : t`Swap`}
      {busy ? (
        <span className="sr-only">
          <Trans>for your passkey</Trans>
        </span>
      ) : (
        <FaceId size={20} />
      )}
    </>
  )
  return (
    <Scene
      {...field}
      step={no ? 'no' : 'check'}
      // While their passkey is asking, there's one thing to answer.
      onBack={() => !busy && back()}
    >
      <Title className="sc-title">{title}</Title>
      {say && (
        <p className="sc-say" role={no ? 'alert' : undefined}>
          {say}
        </p>
      )}
      {!no && (
        <Facts>
          {tells && price && <Fact name={t`You get`}>{many(price.gets)}</Fact>}
          <Fact name={t`At least`}>
            {least !== undefined ? (
              many(least)
            ) : away || !online ? (
              '—'
            ) : (
              <Soon label={t`Getting the price`} />
            )}
            <small>
              <span className="inline-block">{t`Or nothing happens`}</span>
              {!busy && (
                <button type="button" className="wl-change" onClick={() => setMoving(true)}>
                  <Trans>Change</Trans>
                </button>
              )}
            </small>
          </Fact>
          <Fact name={t`Fee`}>{t`None. We pay it.`}</Fact>
          <Fact name={t`Arrives`}>{t`In under 10 seconds`}</Fact>
        </Facts>
      )}
      <div className="sc-foot">
        <Wrong>{away && online ? unreached() : problem}</Wrong>
        {no ? (
          no.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : (
            <Button onClick={back}>{t`Go back`}</Button>
          )
        ) : !online ? (
          <Button disabled>{t`You’re offline`}</Button>
        ) : away ? (
          <Button busy={q.isFetching} onClick={() => void q.refetch()}>{t`Try again`}</Button>
        ) : tells === 'asks' ? (
          <>
            <Button disabled={busy} onClick={back}>{t`Change the amount`}</Button>
            <TextButton busy={busy} disabled={!busy && !mayPress} onClick={() => void swap()}>
              {press}
            </TextButton>
          </>
        ) : (
          <Button busy={busy || (!!ready && !mayPress)} disabled={!ready} onClick={() => void swap()}>
            {press}
          </Button>
        )}
      </div>
    </Scene>
  )
}

/** How much less than what stands on the page they'd still take. */
const HowFar = ({
  now,
  least,
  onPick,
}: {
  now: number
  least?: (moves: number) => string
  onPick: (moves: number) => void
}) => (
  <>
    <Title className="sc-title">{t`How far may the price move?`}</Title>
    <p className="sc-say">
      <Trans>
        It can change in the seconds before Stellar confirms. If it moves further, nothing happens.
      </Trans>
    </p>
    <ul className="sc-list">
      {SWAP.moves.map((moves) => (
        <li key={moves}>
          <button
            type="button"
            className="sc-row"
            aria-current={moves === now || undefined}
            onClick={() => onPick(moves)}
          >
            <span className="sc-what">
              <b>{percent(moves / 10_000, moves % 100 ? 1 : 0)}</b>
              <small>{least ? t`At least ${least(moves)}` : '\u00a0'}</small>
            </span>
            {moves === now && <Check size={20} className="flex-none" />}
          </button>
        </li>
      ))}
    </ul>
  </>
)

/** How much, for everything they can do with the pool. The number is on the field, as when they pay. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { EARN, NETWORKS } from '@stillmine/core/config'
import { loanAfter, soldAt } from '@stillmine/core/earn/check'
import { fromUnits } from '@stillmine/core/money'
import { findCoins } from '@stillmine/core/read/assets'
import { locale, ltr, percent } from '@stillmine/core/say'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { AlertCircle, Check } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { useAroundWallet, useListed, useMoney, useSaved } from '../../bindings.tsx'
import { Coins } from '../../drawn.tsx'
import { Title, useBack, useOpen } from '../../frame.tsx'
import { From } from '../../pay/from.tsx'
import { Keys, TypedCoins, useAmount, useKeys } from '../../pay/typed.tsx'
import { brief, codeOf, Logo, Waiting } from '../../pieces.tsx'
import { Own, useStands } from '../../protection/own.tsx'
import { Scene } from '../../scene.tsx'
import { writeSwap } from '../../swap/draft.ts'
import { useEarn, writeEarn } from '../draft.ts'
import { trying, useYearly } from '../says.ts'
import { DO, type Does, YOU } from '../words.ts'

const XLM = 'native'
/** Our own keys only where a second row under the number leaves the room. */
const ROOM = 720
const times = (n: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(n)

export function EarnAmountPage({ does }: { does: Does }) {
  const { wallet } = useAroundWallet()
  const { id, network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const { price } = useMoney()
  const listed = useListed(network === 'mainnet')
  const [, go] = useLocation()
  const open = useOpen()
  const back = useBack('/earn')
  const state = useStands()
  const keys = useKeys(does === 'borrow' ? ROOM : undefined)
  const e = useEarn(does)
  const {
    coin,
    pool,
    there,
    units,
    what,
    wrong,
    shut,
    loan,
    sides,
    most,
    free,
    lent,
    more,
    covers,
    held,
    of,
  } = e
  const typed = useAmount(e.draft.amount, (amount) => writeEarn(id, { does, amount, all: undefined }))
  const [choosing, setChoosing] = useState<'coin' | 'covers'>()
  const yearly = useYearly()

  // Tried out while they're still looking at the number, so the next page opens ready.
  const ready = online && what && JSON.stringify(what)
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ready` says everything about `what`
  useEffect(() => {
    if (!ready || !what) return
    const soon = setTimeout(() => void cache.prefetchQuery(trying(wallet, { network, owner }, what, of)), 400)
    return () => clearTimeout(soon)
  }, [ready])

  /** What they borrow has to be able to arrive, and its maker decides who may have it. */
  const adds = does === 'borrow' && !!e.home && !held
  useQuery({
    queryKey: ['coins', network, coin.id],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], coin.id, signal),
    enabled: adds,
    ...{ staleTime: 5 * 60_000, meta: { passing: true } },
  })
  const add = () => {
    writeEarn(id, { does, coin: coin.id })
    open('/protection/coin', { typed: coin.id, meant: coin.id })
  }

  const about = (n: bigint, of = coin.id) => ltr(`${brief(fromUnits(n))}\u00a0${codeOf(of)}`)
  const name = (one: string) => (one === XLM ? 'Stellar Lumens' : (listed.get(one)?.name ?? codeOf(one)))
  const known = !!pool && !!e.home

  // Nothing here to do it with, so the page says what would help.
  const nothing =
    !known || typed.value
      ? undefined
      : does === 'lend' && !free
        ? ('lend' as const)
        : (does === 'take-out' && !lent) ||
            (does === 'pay-back' && !loan.owed) ||
            (does === 'take-back' && !loan.down)
          ? ('gone' as const)
          : does === 'pay-back' && !free
            ? ('short' as const)
            : undefined
  if (nothing)
    return (
      <Own step="nothing" onBack={back}>
        <Title className="sc-title">
          {nothing === 'gone'
            ? does === 'pay-back'
              ? t`You owe nothing`
              : t`Nothing to take out`
            : t`You have no ${coin.code} here`}
        </Title>
        {nothing !== 'gone' && (
          <p className="sc-say">
            {nothing === 'short'
              ? t`You owe ${about(loan.owed)}. Swap for some, or get paid in it.`
              : t`Swap for some, or get paid in it. Then you can lend it.`}
          </p>
        )}
        <div className="sc-foot">
          {nothing === 'gone' ? (
            <Button onClick={back}>{t`Go back`}</Button>
          ) : (
            <Button
              onClick={() => {
                writeSwap(id, { give: XLM, into: coin.id, amount: '' })
                open('/swap')
              }}
            >{t`Swap for ${coin.code}`}</Button>
          )}
        </div>
      </Own>
    )

  if (choosing)
    return (
      <Scene
        {...{ state, step: choosing }}
        above={YOU[does]}
        held={<Coins amount={typed.shown || '0'} code={coin.code} />}
        says=""
        onBack={() => setChoosing(undefined)}
      >
        {choosing === 'covers' ? (
          <HowMuch
            now={covers}
            of={EARN.more.map((n) => {
              const put = e.needs(units ?? 0n, n)
              const at =
                put !== undefined &&
                sides &&
                soldAt({ down: loan.down + put, owed: loan.owed + (units ?? 0n) }, sides)
              return {
                n,
                put: put === undefined ? '—' : about(put, XLM),
                at: at ? t`Sold if XLM falls to ${price(at)}` : '\u00a0',
                lacks: put !== undefined && put > e.xlm,
              }
            })}
            onPick={(n) => {
              writeEarn(id, { does, covers: n })
              setChoosing(undefined)
            }}
          />
        ) : (
          <>
            <Title className="sc-title">{t`Which coin?`}</Title>
            <ul className="sc-list">
              {e.from.map((one) => {
                const its = pool?.coins.find((c) => c.id === one)
                return (
                  <li key={one}>
                    <button
                      type="button"
                      className="sc-row"
                      aria-current={one === coin.id || undefined}
                      onClick={() => {
                        if (one !== coin.id) writeEarn(id, { does, coin: one, amount: '', all: undefined })
                        setChoosing(undefined)
                      }}
                    >
                      <Logo id={one} code={codeOf(one)} />
                      <span className="sc-what">
                        <b>{name(one)}</b>
                        <small>{its && t`${percent(its.lends)} a year today`}</small>
                      </span>
                      {one === coin.id && <Check size={20} className="flex-none" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </Scene>
    )

  /** What it means for them, in the one line under the number. */
  const next = what && sides && soldAt(loanAfter(what, loan), sides)
  const line = !there
    ? ''
    : does === 'lend'
      ? units && !wrong
        ? t`About ${yearly(units, coin.id, there.lends)} a year, today`
        : t`${percent(there.lends)} a year today. It moves`
      : does === 'borrow'
        ? t`Costs ${percent(there.borrows)} a year today. It moves`
        : does === 'take-out'
          ? what && !e.all
            ? t`${about(lent - (units ?? 0n))} stays lent`
            : t`${percent(there.lends)} a year today`
          : next
            ? t`Sold if XLM falls to ${price(next)}`
            : ''
  const says =
    does === 'lend' || does === 'put-down'
      ? t`${about(free)} to spend`
      : does === 'take-out'
        ? t`${about(lent)} lent`
        : does === 'borrow'
          ? most === undefined
            ? undefined
            : t`Up to ${about(most)}`
          : does === 'pay-back'
            ? t`You owe ${about(loan.owed)}`
            : most === undefined
              ? undefined
              : most
                ? t`${about(most)} can come back`
                : t`${about(loan.down)} put down`
  const trouble = shut
    ? `${shut[0]}.${shut[1] ? ` ${shut[1]}` : ''}`
    : e.silent && online
      ? t`Couldn’t reach the pool.`
      : wrong?.text
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    if (what && online) go(`/earn/${does}/check`)
  }
  return (
    <Scene
      state={state}
      step="amount"
      above={YOU[does]}
      onBack={back}
      held={<TypedCoins of={typed} keys={keys} code={coin.code} wrong={!!wrong} />}
      chip={
        trouble ? (
          <span className="sc-chip sc-wrong" role="alert">
            <AlertCircle size={18} />
            <span>{trouble}</span>
          </span>
        ) : (
          <span className="sc-chip">{line && <span>{line}</span>}</span>
        )
      }
    >
      <form onSubmit={submit} className="contents">
        <Title className="sr-only">{DO[does]}</Title>
        {known ? (
          <div className={does === 'borrow' ? 'sc-swaps' : undefined}>
            <From
              coin={{ ...coin, name: held?.name ?? name(coin.id) }}
              says={says}
              onPick={e.from.length > 1 ? () => setChoosing('coin') : undefined}
            >
              <button
                type="button"
                className="wl-pill"
                disabled={!most}
                onClick={() => {
                  const value = fromUnits(most ?? 0n)
                  typed.take({ value, at: value.length })
                  writeEarn(id, { does, amount: value, all: true })
                }}
              >
                <Trans>Max</Trans>
              </button>
            </From>
            {does === 'borrow' && (
              <>
                <div className="sc-turn" />
                <From
                  coin={{ id: XLM, code: 'XLM', name: more ? about(more, XLM) : t`You put down` }}
                  says={
                    next
                      ? `${more ? `${t`You put down`}. ` : ''}${t`Sold if XLM falls to ${price(next)}`}`
                      : t`${times(covers)} times what you borrow`
                  }
                  label={t`How much do you put down?`}
                  onPick={() => setChoosing('covers')}
                />
              </>
            )}
          </div>
        ) : (
          !e.silent && <Waiting label={t`Reading the pool`} of={does === 'borrow' ? [124, 96] : [124]} />
        )}
        <div className="sc-foot">
          {keys && <Keys of={typed} />}
          {!online ? (
            <Button disabled>{t`You’re offline`}</Button>
          ) : e.silent ? (
            <Button busy={e.busy} onClick={e.again}>{t`Try again`}</Button>
          ) : adds ? (
            <Button onClick={add}>{t`Add ${coin.code} first`}</Button>
          ) : (
            <Button type="submit" disabled={!what}>
              {wrong?.button ?? t`Continue`}
            </Button>
          )}
        </div>
      </form>
    </Scene>
  )
}

/** How much XLM stands behind it. More of it, and the price may fall further before any is sold. */
const HowMuch = ({
  now,
  of,
  onPick,
}: {
  now: number
  of: { n: number; put: string; at: string; lacks: boolean }[]
  onPick: (n: number) => void
}) => (
  <>
    <Title className="sc-title">{t`How much do you put down?`}</Title>
    <p className="sc-say">
      <Trans>More XLM means its price can fall further before any of it is sold. It all stays yours.</Trans>
    </p>
    <ul className="sc-list">
      {of.map(({ n, put, at, lacks }) => (
        <li key={n}>
          <button
            type="button"
            className="sc-row"
            aria-current={n === now || undefined}
            disabled={lacks}
            onClick={() => onPick(n)}
          >
            <span className="sc-what">
              <b>{put}</b>
              <small>{lacks ? t`More than you have` : at}</small>
            </span>
            {n === now && <Check size={20} className="flex-none" />}
          </button>
        </li>
      ))}
    </ul>
  </>
)

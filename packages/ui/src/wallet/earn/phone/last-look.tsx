/** Lending, borrowing and the rest, read once more before the passkey: first what they should know, then the facts. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { EARN, LEND, NETWORKS, TIME } from '@stillmine/core/config'
import { type Loan, loanAfter, type PoolCoin, risks, type Sides, soldAt } from '@stillmine/core/earn/check'
import type { Earn, Reason } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { findCoins } from '@stillmine/core/read/assets'
import { ltr, percent } from '@stillmine/core/say'
import { Happened, type Prepared, WouldFail } from '@stillmine/core/wallet'
import { ON_ITS_WAY } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { FaceId } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { useAroundWallet, useHome, useMoney, useNow, usePool, useSaved } from '../../bindings.tsx'
import { Coins } from '../../drawn.tsx'
import { Title, useOpen, useWhileHere } from '../../frame.tsx'
import { approving, unreached } from '../../pay/explain.ts'
import { useWorth } from '../../pay/payee.ts'
import { brief, codeOf, exact, Fact, Facts, Soon, Wrong } from '../../pieces.tsx'
import { Own, useStands } from '../../protection/own.tsx'
import { Scene } from '../../scene.tsx'
import { useEarn, writeEarn } from '../draft.ts'
import { useRewards } from '../loan.ts'
import { fixEarn, trying, useToday, useYearly, whyEarn } from '../says.ts'
import { DO, type Does, YOU } from '../words.ts'

const XLM = 'native'
const many = (units: bigint | string, coin: string) => ltr(`${exact(units)}\u00a0${codeOf(coin)}`)
const about = (units: bigint, coin: string) => ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)

export function EarnCheckPage({ does }: { does: Does }) {
  const [, go] = useLocation()
  const { what: now, of, there, loan, sides, silent, known, noPrice, again } = useEarn(does)
  // What they chose on the page before. What it earns while they read doesn't change it.
  const [chosen, choose] = useState(now && there && { what: now, there })
  if (!chosen && now && there) choose({ what: now, there })
  const lost = !chosen && (known || silent) ? `/earn/${does}` : undefined
  useEffect(() => {
    if (lost) go(lost, { replace: true })
  }, [lost, go])
  if (!chosen)
    return (
      <Own step="opening" onBack={() => go(`/earn/${does}`)}>
        {null}
      </Own>
    )
  return <Checked {...chosen} {...{ of, loan, sides, noPrice, again }} back={() => go(`/earn/${does}`)} />
}

const NONE: Loan = { down: 0n, owed: 0n }

/** What the pool pays on top. There's nothing to type, so it starts here. */
export function CollectPage() {
  const { id, network } = useSaved()
  const { data: home } = useHome()
  const { data: pool } = usePool(true)
  const open = useOpen()
  const [, go] = useLocation()
  const { online } = useAround()
  const { units, ids, isError } = useRewards()
  const [chosen, choose] = useState<Earn>()
  const { reward } = LEND[network]
  const code = codeOf(reward)
  const adds = !!home && !home.coins.some((c) => c.id === reward)
  // Read while they're here, so the next page opens ready.
  useQuery({
    queryKey: ['coins', network, reward],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], reward, signal),
    enabled: adds,
    ...{ staleTime: 5 * 60_000, meta: { passing: true } },
  })
  if (!chosen && units && home && !adds)
    choose({ kind: 'earn', does: 'collect', coin: { id: reward, code }, amount: `${units}`, ids })
  const none = (pool && !ids.length) || units === 0n || isError || !online
  useEffect(() => {
    if (none && !chosen) go('/earn', { replace: true })
  }, [none, chosen, go])
  if (chosen) return <Checked what={chosen} loan={NONE} back={() => go('/earn')} />
  if (!adds || !units)
    return (
      <Own step="opening" onBack={() => go('/earn')}>
        {null}
      </Own>
    )
  return (
    <Own step="add" onBack={() => go('/earn')}>
      <Title className="sc-title">{t`Add ${code} first`}</Title>
      <p className="sc-say">
        <Trans>
          The pool pays in its own coin, {code}. Your wallet needs to be able to receive it. Then you can swap
          it.
        </Trans>
      </p>
      <div className="sc-foot">
        <Button
          onClick={() => {
            // From there, "Continue" leads back here.
            writeEarn(id, { does: 'collect', coin: reward })
            open('/protection/coin', { typed: reward, meant: reward })
          }}
        >{t`Add ${code}`}</Button>
      </div>
    </Own>
  )
}

function Checked({
  what,
  there,
  loan,
  sides,
  noPrice,
  of,
  again,
  back,
}: {
  what: Earn
  there?: PoolCoin
  loan: Loan
  sides?: Sides
  /** The pool has none, or one that isn't what the market says. */
  noPrice?: boolean
  of?: string
  again?: () => void
  back: () => void
}) {
  const { wallet } = useAroundWallet()
  const { id, network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const [, go] = useLocation()
  const state = useStands()
  const here = useWhileHere()
  const now = useNow()
  const worth = useWorth()
  const [problem, setProblem] = useState<string>()
  /** From the press on, it stays as they read it. */
  const [pressed, setPressed] = useState<{ p: Prepared; loan: Loan }>()
  const busy = !!pressed
  const q = useQuery({
    ...trying(wallet, { network, owner }, what, of),
    ...(busy && { refetchInterval: false, refetchOnWindowFocus: false, refetchOnReconnect: false }),
  })
  const ready = pressed?.p ?? q.data
  /** For everything there is, what comes out is only known once it's tried. */
  const is = ready?.what.kind === 'earn' ? ready.what : what
  const asks = risks(what, loan)
  const no: Reason | undefined = busy
    ? undefined
    : q.error instanceof WouldFail
      ? q.error.reason
      : asks && noPrice
        ? { code: 'no-price' }
        : undefined
  const away = !busy && q.isError && !no && !(q.error instanceof Happened)
  const old = now - q.dataUpdatedAt > 2 * TIME.prepared
  // A price it's sold at has to be on the page before they say yes to it.
  const mayPress = !!ready && !old && online && !away && (!asks || !!sides)
  /** An earlier try went through after all. That one is what they should see, not another one. */
  const over = q.error instanceof Happened ? q.error.id : undefined
  const see = (one: string) => {
    go(`/payment/${one}`, { replace: true })
    writeEarn(id)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as soon as it's known
  useEffect(() => {
    if (over) see(over)
  }, [over])

  const approve = async () => {
    const p = q.data
    if (!p) return
    const page = here()
    setPressed({ p, loan })
    setProblem(undefined)
    try {
      const made = await wallet.pay(p, page)
      // Its number is used now. Kept, the next one like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'earn'] })
      if (page.aborted) return
      see(made)
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return see(e.id)
      // The next look says why.
      if (!(e instanceof WouldFail)) setProblem(approving(e))
      setPressed(undefined)
      void q.refetch()
    }
  }

  const { title, say, facts } = useSaid({ what: is, there, loan: pressed?.loan ?? loan, sides })
  const [head, text] = no
    ? [whyEarn(no), [t`Nothing was sent.`, fixEarn(no)].filter(Boolean).join(' ')]
    : !ready && !online
      ? [ON_ITS_WAY.offline.title, undefined]
      : [title, say]
  return (
    <Scene
      state={state}
      above={YOU[what.does]}
      held={<Coins amount={exact(is.amount)} code={what.coin.code} />}
      says={worth(is)}
      step={no ? 'no' : 'check'}
      // While their passkey is asking, there's one thing to answer.
      onBack={() => !busy && back()}
    >
      <Title className="sc-title">{head}</Title>
      {text && (
        <p className="sc-say" role={no ? 'alert' : undefined}>
          {text}
        </p>
      )}
      {!no && (
        <Facts>
          {facts}
          <Fact name={t`Fee`}>{t`None. We pay it.`}</Fact>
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
          <Button
            busy={q.isFetching}
            onClick={() => {
              again?.()
              void q.refetch()
            }}
          >{t`Try again`}</Button>
        ) : (
          <Button busy={busy || (!!ready && !mayPress)} disabled={!ready} onClick={() => void approve()}>
            {busy ? t`Waiting` : DO[what.does]}
            {busy ? (
              <span className="sr-only">
                <Trans>for your passkey</Trans>
              </span>
            ) : (
              <FaceId size={20} />
            )}
          </Button>
        )}
      </div>
    </Scene>
  )
}

/** What each of them means for this person. What can go wrong is said as big as the rest, never after it. */
function useSaid({
  what: w,
  there,
  loan,
  sides,
}: {
  what: Earn
  there?: PoolCoin
  loan: Loan
  sides?: Sides
}): { title: string; say?: string; facts: ReactNode } {
  const { data: pool } = usePool()
  const { price } = useMoney()
  const yearly = useYearly()
  const units = BigInt(w.amount)
  const coin = w.coin.id
  const lent = pool?.mine?.lent[coin] ?? 0n
  const after = loanAfter(w, loan)
  const at = sides && soldAt(after, sides)
  const now = useToday()
  const today = sides ? now(sides.down.usd).line : ''
  /** The price their XLM is sold at from then on. */
  const sold = (
    <Fact name={t`XLM is sold at`}>
      {at ? price(at) : sides ? '—' : <Soon label={t`Reading the price`} />}
      {sides && <small>{now(sides.down.usd).short}</small>}
    </Fact>
  )
  const falls = at ? t`If XLM falls to ${price(at)}, some of yours is sold` : undefined

  switch (w.does) {
    case 'lend': {
      const much = there && Number(units) > Number(there.left) * EARN.much
      return {
        title: much
          ? t`That’s a big part of this pool`
          : t`You get about ${there ? yearly(units, coin, there.lends) : ''} a year`,
        say: much
          ? t`Getting all of it back at once may take a while. You can lose money, if loans aren’t paid back.`
          : t`You can lose money, if loans aren’t paid back.`,
        facts: (
          <>
            <Fact name={t`Rate`}>
              {there && t`${percent(there.lends)} a year today`}
              <small>{t`It moves`}</small>
            </Fact>
            <Fact name={t`Who has it`}>
              {t`People who borrow on Blend`}
              <small>{t`They put down more than they take`}</small>
            </Fact>
            <Fact name={t`Take it out`}>
              {t`Any time there’s enough`}
              {there && <small>{t`${about(there.left, coin)} right now`}</small>}
            </Fact>
          </>
        ),
      }
    }
    case 'take-out':
      return {
        title: t`It comes back to your wallet`,
        say: w.all ? t`All of it, with what it earned until now.` : undefined,
        facts: (
          <Fact name={t`Still lent`}>
            {w.all || lent <= units ? t`Nothing` : about(lent - units, coin)}
            {!w.all && there && lent > units && <small>{t`${percent(there.lends)} a year today`}</small>}
          </Fact>
        ),
      }
    case 'borrow':
      return {
        title: falls ?? t`Borrow ${many(units, coin)}`,
        say: [falls && t`That pays this back.`, today, t`Until then it all stays yours.`]
          .filter(Boolean)
          .join(' '),
        facts: (
          <>
            <Fact name={t`You put down`}>
              {w.down ? many(w.down.amount, XLM) : t`Nothing more`}
              {loan.down > 0n && <small>{t`${about(after.down, XLM)} in all`}</small>}
            </Fact>
            <Fact name={t`It costs`}>
              {there && t`${percent(there.borrows)} a year today`}
              <small>{there && t`About ${yearly(after.owed, coin, there.borrows)} a year. It moves`}</small>
            </Fact>
            {loan.owed > 0n && <Fact name={t`You’ll owe`}>{many(after.owed, coin)}</Fact>}
          </>
        ),
      }
    case 'pay-back':
      return {
        title: w.all ? t`Then you owe nothing` : t`Then you owe ${about(after.owed, coin)}`,
        say: w.all
          ? t`This is a speck more than you owe, because it grows every second. What’s left over comes straight back.`
          : falls && `${falls}. ${today}`,
        facts: loan.down > 0n && (
          <Fact name={t`Put down`}>
            {about(loan.down, XLM)}
            <small>{w.all ? t`Take it back when you like` : t`It stays there until you’ve paid`}</small>
          </Fact>
        ),
      }
    case 'put-down':
      return {
        title: falls ?? t`It stands behind what you borrow`,
        say: falls ? `${today} ${t`It all stays yours.`}` : t`It all stays yours, and earns nothing there.`,
        facts: <Fact name={t`Put down in all`}>{about(after.down, XLM)}</Fact>,
      }
    case 'take-back':
      return {
        title: loan.owed > 0n ? (falls ?? t`It comes back to your wallet`) : t`It comes back to your wallet`,
        say: loan.owed > 0n ? today : undefined,
        facts: (
          <>
            {/* While its price is read. After that, the title says it. */}
            {loan.owed > 0n && !falls && sold}
            <Fact name={t`Still put down`}>{after.down > 0n ? about(after.down, XLM) : t`Nothing`}</Fact>
          </>
        ),
      }
    default:
      return {
        title: t`The pool pays this on top`,
        say: t`It’s the pool’s own coin. It can stop paying it any day.`,
        facts: null,
      }
  }
}

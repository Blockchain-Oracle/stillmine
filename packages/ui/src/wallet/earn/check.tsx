/** The last look before the passkey, in the same drawer: who has it from then on, what can go wrong, and the facts. */
import { t } from '@lingui/core/macro'
import { EARN, LEND, NETWORKS, RESERVE, TIME } from '@stillmine/core/config'
import { type Loan, loanAfter, type PoolCoin, risks, type Sides, soldAt } from '@stillmine/core/earn/check'
import { type Earn, goesIn, type Reason } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { findCoins } from '@stillmine/core/read/assets'
import { ltr, percent } from '@stillmine/core/say'
import { Happened, type Prepared, WouldFail } from '@stillmine/core/wallet'
import { changeStopped } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import blend from '../../logos/blend.png'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useMaker, useNow, usePool, useSaved, useWallet } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { useWhileHere } from '../frame.tsx'
import { approving, unreached } from '../pay/explain.ts'
import { useWorth } from '../pay/payee.ts'
import { brief, codeOf, exact } from '../pieces.tsx'
import { aCoin } from '../send/portrait.tsx'
import type { Ends } from '../swap/crossing.tsx'
import { Foot, Line, Lines, Moving, many } from '../swap/deal.tsx'
import { Slide } from '../swap/slide.tsx'
import { useEarn } from './draft.ts'
import { Fall } from './fall.tsx'
import { useRewards } from './loan.ts'
import { fixEarn, trying, useYearly, whyEarn } from './says.ts'
import { SLIDE } from './words.ts'

const XLM = 'native'
const about = (units: bigint, coin: string) => ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)

/** Between them and the pool, whichever way it goes. */
export function useSidesOf(w: Earn): Ends {
  const { owner, name } = useSaved()
  const [me, pool] = [
    <Face key="me" of={owner} name={name} size={76} />,
    <span key="pool" className="er-pool">
      <img src={blend} alt="" />
    </span>,
  ]
  const [from, to] = goesIn(w.does) ? [me, pool] : [pool, me]
  return { from, to, goes: () => aCoin(w.coin.id) }
}

interface Shared {
  onBusy: (busy: boolean) => void
  onBack: () => void
  /** It has a number now, and is followed from here on. */
  onSee: (id: string) => void
}
/** What they chose before. What it earns while they read doesn't change it. */
interface Chosen {
  what: Earn
  there?: PoolCoin | undefined
  isNew: boolean
}

export function Check({ does, ...at }: Shared & { does: Earn['does'] }) {
  const e = useEarn(does, true)
  const [chosen, choose] = useState<Chosen>()
  if (!chosen && e.what && e.there) choose({ what: e.what, there: e.there, isNew: e.isNew })
  const lost = !chosen && (e.known || e.silent)
  const { onBack } = at
  useEffect(() => {
    if (lost) onBack()
  }, [lost, onBack])
  if (!chosen) return <div className="ck ck-waits" />
  const { of, loan, sides, noPrice, again } = e
  return <Checked {...at} {...chosen} {...{ of, loan, sides, noPrice }} onAgain={again} />
}

const NONE: Loan = { down: 0n, owed: 0n }
/** What the pool pays on top. There's nothing to type, so it starts here. */
export function Collect(at: Shared) {
  const { network } = useSaved()
  const { data: home } = useHome()
  const { data: pool } = usePool(true)
  const { online } = useAround()
  const { units, ids, isError } = useRewards()
  const [chosen, choose] = useState<Chosen>()
  const { reward } = LEND[network]
  if (!chosen && units && home)
    choose({
      what: {
        ...{ kind: 'earn', does: 'collect', coin: { id: reward, code: codeOf(reward) } },
        ...{ amount: `${units}`, ids },
      },
      isNew: !home.coins.some((c) => c.id === reward),
    })
  const none = !chosen && ((pool && !ids.length) || units === 0n || isError || !online)
  const { onBack } = at
  useEffect(() => {
    if (none) onBack()
  }, [none, onBack])
  return chosen ? <Checked {...at} {...chosen} loan={NONE} /> : <div className="ck ck-waits" />
}

/** What trying it out said, and what happens on their yes. */
interface Tried {
  /** Exactly what they'd sign. For everything there is, only this knows how much comes out. */
  is?: Earn | undefined
  no?: Reason | undefined
  away: boolean
  retries: boolean
  again: () => void
  busy: boolean
  /** Their passkey is asking. After that, something else takes a moment. */
  asks: boolean
  problem?: string | undefined
  press?: (() => void) | undefined
}

/** Tried out on Stellar with their own coins first, so it's known that it works. */
function useTried({
  what,
  of,
  when,
  onBusy,
  onSee,
}: Pick<Shared, 'onBusy' | 'onSee'> & { what: Earn; of?: string | undefined; when: boolean }): Tried {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const here = useWhileHere()
  const now = useNow()
  const [problem, setProblem] = useState<string>()
  const [pressed, setPressed] = useState<Prepared>()
  const busy = !!pressed
  const q = useQuery({
    ...trying(wallet, { network, owner }, what, of),
    enabled: when,
    ...(busy && { refetchInterval: false, refetchOnWindowFocus: false, refetchOnReconnect: false }),
  })
  const ready = pressed ?? q.data
  /** An earlier try went through after all. That one is what they should see, not another one. */
  const over = q.error instanceof Happened ? q.error.id : undefined
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as soon as it's known
  useEffect(() => {
    if (over) onSee(over)
  }, [over])
  const no = !busy && q.error instanceof WouldFail ? q.error.reason : undefined
  const away = !busy && q.isError && !no && !over
  const old = now - q.dataUpdatedAt > 2 * TIME.prepared
  const press = async () => {
    const p = q.data
    if (!p) return
    const page = here()
    setPressed(p)
    setProblem(undefined)
    onBusy(true)
    try {
      const made = await wallet.pay(p, page)
      // Its number is used now. Kept, the next one like it would be taken for this one.
      cache.removeQueries({ queryKey: [network, owner, 'earn'] })
      if (!page.aborted) onSee(made)
    } catch (e) {
      if (page.aborted) return
      if (e instanceof Happened) return onSee(e.id)
      // The next look says why.
      if (!(e instanceof WouldFail)) setProblem(approving(e))
      setPressed(undefined)
      void q.refetch()
    } finally {
      onBusy(false)
    }
  }
  return {
    ...{ is: ready?.what.kind === 'earn' ? ready.what : undefined, no, away, busy, asks: true, problem },
    ...{ retries: q.isFetching, again: () => void q.refetch() },
    press: ready && !old && online && !away ? () => void press() : undefined,
  }
}

/** Into a coin this wallet has never held. The same yes adds it, so nothing can be tried out before that. */
function useAdded({
  what,
  when,
  onBusy,
  onSee,
}: Pick<Shared, 'onBusy' | 'onSee'> & { what: Earn; when: boolean }): Tried & { facts?: ReactNode } {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { change } = useWallet()
  const { online } = useAround()
  const cache = useQueryClient()
  const here = useWhileHere()
  const maker = useMaker()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const { id } = what.coin
  const issuer = id.split(':')[1] ?? ''
  const coin = useQuery({
    queryKey: ['coins', network, id],
    queryFn: ({ signal }) => findCoins(NETWORKS[network], id, signal),
    enabled: when,
    ...{ staleTime: 5 * 60_000, retry: 1, meta: { passing: true } },
  })
  const facts = coin.data?.find((c) => c.id === id)
  const press = async () => {
    const page = here()
    setBusy(true)
    setProblem(undefined)
    onBusy(true)
    try {
      const made = await wallet.earnInto(what, page)
      cache.removeQueries({ queryKey: [network, owner, 'earn'] })
      if (made) {
        if (!page.aborted) onSee(made)
        return
      }
      const { stopped } = wallet.get().change ?? {}
      if (stopped) {
        const { title, text } = changeStopped(stopped)
        setProblem(`${title}. ${text}`)
      }
      await wallet.seen()
    } catch (e) {
      if (!page.aborted)
        setProblem(e instanceof WouldFail ? `${whyEarn(e.reason)}. ${fixEarn(e.reason) ?? ''}` : approving(e))
      // The coin is in by now, or nothing happened at all. Either way there's nothing left to watch.
      if (wallet.get().change) await wallet.seen().catch(() => undefined)
    } finally {
      setBusy(false)
      onBusy(false)
    }
  }
  const away = !busy && coin.isError && !facts
  const no: Reason | undefined = facts?.asks ? { code: 'not-accepted' } : undefined
  return {
    ...{ no, away, busy, asks: !change, problem },
    ...{ retries: coin.isFetching, again: () => void coin.refetch() },
    press: facts && online && !away && !no ? () => void press() : undefined,
    facts: (
      <>
        <Line name={t`${what.coin.code} is new here`}>
          {t`The same yes adds it`}
          <small title={issuer}>{t`Made by ${maker({ id, issuer })}`}</small>
        </Line>
        <Line name={t`Stellar’s deposit`}>{t`${ltr(`${exact(RESERVE.each)} XLM`)}, on us`}</Line>
      </>
    ),
  }
}

function Checked({
  what,
  there,
  isNew,
  loan: now,
  sides,
  noPrice,
  of,
  onAgain,
  onBack,
  ...at
}: Shared &
  Chosen & {
    loan: Loan
    sides?: Sides | undefined
    /** The pool has none, or one that isn't what the market says. */
    noPrice?: boolean
    of?: string | undefined
    onAgain?: () => void
  }) {
  const [, go] = useLocation()
  const { online } = useAround()
  const worth = useWorth()
  const ends = useSidesOf(what)
  const held = useTried({ ...at, what, of, when: !isNew })
  const added = useAdded({ ...at, what, when: isNew })
  const r: Tried = isNew ? added : held
  /** From the press on, it stays as they read it. */
  const [pressed, setPressed] = useState<Loan>()
  const loan = (r.busy && pressed) || now
  const is = r.is ?? what
  const asks = risks(what, loan)
  const no: Reason | undefined = r.no ?? (asks && noPrice && !r.busy ? { code: 'no-price' } : undefined)
  // A price it's sold at has to be on the page before they say yes to it.
  const press = asks && !sides ? undefined : r.press
  const { says, risk, lines, falls } = useSaid({ what: is, there, loan, sides })
  const amount = many(is.amount, what.coin.id)
  /** Nothing can be approved now, so all there is to say is why. */
  const stuck = !!no || (r.away && online)
  return (
    <div className="ck">
      <Moving of={ends} done={0} state="ready" />
      <p className="go-says">
        <b style={{ '--n': amount.length } as CSSProperties}>{amount}</b>
        <span>{worth(is)}</span>
      </p>
      {falls && !stuck && <Fall {...falls} />}
      {(no || (says && !stuck)) && (
        <p
          className="ck-says"
          data-warns={!!no || undefined}
          data-risk={(!no && risk) || undefined}
          role={no ? 'alert' : undefined}
        >
          {no ? [`${whyEarn(no)}.`, t`Nothing was sent.`, fixEarn(no)].filter(Boolean).join(' ') : says}
        </p>
      )}
      {!stuck && (
        <Lines>
          {lines}
          {isNew && added.facts}
          <Line name={t`Fee`}>{t`None. We pay it.`}</Line>
        </Lines>
      )}
      <Foot wrong={r.away && online ? unreached() : r.problem}>
        {no ? (
          no.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : (
            <Button onClick={onBack}>{t`Go back`}</Button>
          )
        ) : !online && !r.busy ? (
          <Button disabled>{t`You’re offline`}</Button>
        ) : r.away ? (
          <Button
            busy={r.retries}
            onClick={() => {
              onAgain?.()
              r.again()
            }}
          >{t`Try again`}</Button>
        ) : (
          <Slide
            says={
              !r.busy
                ? SLIDE[what.does]
                : r.asks
                  ? t`Waiting for your passkey`
                  : t`Adding ${what.coin.code}. Keep this open`
            }
            busy={r.busy}
            asks={r.asks}
            off={!press}
            onYes={() => {
              setPressed(loan)
              press?.()
            }}
          />
        )}
      </Foot>
    </div>
  )
}

/** What each of them means for this person. What can go wrong is said before the facts, never after them. */
function useSaid({
  what: w,
  there,
  loan,
  sides,
}: {
  what: Earn
  there?: PoolCoin | undefined
  loan: Loan
  sides?: Sides | undefined
}): { says?: string; risk?: boolean; lines?: ReactNode; falls?: Parameters<typeof Fall>[0] } {
  const { data: pool } = usePool()
  const yearly = useYearly()
  const units = BigInt(w.amount)
  const coin = w.coin.id
  const lent = pool?.mine?.lent[coin] ?? 0n
  const after = loanAfter(w, loan)
  const at = sides && soldAt(after, sides)
  /** The price their XLM is sold at from then on. The ruler says it, so no sentence has to. */
  const falls = after.owed > 0n ? { sold: at, today: sides?.down.usd } : undefined

  switch (w.does) {
    case 'lend': {
      const much = there && Number(units) > Number(there.left) * EARN.much
      return {
        risk: true,
        says: much
          ? t`That’s a big part of this pool, so getting all of it back at once may take a while. You can lose money, if loans aren’t paid back.`
          : t`You can lose money, if loans aren’t paid back.`,
        lines: there && (
          <>
            <Line name={t`You get`}>
              {t`About ${yearly(units, coin, there.lends)} a year`}
              <small>{t`${percent(there.lends)} today. It moves`}</small>
            </Line>
            <Line name={t`Who has it`}>
              {t`People who borrow on Blend`}
              <small>{t`They put down more than they take`}</small>
            </Line>
            <Line name={t`Take it out`}>
              {t`Any time there’s enough`}
              <small>{t`${about(there.left, coin)} right now`}</small>
            </Line>
          </>
        ),
      }
    }
    case 'take-out':
      return {
        ...(w.all && { says: t`All of it, with what it earned until now.` }),
        lines: (
          <Line name={t`Still lent`}>
            {w.all || lent <= units ? t`Nothing` : about(lent - units, coin)}
            {!w.all && there && lent > units && <small>{t`${percent(there.lends)} a year today`}</small>}
          </Line>
        ),
      }
    case 'borrow':
      return {
        falls,
        says: t`Until then it all stays yours.`,
        lines: (
          <>
            <Line name={t`You put down`}>
              {w.down ? many(w.down.amount, XLM) : t`Nothing more`}
              {loan.down > 0n && <small>{t`${about(after.down, XLM)} in all`}</small>}
            </Line>
            {there && (
              <Line name={t`It costs`}>
                {t`About ${yearly(after.owed, coin, there.borrows)} a year`}
                <small>{t`${percent(there.borrows)} today. It moves`}</small>
              </Line>
            )}
            {loan.owed > 0n && <Line name={t`You’ll owe`}>{many(after.owed, coin)}</Line>}
          </>
        ),
      }
    case 'pay-back':
      return {
        ...(!w.all && { falls }),
        ...(w.all && {
          says: t`This is a speck more than you owe, because it grows every second. What’s left over comes straight back.`,
        }),
        lines: (
          <>
            <Line name={t`Then you owe`}>{w.all ? t`Nothing` : about(after.owed, coin)}</Line>
            {loan.down > 0n && (
              <Line name={t`Put down`}>
                {about(loan.down, XLM)}
                <small>{w.all ? t`Take it back when you like` : t`It stays there until you’ve paid`}</small>
              </Line>
            )}
          </>
        ),
      }
    case 'put-down':
      return {
        falls,
        says: t`It all stays yours, and earns nothing there.`,
        lines: <Line name={t`Put down in all`}>{about(after.down, XLM)}</Line>,
      }
    case 'take-back':
      return {
        falls,
        lines: <Line name={t`Still put down`}>{after.down > 0n ? about(after.down, XLM) : t`Nothing`}</Line>,
      }
    default:
      return { says: t`The pool pays this on top, in its own coin. It can stop any day.` }
  }
}

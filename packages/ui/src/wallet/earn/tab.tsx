/**
 * Earn: two cards that both fit on a phone. Each has its coin, one number, one line of words with a small picture of it,
 * and what can be done. Lending's picture runs from today into the year ahead, borrowing's is a ruler that says how far
 * XLM may fall. Both are there in full in the drawer, where the amount is typed.
 */
import { t } from '@lingui/core/macro'
import { EARN, LEND } from '@stillmine/core/config'
import { hasLoan, isClose, soldAt } from '@stillmine/core/earn/check'
import type { Earn } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { holdings } from '@stillmine/core/read/holdings'
import { lentIn } from '@stillmine/core/read/moves'
import { clock } from '@stillmine/core/read/view'
import { day, ltr, percent } from '@stillmine/core/say'
import { WouldFail } from '@stillmine/core/wallet'
import { FIX, WHY } from '@stillmine/core/words'
import { type CSSProperties, type ReactNode, useState } from 'react'
import { useAround } from '../../data.tsx'
import { ChevronRight, Globe } from '../../icons.tsx'
import blend from '../../logos/blend.png'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHide, useHome, usePool, useSaved, useWallet } from '../bindings.tsx'
import { useOpen, useReadTo, useWhileHere } from '../frame.tsx'
import { Place } from '../need.tsx'
import { useMoves } from '../over-time.ts'
import { approving } from '../pay/explain.ts'
import { brief, codeOf, Logo, Unread, Wrong } from '../pieces.tsx'
import { writeSwap } from '../swap/draft.ts'
import { Coin } from '../swap/note.tsx'
import { Ahead, Growing } from './ahead.tsx'
import { useEarn, writeEarn } from './draft.ts'
import { Fall } from './fall.tsx'
import { useLoan, useRewards } from './loan.ts'
import { fixEarn, whyEarn } from './says.ts'
import { DO, type Does } from './words.ts'
import '../swap/swap.css'
import './earn.css'

const XLM = 'native'
/** A hundred of a coin, to say what it brings to somebody who has none. */
const HUNDRED = 1_000_000_000n
const about = (units: bigint, coin: string) => ltr(`${brief(fromUnits(units))}\u00a0${codeOf(coin)}`)

export function EarnPage({ top }: { top: ReactNode }) {
  const { id, network } = useSaved()
  const q = usePool(true)
  const pool = q.data
  const { online, now } = useAround()
  const page = useReadTo()
  const open = useOpen()
  const start = (does: Does, coin?: string) => {
    writeEarn(id, { does, amount: '', all: undefined, of: undefined, ...(coin && { coin }) })
    open(`/earn/${does}`)
  }
  const quiet = !pool && (q.isError || !online)
  /** Somebody who only borrowed came for that. */
  const owes = hasLoan(pool) && !Object.values(pool?.mine?.lent ?? {}).some((x) => x > 0n)
  return (
    <main className="sc sw er" ref={page}>
      <header className="sc-top sw-top">{top}</header>
      <div className="sw-main er-main">
        <div className="sw-title">
          <h1>{t`Earn`}</h1>
          {network === 'testnet' && <span>{t`Testnet`}</span>}
        </div>
        {quiet ? (
          <Unread online={online} busy={q.isFetching} onAgain={() => q.refetch()} />
        ) : (
          <>
            {!online && (
              <p className="er-old">{`${t`You’re offline`}. ${t`This is from ${clock(q.dataUpdatedAt, now)}`}.`}</p>
            )}
            <Extra />
            <div className="er-two">
              {(owes ? [Borrowing, Lending] : [Lending, Borrowing]).map((Part) => (
                <Part key={Part === Lending ? 'lend' : 'borrow'} onStart={start} />
              ))}
            </div>
            {pool && <Who />}
            <button type="button" className="sc-row" onClick={() => open('/sites')}>
              <span className="sc-mark">
                <Globe size={20} />
              </span>
              <span className="sc-what">
                <b>{t`Use another Stellar site`}</b>
                <small>{t`With this same address`}</small>
              </span>
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>
    </main>
  )
}

/** The room of what isn't read yet, so nothing moves when it is. */
const Reading = () => (
  <section className="sw-note er-note">
    <span role="status" className="sr-only">{t`Reading the pool`}</span>
    <div className="er-top">
      <span className="ghost" style={{ width: 96, height: 20 }} />
    </div>
    <span className="ghost" style={{ width: 148, height: 14 }} />
    <span className="ghost" style={{ width: 176, height: 36 }} />
    <span className="ghost" style={{ width: 118, height: 36 }} />
    <i />
    <span className="ghost er-press" />
  </section>
)

/** One number. What it is stands over it, and what belongs to it beside that, under it or right after it. */
const Big = ({
  says,
  beside,
  after,
  under,
  children,
}: {
  says: string
  beside?: ReactNode
  after?: string
  under?: ReactNode
  children: ReactNode
}) => (
  <div className="er-big">
    <p>
      <span>{says}</span>
      {beside}
    </p>
    <div>
      <p className="sw-amount">{children}</p>
      {after && <small>{after}</small>}
    </div>
    {under && <small>{under}</small>}
  </div>
)

/** Who has it, and what can go wrong, before they press anything. */
function Who() {
  const { network } = useSaved()
  return (
    <p className="er-who">
      {t`Through Blend. You can lose money, if loans aren’t paid back.`}
      {network === 'testnet' && ` ${t`On Testnet, Blend sets the price of XLM itself.`}`}
    </p>
  )
}
/** Whose pool it is, on each card. */
const OnBlend = () => (
  <span className="er-on">
    <img src={blend} alt="" />
    Blend
  </span>
)
const Plain = ({ children }: { children: string }) => (
  <span
    style={
      { fontSize: `min(var(--most), ${(100 / (children.length * 0.58)).toFixed(1)}cqw)` } as CSSProperties
    }
  >
    {children}
  </span>
)

/** Which coin all of it is about, when there's more than one. */
function Which({ of, now, onPick }: { of: readonly string[]; now: string; onPick: (coin: string) => void }) {
  if (of.length < 2)
    return (
      <span className="er-coin">
        <Coin of={{ coin: now, at: 'stellar' }} size={24} />
        <b>{codeOf(now)}</b>
      </span>
    )
  return (
    <span
      className="er-which"
      role="radiogroup"
      aria-label={t`Which coin?`}
      style={{ '--n': of.length, '--at': of.indexOf(now) } as CSSProperties}
    >
      <i />
      {of.map((c) => (
        // biome-ignore lint/a11y/useSemanticElements: a pill slides under them
        <button key={c} type="button" role="radio" aria-checked={c === now} onClick={() => onPick(c)}>
          <Coin of={{ coin: c, at: 'stellar' }} size={22} />
          {codeOf(c)}
        </button>
      ))}
    </span>
  )
}

function Lending({ onStart }: { onStart: (does: Does, coin?: string) => void }) {
  const { id, network, guard } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { data: moves } = useMoves(home)
  const { data: pool } = usePool(true)
  const { online } = useAround()
  const hide = useHide()
  const open = useOpen()
  const [picked, pick] = useState<string>()
  if (!pool || !home) return <Reading />
  const list = holdings(home, actions)
  const has = (c: string) => list.find((h) => h.id === c)?.free ?? 0n
  const mine = pool.mine?.lent ?? {}
  const lentOf = (c: string) => mine[c] ?? 0n
  const { lends } = LEND[network]
  /** Those that can be lent, and any they lent before that was so. */
  const coins = [...lends, ...Object.keys(mine).filter((c) => lentOf(c) > 0n && !lends.includes(c))]
  // What they lent, or could lend. If that's both, the one that brings the most.
  const coin =
    coins.find((c) => c === picked) ??
    coins.find((c) => lentOf(c) > 0n) ??
    coins.find((c) => has(c) > 0n) ??
    coins[0]
  const c = pool.coins.find((x) => x.id === coin)
  if (!coin || !c) return null
  const [lent, free] = [lentOf(coin), has(coin)]
  const code = codeOf(coin)
  const shut = pool.status > 3 || !c.open
  const put = moves && guard ? lentIn(moves, coin, guard) : undefined
  // In the seconds after another one, the record and the pool don't know of the same things yet.
  const earned = put && lent > put.units ? lent - put.units : 0n
  const shown = lent > 0n ? lent : free > 0n ? free : HUNDRED
  return (
    <section className="sw-note er-note">
      <div className="er-top">
        <Which of={coins} now={coin} onPick={pick} />
        <OnBlend />
      </div>
      {lent > 0n ? (
        <Big
          says={t`You lent`}
          beside={
            earned > 0n &&
            put && (
              <span>
                <b>{hide(ltr(`+${brief(fromUnits(earned))}\u00a0${code}`))}</b>{' '}
                {t`since ${day(put.since, 'short')}`}
              </span>
            )
          }
        >
          {hide('') ? (
            <Plain>{hide('')}</Plain>
          ) : (
            <Growing units={lent} rate={c.lends} at={pool.at} coin={coin} />
          )}
        </Big>
      ) : (
        <Big says={t`Lend ${code}, and earn`} after={t`a year today. It moves`}>
          <Plain>{percent(c.lends)}</Plain>
        </Big>
      )}
      <Ahead
        units={shown}
        coin={coin}
        rate={c.lends}
        short={lent > 0n ? 'did' : free > 0n ? 'could' : 'example'}
      />
      {lent > c.left && <p className="er-shut">{t`Only ${about(c.left, coin)} can come out right now.`}</p>}
      <i />
      <div className="er-acts">
        {shut ? (
          <p className="er-shut">{`${WHY['pool-closed']}. ${FIX['pool-closed'] ?? ''}`}</p>
        ) : free > 0n ? (
          <Button disabled={!online} onClick={() => onStart('lend', coin)}>
            {lent > 0n ? t`Lend more` : t`Lend ${code}`}
          </Button>
        ) : (
          <Button
            quiet={lent > 0n}
            onClick={() => {
              writeSwap(id, { give: XLM, into: coin, amount: '', giveAt: undefined, intoAt: undefined })
              open(coin === XLM ? '/add' : '/swap')
            }}
          >
            {coin === XLM ? t`Add money` : t`Swap for ${code}`}
          </Button>
        )}
        {lent > 0n && (
          <Button quiet disabled={!online} onClick={() => onStart('take-out', coin)}>
            {t`Take out`}
          </Button>
        )}
      </div>
    </section>
  )
}
function Borrowing({ onStart }: { onStart: (does: Does) => void }) {
  const { data: home } = useHome()
  const { data: pool } = usePool(true)
  const { online } = useAround()
  const hide = useHide()
  const { loan, sides, borrows, unread } = useLoan()
  const { most, noPrice } = useEarn('borrow', true)
  const c = pool?.coins.find((x) => x.id === borrows)
  if (!pool || !home) return <Reading />
  if (!c) return null
  const code = codeOf(borrows)
  const costs = t`Costs ${percent(c.borrows)} a year today`
  const off = !online
  /** Nobody can borrow, or the price can't be trusted. */
  const shut = pool.status > 1
  /** The pool takes no more XLM. What stands behind a loan can't grow then, so paying back is the way. */
  const noMore = pool.status > 3 || !pool.coins.find((x) => x.id === XLM)?.open
  const today = sides?.down.usd

  if (loan.owed > 0n) {
    const at = sides && soldAt(loan, sides)
    const close = !!sides && isClose(loan, sides)
    const more = (
      <Button key="more" quiet={!close} disabled={off || noMore} onClick={() => onStart('put-down')}>
        {t`Put down more`}
      </Button>
    )
    const back = (
      <Button key="back" quiet={close && !noMore} disabled={off} onClick={() => onStart('pay-back')}>
        {t`Pay back`}
      </Button>
    )
    return (
      <section className="sw-note er-note">
        <div className="er-top">
          <span className="er-coin">
            <Coin of={{ coin: borrows, at: 'stellar' }} size={24} />
            <b>{code}</b>
          </span>
          <OnBlend />
        </div>
        <Big
          says={t`You owe`}
          beside={<span>{costs}</span>}
          under={t`${hide(about(loan.down, XLM))} put down, and still yours`}
        >
          {hide('') ? (
            <Plain>{hide('')}</Plain>
          ) : (
            <Growing units={loan.owed} rate={c.borrows} at={pool.at} coin={borrows} />
          )}
        </Big>
        <Fall short sold={at} today={today} close={close} />
        {unread && !sides && <p className="er-shut">{t`Couldn’t read the price of XLM.`}</p>}
        <i />
        <div className="er-acts" data-many={!close || undefined}>
          {close ? [more, back] : [back, more]}
          {/* This close to a sale there's nothing more to borrow, and nothing to take back. */}
          {!close && (
            <>
              <Button quiet disabled={off || shut || noPrice} onClick={() => onStart('borrow')}>
                {t`Borrow more`}
              </Button>
              <Button quiet disabled={off} onClick={() => onStart('take-back')}>
                {DO['take-back']}
              </Button>
            </>
          )}
        </div>
      </section>
    )
  }
  const borrow = (quiet: boolean) => (
    <Button quiet={quiet} disabled={off || shut || noPrice || most === 0n} onClick={() => onStart('borrow')}>
      {t`Borrow ${code}`}
    </Button>
  )
  if (loan.down > 0n)
    return (
      <section className="sw-note er-note">
        <div className="er-top">
          <span className="er-coin">
            <Coin of={{ coin: XLM, at: 'stellar' }} size={24} />
            <b>XLM</b>
          </span>
          <OnBlend />
        </div>
        <Big says={t`Still put down`} under={t`You owe nothing. Take it back when you like.`}>
          <Plain>{hide(about(loan.down, XLM))}</Plain>
        </Big>
        <i />
        <div className="er-acts">
          <Button disabled={off} onClick={() => onStart('take-back')}>
            {DO['take-back']}
          </Button>
          {borrow(true)}
        </div>
      </section>
    )
  return (
    <section className="sw-note er-note">
      <div className="er-top">
        <span className="er-coin">
          <Coin of={{ coin: borrows, at: 'stellar' }} size={24} />
          <b>{code}</b>
        </span>
        <OnBlend />
      </div>
      <Big
        says={t`Borrow ${code}, and keep your XLM`}
        {...(!most && (most === 0n || unread || noPrice) && { after: t`a year today. It moves` })}
        {...(!!most && { under: costs })}
      >
        {most ? (
          <Plain>{t`Up to ${hide(brief(fromUnits(most)))}`}</Plain>
        ) : most === undefined && !unread && !noPrice ? (
          <span className="ghost sw-ghost" />
        ) : (
          <Plain>{percent(c.borrows)}</Plain>
        )}
      </Big>
      <Fall short sold={today && today / EARN.covers / EARN.over} today={today} />
      <i />
      <div className="er-acts">
        {shut ? (
          <p className="er-shut">{`${t`Nobody can borrow right now`}.`}</p>
        ) : noPrice ? (
          <p className="er-shut">{`${WHY['no-price']}. ${FIX['no-price'] ?? ''}`}</p>
        ) : (
          borrow(false)
        )}
      </div>
    </section>
  )
}

/** What the pool pays on top. One press and the passkey, because there's nothing to choose. */
function Extra() {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const { ids, units } = useRewards()
  const open = useOpen()
  const here = useWhileHere()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const { reward } = LEND[network]
  const collect = async () => {
    // A coin this wallet has never held is said first, in the drawer.
    if (!units || !home) return
    if (!home.coins.some((c) => c.id === reward)) return open('/earn/collect')
    const page = here()
    setBusy(true)
    setProblem(undefined)
    const coin = { id: reward, code: codeOf(reward) }
    const what: Earn = { kind: 'earn', does: 'collect', coin, amount: `${units}`, ids }
    try {
      const made = await wallet.pay(await wallet.prepare(what), page)
      if (!page.aborted) open(`/payment/${made}`)
    } catch (e) {
      if (!page.aborted)
        setProblem(e instanceof WouldFail ? `${whyEarn(e.reason)}. ${fixEarn(e.reason) ?? ''}` : approving(e))
    }
    setBusy(false)
  }
  return (
    <Place id={units && home ? 'rewards' : undefined}>
      {!!units && home && (
        <>
          <div className="er-extra">
            <Logo id={reward} code={codeOf(reward)} />
            <span className="sc-what">
              <b>{about(units, reward)}</b>
              <small>{t`The pool pays this on top`}</small>
            </span>
            <Button busy={busy} disabled={!online} onClick={() => void collect()}>{t`Collect`}</Button>
          </div>
          <Wrong>{problem}</Wrong>
        </>
      )}
    </Place>
  )
}

/** After the slide: each real step as it's done, how it ended, and what it cost. In the place the tray was in. */
import { t } from '@lingui/core/macro'
import { type Action, look, needsLastLook, type Swap, whyFailed } from '@stillmine/core/flow'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { locale, ltr } from '@stillmine/core/say'
import { ON_ITS_WAY, WHY } from '@stillmine/core/words'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { useOnline } from '../../data.tsx'
import { Close, Tick } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { useWhole } from '../amount/rows.tsx'
import { useMoney, useNow } from '../bindings.tsx'
import { useShows } from '../frame.tsx'
import { brief, codeOf, Logo } from '../pieces.tsx'
import { recordOf } from '../pieces-more.tsx'
import { useCameOf, useTap } from '../swap/going.tsx'
import { fixSwap, whySwap } from '../swap/says.ts'
import type { Answer, PriceNow } from './price-now.ts'
import type { Theirs } from './theirs.tsx'
import type { Way } from './trade.tsx'

interface AfterOf {
  /** Missing while the coin's place is still being made. */
  a?: Action | undefined
  id?: string | undefined
  way: Way
  coin: string
  usd: (id: string) => number | undefined
  now: PriceNow
  /** What stood there when they slid. */
  first?: Answer | undefined
  onAgain: () => void
  onDone: () => void
  /** To hear when its price moves on. Missing where nobody can say what it costs. */
  onAlert: (() => void) | undefined
  /** On a phone it goes away, and what's on its way goes on. */
  onClose?: (() => void) | undefined
  /** Whose trade it was first. */
  theirs?: Theirs | undefined
}

/** How far the ring is after each step. The last bit is only filled by Stellar's own record. */
const [ADDS, CHECKS, SENDS, ALL] = [0.2, 0.42, 0.8, 1]
/** Making a place for a coin never takes longer. An older yes was to something else. */
const WAITS = 120_000

export function After(p: AfterOf) {
  const { a, way, coin, first } = p
  useShows(p.id)
  if (a?.what.kind === 'swap') return <Going {...p} a={a} what={a.what} />
  return <Adding {...{ way, coin, first }} />
}

function Adding({ way, coin, first }: Pick<AfterOf, 'way' | 'coin' | 'first'>) {
  const online = useOnline()
  useFirst()
  const [much, paid] = first ? [first.gets, first.gives] : [0n, 0n]
  return (
    <End
      coin={coin}
      done={ADDS}
      title={way === 'buy' ? t`Buying ${say(much, coin)}` : t`Selling ${say(paid, coin)}`}
      says={t`Making a place for ${codeOf(coin)} in your wallet. About 30 seconds, so keep this page open.`}
    >
      {!online && <p className="or-step">{ON_ITS_WAY.offline.title}</p>}
    </End>
  )
}

function Going({
  a,
  what: w,
  way,
  coin,
  usd,
  now: price,
  onAgain,
  onDone,
  onAlert,
  onClose,
  theirs: copied,
}: AfterOf & { a: Action; what: Swap }) {
  const online = useOnline()
  const { price: written } = useMoney()
  const whole = useWhole()
  const now = useNow(500)
  const { gave, got, unread } = useCameOf(a, w)
  const over = a.state === 'done'
  const buys = way === 'buy'
  useTap(over)
  const took = useTook(a, over)
  const gets = BigInt(got ?? (over ? w.least : w.gets))
  const gives = toUnits(gave.amount)
  const [ours, theirs] = buys ? [gets, gives] : [gives, gets]
  // What it was paid with is in the action. The tray may be on another coin by now: this one can be all spent.
  const other = buys ? w.coin.id : w.into.id
  const cash = usd(other)
  const worth = (units: bigint) => (Number(units) / 1e7) * (cash ?? 0)
  const paid = cash === 1 ? whole(worth(theirs)) : say(theirs, other)
  const each = cash && ours ? worth(theirs) / (Number(ours) / 1e7) : undefined

  if (a.state === 'failed') {
    const why = whyFailed(a)
    const next = price.answer
    const its = next && cash
    const each =
      its &&
      (buys ? worth(next.gives) / (Number(next.gets) / 1e7) : worth(next.gets) / (Number(next.gives) / 1e7))
    if (why === 'price-moved')
      return (
        <End
          coin={coin}
          title={WHY[why]}
          says={[
            each
              ? buys
                ? t`It’s ${written(each)} now, so nothing was bought.`
                : t`It’s ${written(each)} now, so nothing was sold.`
              : buys
                ? t`So nothing was bought.`
                : t`So nothing was sold.`,
            needsLastLook(a) ? t`Your money hasn’t moved.` : t`Your money didn’t move.`,
          ].join(' ')}
        >
          <div className="or-two">
            <Button quiet onClick={onDone}>{t`Not now`}</Button>
            <Button busy={price.asking} onClick={onAgain}>
              {each ? t`Try at ${written(each)}` : t`Try again`}
            </Button>
          </div>
        </End>
      )
    return (
      <End
        coin={coin}
        title={needsLastLook(a) ? ON_ITS_WAY.unsent.title : t`Didn’t go through`}
        says={[
          `${whySwap(a.no ?? { code: why })}.`,
          needsLastLook(a) ? t`Your money hasn’t moved.` : t`Your money didn’t move.`,
          a.no && fixSwap(a.no),
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="or-two">
          <Button quiet onClick={onDone}>{t`Not now`}</Button>
          <Button onClick={onAgain}>{t`Try again`}</Button>
        </div>
      </End>
    )
  }
  if (over)
    return (
      <End
        coin={coin}
        done={ALL}
        good
        title={buys ? t`You bought ${say(ours, coin)}` : t`You sold ${say(ours, coin)}`}
        says={
          unread
            ? t`Reading what you gave and got from Stellar.`
            : copied
              ? took
                ? t`Copied from ${copied.name}, in ${took} seconds`
                : t`Copied from ${copied.name}`
              : took
                ? t`for ${paid}, in ${took} seconds`
                : t`for ${paid}`
        }
      >
        <dl className="or-lines">
          <div>
            <dt>{t`Price`}</dt>
            <dd>{each && !unread ? t`${written(each)} each` : '—'}</dd>
          </div>
          {a.end?.hash && (
            <div>
              <dt>{t`Public record`}</dt>
              <dd>
                <a href={recordOf(a.network, a.end.hash)} target="_blank" rel="noreferrer">
                  {t`See it on Stellar`}
                </a>
              </dd>
            </div>
          )}
        </dl>
        <div className="or-two">
          {onAlert && <Button quiet onClick={onAlert}>{t`Set an alert`}</Button>}
          <Button onClick={onDone}>{t`Done`}</Button>
        </div>
      </End>
    )
  const seen = look(a, now, online)
  const { title, note } = ON_ITS_WAY[seen]
  const waits = ['offline', 'unsent', 'still'].includes(seen)
  return (
    <End
      coin={coin}
      done={a.sent ? SENDS : CHECKS}
      title={waits ? title : buys ? t`Buying ${say(ours, coin)}` : t`Selling ${say(ours, coin)}`}
      says={waits || seen === 'away' ? (note ?? '') : t`for ${paid}`}
      onClose={onClose}
    >
      {!waits && (
        <p className="or-step" key={`${!!a.sent}${seen}`}>
          {seen === 'slow' ? t`Taking longer than usual` : a.sent ? t`Sending` : t`Checking it on Stellar`}
        </p>
      )}
    </End>
  )
}

/** The coin, with a ring that fills while it's on its way. */
export function End({
  coin,
  logo,
  done,
  good,
  title,
  says,
  onClose,
  children,
}: {
  coin?: string
  /** Something else than a coin of theirs. */
  logo?: ReactNode
  done?: number
  good?: boolean
  title: string
  says: string
  onClose?: (() => void) | undefined
  children?: ReactNode
}) {
  return (
    <div className="or or-end" role="status">
      {onClose && (
        <button type="button" className="or-shut" aria-label={t`Close`} onClick={onClose}>
          <Close size={20} />
        </button>
      )}
      <span className="or-face">
        {logo ?? (coin && <Logo id={coin} code={codeOf(coin)} />)}
        {done !== undefined && !good && (
          <svg viewBox="0 0 70 70" aria-hidden="true" style={{ '--done': done } as CSSProperties}>
            <circle cx="35" cy="35" r="33" />
            <circle cx="35" cy="35" r="33" pathLength="1" />
          </svg>
        )}
        {good && (
          <i>
            <Tick size={14} />
          </i>
        )}
      </span>
      <h3>{title}</h3>
      <p>{says}</p>
      {children}
    </div>
  )
}

/** When they said yes to something whose coin needs a place in the wallet first. */
let yes = 0
/** For the wait before it: what comes after it counts its seconds from there. */
export function useFirst() {
  useEffect(() => {
    yes = Date.now()
  }, [])
}

/** Seconds from their yes to Stellar's record. Only when they were here to see it land. */
export function useTook(a: Action, over: boolean): string | undefined {
  const [was] = useState(over)
  const [from] = useState(() => (a.at > yes && a.at - yes < WAITS ? yes : a.at))
  const [ms, setMs] = useState<number>()
  useEffect(() => {
    yes = 0
  }, [])
  useEffect(() => {
    if (over && !was) setMs(Date.now() - from)
  }, [over, was, from])
  if (!ms) return undefined
  return new Intl.NumberFormat(locale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(
    ms / 1_000,
  )
}
const say = (units: bigint, id: string) => ltr(`${brief(fromUnits(units))}\u00a0${codeOf(id)}`)

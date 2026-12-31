/**
 * Buying and selling, in the coin's own page: the foot of a phone grows into it, and on a computer it stands beside the
 * graph. Dollars pay and dollars come, unless they have none, and what's on it when they slide is what's signed.
 */
import { t } from '@lingui/core/macro'
import { USDC } from '@stillmine/core/config'
import { thingOf } from '@stillmine/core/market'
import { fromUnits } from '@stillmine/core/money'
import { holdings } from '@stillmine/core/read/holdings'
import { ltr, percent } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useOnline } from '../../data.tsx'
import { Caret } from '../../icons/bold.tsx'
import { Close } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { Amount, type Purse, useWhole } from '../amount/rows.tsx'
import {
  filled,
  first,
  type Ground,
  isOver,
  MONEY,
  moved,
  type Sum,
  saysOf,
  unitsOf,
  worthOf,
} from '../amount/sum.ts'
import { useHome, useMarket, useMoney, useSaved, useWallet } from '../bindings.tsx'
import { brief, codeOf, Logo } from '../pieces.tsx'
import { fixSwap, whySwap } from '../swap/says.ts'
import { Slide } from '../swap/slide.tsx'
import { After } from './after.tsx'
import { type PriceNow, usePriceNow } from './price-now.ts'
import type { Subject } from './subject.ts'
import { COPIES_COIN, LimitRow, NowRow, type Theirs } from './theirs.tsx'
import './trade.css'

export type Way = 'buy' | 'sell'
/** What the quick amounts are: dollars to buy with, hundredths of what they have to sell. */
const [DOLLARS, PARTS, COPIES] = [
  [10, 25, 50],
  [25, 50, 75],
  [10, 50, 100],
]
/** Prices tick all the time. While somebody reads an amount, what it's worked out from holds still this long. */
const HOLDS = 60_000
const AWAY = 60_000
/** So far from the market it's said, and from the second on in red. */
const [SAID, BAD] = [0.01, 0.1]

export interface TradeOf {
  of: Subject
  name: string
  /** The coin on this network. */
  coin: string
  way: Way
  onWay: (way: Way) => void
  /** On a phone it goes away again. */
  onClose?: (() => void) | undefined
  /** The last one they slid for. It's on its way to Stellar, and closing this changes nothing. */
  made: string | undefined
  onMade: (id?: string) => void
  /** Whether it can't be closed now. */
  holds: RefObject<boolean>
  onReal?: (() => void) | undefined
  onAlert: (() => void) | undefined
  /** They do what somebody else did, so theirs is held against it. */
  theirs?: Theirs | undefined
  /** Whoever they copied has sold, so a sale begins with everything. */
  follows?: boolean | undefined
}

export function Trade(p: TradeOf) {
  const { of: subject, name, coin, way, theirs } = p
  const { it, copies, priced } = subject
  const { network } = useSaved()
  const { actions } = useWallet()
  const online = useOnline()
  const { data: home } = useHome()
  const { data: market } = useMarket()
  const { currency, rate, parts, money, price } = useMoney()
  const whole = useWhole()
  const [here, go] = useLocation()
  const [pick, setPick] = useState<string>()
  const [sum, setSum] = useState<Sum>()
  const [list, setList] = useState(false)
  const [sure, setSure] = useState(false)
  const [moves, setMoves] = useState(COPIES_COIN)
  const { made, onMade: setMade } = p
  const buys = way === 'buy'
  const [away, near] = useAway(!p.onClose)
  const dollar = USDC[network]
  const code = codeOf(coin)

  /* ---- Both coins ---- */
  const has = home ? holdings(home, actions) : []
  const usdNow = (id: string) =>
    id === dollar
      ? 1
      : id === coin
        ? priced
          ? it.usd
          : undefined
        : (thingOf(market?.things ?? [], id)?.usd ?? home?.prices[id]?.usd)
  const lumens = useHeld(usdNow('native'))
  const its = useHeld(usdNow(coin))
  const usd = (id: string) => (id === 'native' ? lumens : id === coin ? its : usdNow(id))
  const purse = (id: string): Purse => ({
    ...{ id, name: id === 'native' ? 'Lumens' : 'USD Coin', usd: usd(id) },
    units: has.find((h) => h.id === id)?.free ?? 0n,
  })
  const purses = [dollar, 'native'].filter((id) => id !== coin).map(purse)
  const worth = (one?: Purse) => (Number(one?.units ?? 0n) / 1e7) * (one?.usd ?? 0)
  const [likely, spare] = purses
  const other =
    purses.find((c) => c.id === pick) ??
    (buys && worth(likely) < 1 && worth(spare) > worth(likely) ? spare : likely) ??
    purse(dollar)
  const mine = purse(coin)
  const digits = placesOf(parts(0).format)
  const groundOf = (buying: boolean, against: Purse): Ground => ({
    from: buying ? { ...against, free: against.units } : { ...mine, free: mine.units },
    // Dollars are typed as dollars, so there's nothing to turn round when they're what's sold.
    other:
      coin !== dollar
        ? { id: coin, usd: usd(coin) }
        : buying
          ? { id: against.id, usd: against.usd }
          : undefined,
    ...{ rate, places: digits },
    quick: buying ? { dollars: (theirs ? COPIES : DOLLARS) as number[] } : { parts: PARTS as number[] },
  })
  const ground = groundOf(buys, other)
  // The other way, or another coin: what they typed keeps its worth.
  const [was, setWas] = useState({ way, other: other.id })
  if (was.way !== way || was.other !== other.id) {
    const before = groundOf(was.way === 'buy', purses.find((c) => c.id === was.other) ?? other)
    setWas({ way, other: other.id })
    if (sum) setSum(moved(sum, before, ground, dollar))
  }
  const s = sum ?? first(ground, dollar, !buys && p.follows)
  const says = saysOf(s, ground)
  const [give, get] = buys ? [other.id, coin] : [coin, other.id]
  const empty = buys && !!home && purses.every((c) => c.units === 0n)

  /* ---- The price ---- */
  const a = actions.find((x) => x.id === made)
  const roughly = isOver(s, ground)
  const now = usePriceNow(
    {
      ...{ give, get, ...says, free: ground.from.free, held: has.some((h) => h.id === get) },
      ...{ only: empty || !home || roughly, rests: away || (!!made && a?.state !== 'failed') },
      ...(theirs && { moves }),
    },
    setMade,
  )
  const { answer } = now
  p.holds.current = now.busy
  const over = !empty && !!home && isOver(s, ground, says.gets === undefined ? undefined : answer?.gives)

  if (copies && buys && !sure)
    return (
      <div className="or or-end">
        <span className="or-face cp-fake">
          <Logo id={coin} code={code} />
        </span>
        <h3>{t`This isn’t the ${it.code} people know`}</h3>
        <p>
          {t`It’s made by ${it.by ?? short(coin.split(':')[1] ?? '')}, not by ${copies.by ?? ''}. Anybody can use a name on Stellar.`}
        </p>
        <div className="or-two">
          <Button quiet onClick={() => setSure(true)}>{t`Buy anyway`}</Button>
          <Button onClick={p.onReal}>{t`Open the real one`}</Button>
        </div>
      </div>
    )
  if (made || now.adding)
    return (
      <After
        {...{ a, id: made, way, coin, usd, now, theirs }}
        first={answer}
        onAgain={() => setMade(undefined)}
        onClose={p.onClose}
        onAlert={p.onAlert && (() => [setMade(undefined), setSum(undefined), p.onAlert?.()])}
        onDone={() => [setMade(undefined), setSum(undefined), p.onClose?.()]}
      />
    )

  /* ---- What it says ---- */
  const say = (units: bigint, id: string, up = false) => {
    if (id === dollar && currency === 'USD') return money(cents(units, up))
    return ltr(`${brief(fromUnits(up ? upTo(units) : units))}\u00a0${codeOf(id)}`)
  }
  const ratio = now.each ?? marketRate(usd(give), usd(get))
  const guess = {
    gives:
      answer?.gives ??
      says.gives ??
      (says.gets && ratio ? unitsOf(Number(says.gets) / 1e7 / ratio) : undefined),
    gets:
      answer?.gets ??
      says.gets ??
      (says.gives && ratio ? unitsOf((Number(says.gives) / 1e7) * ratio) : undefined),
  }
  const same = sameOf()
  /** The same amount in the other unit: the coin's own count, or what leaves or comes for it in money. */
  function sameOf() {
    if (!ground.other) return says.gives ? { text: say2(says.gives, give), about: false } : undefined
    if (s.unit === MONEY) {
      const units = ground.other.id === give ? guess.gives : ground.other.id === get ? guess.gets : undefined
      if (!units) return undefined
      return { text: say2(units, ground.other.id), real: Number(units) / 1e7, about: true }
    }
    const [units, id] = buys ? [guess.gives, give] : [guess.gets, get]
    const each = usd(id)
    const dollars = units && each ? (Number(units) / 1e7) * each : (worthOf(s, ground) ?? 0) / (rate || 1)
    return dollars ? { text: money(dollars), real: dollars * rate, about: true } : undefined
  }
  function say2(units: bigint, id: string) {
    return ltr(`${brief(fromUnits(units))} ${codeOf(id)}`)
  }
  const each =
    answer && usd(give) && buys ? (Number(answer.gives) * (usd(give) ?? 0)) / Number(answer.gets) : usd(coin)
  const exactly = says.gets !== undefined
  const none = !says.gives && !says.gets
  const why = !online
    ? t`No connection`
    : none
      ? t`Type an amount`
      : over
        ? t`You have ${s.unit === give || !usd(give) ? say2(ground.from.free, give) : whole((Number(ground.from.free) / 1e7) * (usd(give) ?? 0))}`
        : now.none
          ? buys
            ? t`Nobody is selling it now`
            : t`Nobody is buying it now`
          : now.no
            ? whySwap(now.no)
            : now.away
              ? answer
                ? t`Couldn’t check this coin`
                : t`No price yet`
              : now.tooMuch
                ? t`Too much at this price`
                : undefined
  const slides = theirs ? t`Slide to buy ${code}` : buys ? t`Slide to buy` : t`Slide to sell`
  /** The worst price that's still taken: what leaves at most for the least that comes. */
  const [out, back] = answer
    ? exactly
      ? [answer.limit, answer.gets]
      : [answer.gives, answer.limit]
    : [0n, 0n]
  const limit = back && usd(give) ? (Number(out) * (usd(give) ?? 0)) / Number(back) : undefined
  const choices = purses.length > 1
  return (
    // Nothing here is pressed by this. It only says that somebody is near.
    // biome-ignore lint/a11y/noStaticElementInteractions: said above
    <div className="or" data-way={way} onPointerMove={near} onPointerDown={near} onKeyDown={near}>
      <div className="or-top">
        {theirs ? (
          <h3>{t`Copy ${theirs.name}`}</h3>
        ) : mine.units > 0n || !buys ? (
          <Sides way={way} onWay={(to) => [setList(false), p.onWay(to)]} />
        ) : (
          <h3>{t`Buy ${name}`}</h3>
        )}
        {p.onClose && (
          <button
            type="button"
            className="or-shut"
            aria-label={t`Close`}
            disabled={now.busy}
            onClick={p.onClose}
          >
            <Close size={20} />
          </button>
        )}
      </div>
      <Amount
        {...{ of: s, ground, onSum: setSum, same, over, empty, list, onList: setList }}
        coins={purses}
        now={other.id}
        asks={buys ? t`Pay with` : t`Get`}
        fixed={!buys}
        onCoin={(id) => [setPick(id), setList(false)]}
      />
      {!list && (
        <>
          <dl className="or-lines">
            {theirs ? (
              <>
                <NowRow usd={each} from={theirs.from} buys than />
                <LimitRow {...{ usd: limit, moves, onMoves: setMoves }} buys />
              </>
            ) : (
              <>
                <Row name={buys ? t`Price` : t`You get`}>
                  {buys ? (
                    each ? (
                      t`${price(each)} each`
                    ) : (
                      '—'
                    )
                  ) : (
                    <>
                      {(get !== dollar || currency !== 'USD') &&
                        guess.gets &&
                        t`about ${brief(fromUnits(guess.gets))}`}
                      <button
                        type="button"
                        className="or-gets"
                        disabled={!choices}
                        aria-label={choices ? t`Get ${codeOf(get)}. Change it` : codeOf(get)}
                        onClick={() => setList(true)}
                      >
                        <Logo id={get} code={codeOf(get)} />
                        {codeOf(get)}
                        {choices && <Caret size={13} />}
                      </button>
                    </>
                  )}
                </Row>
                <Row name={exactly ? t`At most` : t`At least`}>
                  {answer
                    ? t`${say(answer.limit, exactly ? give : get, exactly)}, or nothing happens`
                    : now.asking
                      ? t`asking Stellar`
                      : '—'}
                </Row>
              </>
            )}
            <Third
              {...{ now, buys }}
              calm={!!theirs}
              say={(units) =>
                usd(give) ? whole((Number(units) / 1e7) * (usd(give) ?? 0)) : say2(units, give)
              }
              isMuch={(units) => !usd(give) || (Number(units) / 1e7) * (usd(give) ?? 0) >= 0.01}
              onUse={(units) => setSum(filled(s, units, ground))}
            />
          </dl>
          {(now.problem || now.fraud) && (
            <p className="or-wrong" role="alert">
              {now.problem ?? now.fraud}
            </p>
          )}
          {empty ? (
            <Button onClick={() => go('/add', { state: { from: here } })}>
              {buys ? t`Add money to buy` : t`Add money`}
            </Button>
          ) : now.no?.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : (
            <Slide
              says={now.busy ? t`Waiting for your passkey` : (why ?? slides)}
              busy={now.busy}
              asks
              off={!now.may}
              why={!!why}
              tone={buys ? 'in' : 'out'}
              onYes={() => [setPick(other.id), void now.press()]}
            />
          )}
        </>
      )}
    </div>
  )
}

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
)
/** The fee, or whatever matters more: what's wrong with this price, with a press that puts it right. */
function Third({
  now,
  buys,
  calm,
  say,
  isMuch,
  onUse,
}: {
  now: PriceNow
  buys: boolean
  /** Nothing is said when nothing is wrong. */
  calm: boolean
  say: (units: bigint) => string
  /** Worth a cent at least. */
  isMuch: (units: bigint) => boolean
  onUse: (units: bigint) => void
}) {
  const { good, lost } = now
  if (now.away)
    return (
      <Row name={t`Stellar didn’t answer`}>
        <button type="button" disabled={now.retries} onClick={now.again}>{t`Ask again`}</button>
      </Row>
    )
  if (now.no && !now.none && fixSwap(now.no)) return <Row name={t`What to do`}>{fixSwap(now.no)}</Row>
  const units = good && tidy(good)
  if (units && isMuch(units)) {
    return (
      <Row name={t`There’s about ${say(units)} at this price`}>
        <button type="button" onClick={() => onUse(units)}>{t`Use ${say(units)}`}</button>
      </Row>
    )
  }
  if (lost.lost >= SAID) {
    // Where a pool's price has nothing to do with the market, it's only held against itself.
    const own = !now.fair || lost.own >= lost.lost * 0.9
    const by = percent(buys ? lost.lost / (1 - lost.lost) : lost.lost)
    return (
      <Row name={t`Price`}>
        <span data-bad={lost.lost >= BAD || undefined}>
          {own
            ? t`${percent(lost.lost)} worse for this much`
            : buys
              ? t`${by} above the market`
              : t`${by} below the market`}
        </span>
      </Row>
    )
  }
  if (now.freezes) return <Row name={t`Its maker can`}>{t`Freeze it or take it back`}</Row>
  return calm ? null : <Row name={t`Network fee`}>{t`On us`}</Row>
}

const WAYS: [Way, () => string][] = [
  ['buy', () => t`Buy`],
  ['sell', () => t`Sell`],
]
function Sides({ way, onWay }: { way: Way; onWay: (way: Way) => void }) {
  return (
    <fieldset className="or-sides" data-way={way}>
      <i aria-hidden="true" />
      {WAYS.map(([is, name]) => (
        <button key={is} type="button" aria-pressed={is === way} onClick={() => is !== way && onWay(is)}>
          {name()}
        </button>
      ))}
    </fieldset>
  )
}

/** On a computer it's always open. With nobody near it for a while nothing is asked, until somebody is. */
export function useAway(stands: boolean) {
  const [away, setAway] = useState(false)
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined)
  const near = useCallback(() => {
    clearTimeout(wait.current)
    setAway(false)
    if (stands) wait.current = setTimeout(() => setAway(true), AWAY)
  }, [stands])
  useEffect(() => {
    near()
    return () => clearTimeout(wait.current)
  }, [near])
  return [away, near] as const
}
/** A price as it was at most a minute ago, so an amount doesn't change under somebody's eyes. */
export function useHeld(usd?: number) {
  const is = useRef({ usd, at: 0 })
  if (is.current.usd === undefined || Date.now() - is.current.at > HOLDS) is.current = { usd, at: Date.now() }
  return is.current.usd
}
const placesOf = (format: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat('en-US', format).resolvedOptions().maximumFractionDigits ?? 2
const marketRate = (give?: number, get?: number) => (give && get ? give / get : undefined)
/** What they may lose is rounded up, and what they're promised down. */
const cents = (units: bigint, up: boolean) => {
  const n = Number(units) / 1e5
  return (up ? Math.ceil(n - 1e-6) : Math.floor(n + 1e-6)) / 100
}
const upTo = (units: bigint) => ((units + 99_999n) / 100_000n) * 100_000n
/** Two digits are enough to say how much there is, and they're rounded down. */
const tidy = (units: bigint) => {
  const step = 10n ** BigInt(Math.max(0, `${units}`.length - 2))
  return (units / step) * step
}

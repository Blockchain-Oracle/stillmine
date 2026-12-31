/**
 * Putting money on a side. A phone's foot grows into it, and on a computer it's always open. It says what they get when
 * the price goes up and when it goes down, with everything they already have in that round.
 */
import { t } from '@lingui/core/macro'
import { ROUND, USDC } from '@stillmine/core/config'
import { isRunning } from '@stillmine/core/flow'
import { thingOf as listedOf } from '@stillmine/core/market'
import { fromUnits } from '@stillmine/core/money'
import { holdings } from '@stillmine/core/read/holdings'
import {
  gets,
  isAlone,
  other,
  type Round,
  roundName,
  type Side,
  type Sides,
} from '@stillmine/core/rounds/check'
import { ltr } from '@stillmine/core/say'
import { type RefObject, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Down, Up } from '../../icons/bold.tsx'
import { Close } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { Amount, type Purse } from '../amount/rows.tsx'
import {
  type Ground,
  isOver,
  MONEY,
  mostOf,
  moved,
  press,
  type Sum,
  saysOf,
  unitsOf,
  worthOf,
} from '../amount/sum.ts'
import { useHome, useMarket, useMoney, useSaved, useWallet } from '../bindings.tsx'
import { useAway, useHeld } from '../market/trade.tsx'
import { brief, codeOf } from '../pieces.tsx'
import { whySwap } from '../swap/says.ts'
import { Slide } from '../swap/slide.tsx'
import { useRound, useStopped } from './asks.ts'
import { roundAt } from './at.ts'
import { After } from './bet-after.tsx'
import { useBetNow } from './bet-now.ts'
import { most, type Slip, slipKey, usdOf } from './slips.ts'
import { nameOf, SIDE } from './words.ts'
import { useSums } from './written.ts'
import '../market/trade.css'

const DOLLARS = [5, 20, 50]
/** The exchange may take a little more than the market says, so this much of a coin counts as all of it, in hundredths. */
const [NEARLY, SPARE] = [98n, 1.02]

export interface BetOf {
  /** The round it's for: whichever takes bets, or the one that's being joined. */
  round: Round
  side: Side
  onSide: (side: Side) => void
  /** On a phone it goes away again. */
  onClose?: (() => void) | undefined
  slips: readonly Slip[]
  /** The one that's on its way. Closing this doesn't stop it. */
  made: string | undefined
  onMade: (id: string | undefined) => void
  /** Whether it can't be closed now. */
  holds: RefObject<boolean>
  /** They said yes, so the page stays with this round. */
  onYes: () => void
  /** Whichever takes bets now, instead of the one that closed. */
  onNext: () => void
  /** It's in, and here's where its ticket stood. */
  onIn: (key: string, from: DOMRect | undefined) => void
}

/** What they have in one round. */
export function stakeIn(slips: readonly Slip[], round: Round): Sides {
  const has = { up: 0n, down: 0n }
  for (const x of slips) if (x.is === 'in' && roundName(x.round) === roundName(round)) has[x.side] += x.put
  return has
}

export function BetTray(p: BetOf) {
  const { round, side, made, onMade } = p
  const { network } = useSaved()
  const { actions } = useWallet()
  const { online } = useAround()
  const { data: home } = useHome()
  const { data: market } = useMarket()
  const { rate, parts, money } = useMoney()
  const sums = useSums()
  const { whole } = sums
  const [, go] = useLocation()
  const [pick, setPick] = useState<string>()
  const [sum, setSum] = useState<Sum>()
  const [list, setList] = useState(false)
  const [late, setLate] = useState(false)
  const [away, near] = useAway(!p.onClose)
  const is = useRound(round)
  const stopped = useStopped(round.coin) !== undefined
  const dollar = USDC[network]

  /* ---- What they pay with ---- */
  const has = home ? holdings(home, actions) : []
  const lumens = useHeld(listedOf(market?.things ?? [], 'native')?.usd ?? home?.prices.native?.usd)
  const purse = (id: string): Purse => ({
    ...{ id, name: id === dollar ? 'USD Coin' : 'Lumens', usd: id === dollar ? 1 : lumens },
    units: has.find((h) => h.id === id)?.free ?? 0n,
  })
  const purses = [dollar, 'native'].map(purse)
  const [dollars, spare] = purses as [Purse, Purse]
  const worth = (c: Purse) => usdOf(c.units) * (c.usd ?? 0)
  const pays =
    purses.find((c) => c.id === pick) ??
    (worth(dollars) < 1 && worth(spare) > worth(dollars) ? spare : dollars)
  const groundOf = (c: Purse): Ground => ({
    from: { ...c, free: c.id === dollar ? c.units : (c.units * NEARLY) / 100n },
    // Dollars are what's put in, so there's nothing to turn round when they're what's paid with.
    other: c.id === dollar ? undefined : { id: c.id, usd: c.usd },
    ...{ rate, places: digitsOf(parts(0).format), quick: { dollars: DOLLARS } },
  })
  const ground = groundOf(pays)
  // Another coin pays: dollars stay the same dollars.
  const [was, setWas] = useState(pays.id)
  if (was !== pays.id) {
    setWas(pays.id)
    const before = groundOf(purses.find((c) => c.id === was) ?? pays)
    if (sum?.part === 'max') setSum(press({ text: '', unit: MONEY }, 'max', ground))
    else if (sum && sum.unit !== MONEY) setSum(moved(sum, before, ground, dollar))
  }
  /** Less than the least there is to bet, in any coin. They can still look at every amount. */
  const empty = !!home && purses.every((c) => c.units === 0n || (!!c.usd && unitsOf(worth(c)) < ROUND.least))
  const s = sum ?? begins(ground, empty)
  const { gives } = saysOf(s, ground)
  const usd = (worthOf(s, ground) ?? 0) / (rate || 1)
  const typed = s.unit === MONEY && s.part !== 'max'
  const puts =
    pays.id === dollar ? (gives ?? 0n) : typed ? unitsOf(usd) : (unitsOf(usd) / 100_000n) * 100_000n

  /* ---- As things stand ---- */
  const stake = stakeIn(p.slips, round)
  const a = actions.find((x) => x.id === made)
  const over = !empty && !!home && isOver(s, ground)
  const about = unitsOf((usdOf(puts) / (pays.usd || 1)) * SPARE)
  const now = useBetNow(
    {
      ...{ round, side, coin: pays.id, dollars: pays.id === dollar, puts },
      ...{ free: pays.units, about: least(about, pays.units) },
      ...{ held: has.some((h) => h.id === dollar), only: empty || !home || over },
      rests: away || stopped || (!!made && a?.state !== 'failed') || late,
    },
    { made: onMade, late: () => setLate(true) },
  )
  p.holds.current = now.busy
  const key = slipKey(round, side)

  if (made || now.adding || late)
    return (
      <After
        {...{ a, round, side, puts, late }}
        slip={p.slips.find((x) => x.key === key)}
        wide={!p.onClose}
        onAgain={() => onMade(undefined)}
        onNext={() => [setLate(false), onMade(undefined), p.onNext()]}
        onDone={(from) => {
          const isIn = a?.state === 'done'
          setLate(false)
          onMade(undefined)
          if (isIn) p.onIn(key, from)
          else p.onClose?.()
        }}
        onClose={p.onClose}
      />
    )

  /* ---- What it says ---- */
  const total = stake.up + stake.down + puts
  const pot = most(is, stake)
  const then = { ...pot, [side]: pot[side] + puts }
  const alone = isAlone(then)
  const mine = { ...stake, [side]: stake[side] + puts }
  /** What each way brings, for everything they'd have in it. */
  const brings = (way: Side) => {
    if (alone) return t`you get your ${whole(usdOf(total))} back`
    if (!mine[way]) return t`you lose ${whole(usdOf(total))}`
    if (!puts) return t`you get ${whole(0)}`
    const comes = usdOf(gets(then, mine[way], way))
    return t`you get about ${comes < 10 ? money(comes) : sums.brings(comes, true)}`
  }
  const name = nameOf(round.coin)
  const goes = { up: t`If ${name} goes up`, down: t`If ${name} goes down` }
  const limit = ROUND.most[network]
  const reach =
    s.unit === MONEY || !pays.usd
      ? whole(mostOf(ground) / (rate || 1))
      : ltr(`${brief(fromUnits(ground.from.free))} ${codeOf(pays.id)}`)
  const why = !online
    ? t`No connection`
    : stopped
      ? t`No price right now`
      : !puts
        ? t`Type an amount`
        : over
          ? pays.id === dollar
            ? t`You have ${reach}`
            : t`Up to ${reach}`
          : puts < ROUND.least
            ? t`At least ${whole(1)}`
            : total > limit
              ? t`At most ${whole(usdOf(limit))} in one round`
              : now.no
                ? whySwap(now.no)
                : now.away
                  ? t`Stellar didn’t answer`
                  : undefined
  const costs = now.costs ? BigInt(now.costs) : gives
  const same =
    s.unit === MONEY
      ? costs && { text: ltr(`${brief(fromUnits(costs))} ${codeOf(pays.id)}`), about: pays.id !== dollar }
      : { text: whole(usdOf(puts)), real: usd * rate, about: false }
  const already = stake[side]
  return (
    // Nothing here is pressed by this. It only says that somebody is near.
    // biome-ignore lint/a11y/noStaticElementInteractions: said above
    <div className="or" onPointerMove={near} onPointerDown={near} onKeyDown={near}>
      {!p.onClose && <Waits stopped={stopped} />}
      <div className="or-top">
        <fieldset className="or-sides" data-way={side === 'up' ? 'buy' : 'sell'}>
          <i aria-hidden="true" />
          {(['up', 'down'] as const).map((to) => {
            const Icon = to === 'up' ? Up : Down
            return (
              <button
                key={to}
                type="button"
                aria-pressed={to === side}
                disabled={now.busy}
                onClick={() => [setList(false), p.onSide(to)]}
              >
                <span className="ud-way">
                  <Icon size={16} />
                  {SIDE[to]}
                </span>
              </button>
            )
          })}
        </fieldset>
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
        {...{ of: s, ground, onSum: setSum, same: same || undefined, over, empty, list, onList: setList }}
        coins={purses}
        now={pays.id}
        asks={t`Pay with`}
        fixed={false}
        nearly={pays.id !== dollar}
        onCoin={(id) => [setPick(id), setList(false)]}
      />
      {!list && (
        <>
          <dl className="or-lines">
            {[side, other(side)].map((way) => (
              <div key={way}>
                <dt>{goes[way]}</dt>
                <dd data-good={(way === side && !alone) || undefined}>{brings(way)}</dd>
              </div>
            ))}
          </dl>
          {now.problem && (
            <p className="or-wrong" role="alert">
              {now.problem}
            </p>
          )}
          {empty ? (
            <Button
              onClick={() => go('/add', { state: { from: roundAt(round) } })}
            >{t`Add money to bet`}</Button>
          ) : now.no?.code === 'renew' ? (
            <Button onClick={() => go('/protection')}>{t`Renew it`}</Button>
          ) : now.away && online ? (
            <Button quiet busy={now.retries} onClick={now.again}>{t`Ask Stellar again`}</Button>
          ) : (
            <Slide
              says={now.busy ? t`Waiting for your passkey` : (why ?? t`Slide to bet`)}
              busy={now.busy}
              asks
              off={!!why || !now.may}
              why={!!why}
              tone={side === 'up' ? 'in' : 'out'}
              onYes={() => [setPick(pays.id), p.onYes(), void now.press()]}
            />
          )}
          {!empty && (
            <p className="ud-know">
              {alone
                ? t`Nobody is on the other side yet`
                : already
                  ? t`With the ${whole(usdOf(already))} you already have on it`
                  : t`Once it’s in, it can’t be taken back`}
            </p>
          )}
        </>
      )}
    </div>
  )
}

/** Why Up and Down can't be used now. Nothing, while they can. */
export function Waits({ stopped }: { stopped: boolean }) {
  const { online } = useAround()
  if (online && !stopped) return null
  return (
    <p className="ud-waits" role="status">
      {online ? t`Betting waits until the price is back` : t`Up and Down come back with your connection`}
    </p>
  )
}

/** Whether what they slid for is still going, for a page that's asked to close it. */
export const goesOn = (actions: ReturnType<typeof useWallet>['actions'], id: string | undefined) =>
  actions.some((x) => x.id === id && isRunning(x))

const least = (a: bigint, b: bigint) => (a < b ? a : b)
/** It opens on the smallest, in their own money. When they have less than that, it's all of it. */
function begins(g: Ground, any: boolean): Sum {
  const none: Sum = { text: '', unit: MONEY }
  const smallest = press(none, 0, g)
  return !any && g.from.free > 0n && isOver(smallest, g) ? press(none, 'max', g) : smallest
}
const digitsOf = (format: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat('en-US', format).resolvedOptions().maximumFractionDigits ?? 2

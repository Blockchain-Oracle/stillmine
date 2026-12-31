/**
 * What somebody pays with when something of somebody else's has to go in: that coin itself, dollars, or Lumens. One
 * amount in their money, and from it what goes in and what it takes of the coin they picked.
 */
import { t } from '@lingui/core/macro'
import { USDC } from '@stillmine/core/config'
import { thingOf } from '@stillmine/core/market'
import { fromUnits } from '@stillmine/core/money'
import { holdings } from '@stillmine/core/read/holdings'
import { ltr } from '@stillmine/core/say'
import { useState } from 'react'
import { useHome, useMarket, useMoney, useSaved, useWallet } from '../bindings.tsx'
import { useHeld } from '../market/trade.tsx'
import { brief, codeOf } from '../pieces.tsx'
import { usdOf } from '../rounds/slips.ts'
import { type Purse, useWhole } from './rows.tsx'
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
} from './sum.ts'

/** The exchange may take a little more than the market says, so this much of a coin counts as all of it, in hundredths. */
const [NEARLY, SPARE] = [98n, 1.02]
const CENT = 100_000n
const smaller = (a: bigint, b: bigint) => (a < b ? a : b)

export interface Goes {
  /** The coin that has to go in, what it's called, and what one of it costs. */
  own: { id: string; name: string; usd: number | undefined }
  /** On the three buttons, in dollars. */
  quick: readonly number[]
  /** Less than so many dollars isn't taken, in units of one. */
  least: bigint
  /** An amount they came with. */
  said?: string | undefined
  /** No more than this goes in, in the coin itself: what they owe. */
  cap?: bigint | undefined
  /** So much of the coin itself stays in their wallet, for what comes after. */
  keeps?: bigint | undefined
}

export function useGoes({ own, quick, least, said, cap, keeps = 0n }: Goes) {
  const { network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { data: market } = useMarket()
  const { rate, parts } = useMoney()
  const whole = useWhole()
  const [pick, setPick] = useState<string>()
  const [sum, setSum] = useState<Sum | undefined>(() => (said ? { text: said, unit: MONEY } : undefined))
  const [list, setList] = useState(false)
  const circles = USDC[network]
  const one = own.usd || 1

  const has = home ? holdings(home, actions) : []
  const lumens = useHeld(thingOf(market?.things ?? [], 'native')?.usd ?? home?.prices.native?.usd)
  const purse = (id: string): Purse => ({
    id,
    name: id === own.id ? own.name : id === 'native' ? 'Lumens' : 'USD Coin',
    usd: id === own.id ? own.usd : id === 'native' ? lumens : 1,
    units: has.find((h) => h.id === id)?.free ?? 0n,
  })
  const worth = (c: Purse) => usdOf(c.units) * (c.usd ?? 0)
  // Somebody else's own dollars are only worth a line when they have some.
  const purses = [...new Set([own.id, circles, 'native'])]
    .map(purse)
    .filter((c) => c.id === circles || c.id === 'native' || c.units > 0n)
  const enough = (c: Purse) => unitsOf(worth(c)) >= least + keeps
  const pays =
    purses.find((c) => c.id === pick) ??
    purses.find(enough) ??
    purses.reduce((a, b) => (worth(b) > worth(a) ? b : a))
  /** So much of what goes in, in the coin that pays for it. */
  const inCoin = (c: Purse, much: bigint) =>
    c.id === own.id || !much ? much : unitsOf((usdOf(much) * one) / (c.usd || 1))
  /** All of what goes in at most, in the coin that pays for it. */
  const capIn = (c: Purse) => (cap === undefined ? undefined : inCoin(c, cap))
  const freeIn = (c: Purse) => {
    const its = c.id === own.id
    const free = (its ? c.units : (c.units * NEARLY) / 100n) - inCoin(c, keeps)
    return free > 0n ? free : 0n
  }
  const groundOf = (c: Purse): Ground => ({
    from: { ...c, free: smaller(freeIn(c), capIn(c) ?? freeIn(c)) },
    // Dollars are what's put in, so there's nothing to turn round when they're what's paid with.
    other: c.id === 'native' ? { id: c.id, usd: c.usd } : undefined,
    ...{ rate, places: digitsOf(parts(0).format), quick: { dollars: quick } },
  })
  const ground = groundOf(pays)
  // Another coin pays: dollars stay the same dollars.
  const [was, setWas] = useState(pays.id)
  if (was !== pays.id) {
    setWas(pays.id)
    const before = groundOf(purses.find((c) => c.id === was) ?? pays)
    if (sum?.part === 'max') setSum(press({ text: '', unit: MONEY }, 'max', ground))
    else if (sum && sum.unit !== MONEY) setSum(moved(sum, before, ground, circles))
  }
  /** Less than the least there is to put in, in any coin. They can still look at every amount. */
  const empty = !!home && !purses.some(enough)
  const s = sum ?? begins(ground, empty)
  const { gives } = saysOf(s, ground)
  const usd = (worthOf(s, ground) ?? 0) / (rate || 1)
  const typed = s.unit === MONEY && s.part !== 'max'
  /** They have enough for all of it, and asked for that. */
  const full = cap !== undefined && s.part === 'max' && freeIn(pays) >= (capIn(pays) ?? 0n)
  const into = unitsOf(usd / one)
  const rough = pays.id === own.id ? (gives ?? 0n) : typed ? into : (into / CENT) * CENT
  const puts = cap === undefined ? rough : full ? cap : smaller(rough, cap)
  const over = !empty && !!home && isOver(s, ground)
  const about = unitsOf(((usdOf(puts + keeps) * one) / (pays.usd || 1)) * SPARE)

  /** `costs`: what Stellar said it takes, once it has. */
  const rows = (costs?: string) => {
    const takes = costs ? BigInt(costs) : gives
    return {
      ...{
        of: s,
        ground,
        onSum: setSum,
        over,
        empty,
        list,
        onList: setList,
        nearly: pays.id !== own.id || keeps > 0n,
      },
      same:
        s.unit === MONEY
          ? takes
            ? { text: ltr(`${brief(fromUnits(takes))} ${codeOf(pays.id)}`), about: pays.id !== own.id }
            : undefined
          : { text: whole(usdOf(puts) * one), real: usd * rate, about: false },
      ...{ coins: purses, now: pays.id, asks: t`Pay with`, fixed: false },
      onCoin: (id: string) => [setPick(id), setList(false)],
    }
  }
  /** "$231.50", or in the coin when nobody knows what it's worth. */
  const reach =
    s.unit === MONEY || !pays.usd
      ? whole(mostOf(ground) / (rate || 1))
      : ltr(`${brief(fromUnits(ground.from.free))} ${codeOf(pays.id)}`)
  return {
    ...{ puts, rows, over, empty, list, full, ready: !!home },
    /** They asked for all of it, whether they have that much or not. */
    max: s.part === 'max',
    /** Another coin of theirs that could make up so many of the needed one. */
    helps: (units: bigint) => {
      const it = purses.find((c) => c.id !== own.id && worth(c) > usdOf(units) * one * SPARE + 0.05)
      return it && { id: it.id, code: codeOf(it.id), units: it.units }
    },
    /** What goes in, in dollars. */
    usd: usdOf(puts) * one,
    /** The coin that pays, all they have of it, and whether it's the one that has to go in. */
    pays: { id: pays.id, code: codeOf(pays.id), units: pays.units, own: pays.id === own.id },
    /** Whatever it paid with stays, once they've said yes. */
    stays: () => setPick(pays.id),
    /** Back to what they'd pay with anyway. */
    any: () => setPick(undefined),
    shut: () => setList(false),
    /** They have a place for the coin that goes in. */
    held: has.some((h) => h.id === own.id),
    about: smaller(about, pays.units),
    /** When they typed more: what they have, or how far they can go when another coin pays. */
    tops: pays.id === own.id && !keeps ? t`You have ${reach}` : t`Up to ${reach}`,
    key: `${pays.id} ${puts}${full ? ' all' : ''}`,
  }
}

/** It opens on the smallest, in their own money. When they have less than that, it's all of it. */
function begins(g: Ground, any: boolean): Sum {
  const none: Sum = { text: '', unit: MONEY }
  const smallest = press(none, 0, g)
  return !any && g.from.free > 0n && isOver(smallest, g) ? press(none, 'max', g) : smallest
}
export const digitsOf = (format: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat('en-US', format).resolvedOptions().maximumFractionDigits ?? 2

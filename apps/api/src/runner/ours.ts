/**
 * Our market on Testnet, kept at what coins cost on Mainnet. Everybody trades with it and nobody else evens it out, so once
 * a minute this looks at each pool: is the price right, is our money in it, and does it stand around today's price? What
 * isn't gets put right, one step a minute. All of it is read from Stellar, so nothing has to be remembered. Where all was
 * well, only the price is asked for in the next ten minutes: Stellar's public servers answer everybody.
 */
import { Operation } from '@stellar/stellar-sdk'
import { asset } from '@stillmine/core/chain'
import { BLEND_DOLLAR, MARKET, NOETHER_DOLLAR, OUR_POOLS, STAND_INS, USDC } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import { inOrder } from '@stillmine/core/swap'
import { log } from '../log.ts'
import { Acts } from './account.ts'
import { gifts } from './gifts.ts'
import type { RunnerKeys } from './keys.ts'
import { around, priceOf, tickOf, toReach } from './narrow.ts'
import { FEE, narrow } from './pools.ts'
import { refill } from './refill.ts'

const UNIT = 10_000_000
/** Other makers' dollars on Testnet. They're only given out by the thousand. */
const isGiven = (id: string) => id === NOETHER_DOLLAR || id === BLEND_DOLLAR
/** Dollars on each side of a pool. */
const sideOf = (id: string) => (isGiven(id) ? 2_500 : 10_000)
/** Money stands so far to both sides of the price: close by where a dollar is changed into another dollar. */
const reachOf = (id: string) => (isGiven(id) ? 0.02 : 0.05)
/** It moves along once the price has gone this part of the way out. */
const MOVES = 0.6
/** Further off than this it's put right. */
const OFF = 0.005
/** Dollars one step may trade at most, so a wrong price from outside can't empty a pool at once. */
const STEP = 4_000
/** Dollars that bring a price back to where our money begins, over a stretch where nothing stands. */
const NUDGE = 50
/** Milliseconds a pool is left alone while its price is right. */
const RESTS = 10 * 60_000

type Job = () => Promise<string | undefined>
interface Mine {
  ranges: { tick_lower: number; tick_upper: number }[]
}

const codeOf = (id: string) => (id === 'native' ? 'XLM' : (id.split(':')[0] ?? id))

export function ourMarket(market: Acts, keys: RunnerKeys, usd: (coin: string) => number | undefined) {
  const { stellar } = market
  const { network } = stellar
  const coins = new Acts(stellar, keys.coins)
  const dollar = USDC[network.id]
  const made: readonly string[] = STAND_INS.filter((id) => id.endsWith(coins.address))

  /** When each was last found with nothing to do. */
  const well = new Map<string, number>()
  const isResting = (what: string) => Date.now() - (well.get(what) ?? 0) < RESTS

  /** So much of it, or all there is. Made new where it's ours to make. */
  async function having(id: string, units: bigint): Promise<bigint> {
    const has = await market.has(id)
    if (has >= units) return units
    if (!made.includes(id)) return has
    const amount = fromUnits(units - has)
    await coins.do([Operation.payment({ destination: market.address, asset: asset(id), amount })])
    return units
  }

  /** What it did, if anything. */
  async function look(id: string, address: string): Promise<string | undefined> {
    // One dollar is one dollar, whoever made it.
    const each = isGiven(id) ? 1 : usd(id === 'native' ? id : (MARKET.same[id] ?? id))
    if (!each) return undefined
    /** So many dollars' worth, of the coin or of dollars. */
    const worth = (usd: number, of: string) => BigInt(Math.floor((usd / (of === id ? each : 1)) * UNIT))
    const pool = narrow(address)
    const pair = inOrder([id, dollar], network).map((c) => c.id)
    const isFirst = pair[0] === id
    /** What one unit of the pool's first coin should bring of its second. */
    const wants = isFirst ? each : 1 / each
    const slot = await market.ask<{ sqrt_price_x96: bigint }>(pool.now)
    const price = priceOf(BigInt(slot.sqrt_price_x96))
    const off = Math.abs(price / wants - 1)
    if (off <= OFF && isResting(id)) return undefined
    const [standing, mine, spacing] = await Promise.all([
      market.ask<bigint>(pool.standing),
      market.ask<Mine>(pool.mine(market.address)),
      market.ask<number>(pool.spacing),
    ])
    const [range] = mine.ranges
    const [low, high] = [range?.tick_lower ?? 0, range?.tick_upper ?? 0]
    const isInside = !!range && low < tickOf(wants) && tickOf(wants) < high

    if (off > OFF && (standing > 0n || isInside)) {
      const reach = toReach({ price, wants, liquidity: BigInt(standing), fee: FEE / 10_000 })
      const give = reach.first === isFirst ? id : dollar
      const [units, most] = [standing > 0n ? reach.units : worth(NUDGE, give), worth(STEP, give)]
      const has = await having(give, units < most ? units : most)
      if (has <= 0n) return undefined
      await market.call(pool.swap(market.address, reach.first, has, 0n))
      return `traded ${fromUnits(has)} ${codeOf(give)}, it was ${(off * 100).toFixed(2)}% off`
    }

    if (range) {
      if (Math.abs(tickOf(wants) - (low + high) / 2) < ((high - low) / 2) * MOVES) return undefined
      const { liquidity } = await market.ask<{ liquidity: bigint }>(pool.held(market.address, low, high))
      await market.call(pool.take(market.address, low, high, BigInt(liquidity)))
      return 'took its money out, to put it around the new price'
    }

    // Both sides have to be worth the same, or an empty pool refuses them. What's only given to us stays half with us, so
    // there's something to bring the price back with.
    let side = sideOf(id)
    for (const c of pair) {
      const has = await having(c, worth(side, c) * (isGiven(c) ? 2n : 1n))
      const most = Number(isGiven(c) ? has / 2n : has) / UNIT
      side = Math.min(side, most * (c === id ? each : 1))
    }
    const both = pair.map((c) => worth(side, c))
    if (both.some((units) => units <= 0n)) return undefined
    const { from, to } = around(standing > 0n ? price : wants, reachOf(id), spacing)
    await market.call(pool.put(market.address, from, to, both))
    return `put in ${both.map((units, i) => `${fromUnits(units)} ${codeOf(pair[i] ?? '')}`).join(' and ')}`
  }

  const gift = gifts(market, keys)
  const jobs: [string, Job][] = [
    ['money', async () => (isResting('money') ? undefined : refill(market))],
    ['gifts', async () => (Object.keys(OUR_POOLS[network.id] ?? {}).some(isGiven) ? gift() : undefined)],
  ]
  for (const [id, { pool }] of Object.entries(OUR_POOLS[network.id] ?? {}))
    jobs.push([id, () => look(id, pool)])

  /** One that fails is looked at again a minute later, and never holds up the others. Told how many went well. */
  return async (): Promise<number> => {
    let went = 0
    for (const [what, job] of jobs)
      try {
        const did = await job()
        if (did) log('our-market', { what: codeOf(what), did })
        if (did) well.delete(what)
        else if (!isResting(what)) well.set(what, Date.now())
        went++
      } catch (e) {
        log('our-market-late', { what: codeOf(what), why: String((e as Error)?.message ?? e).slice(0, 300) })
      }
    return went
  }
}

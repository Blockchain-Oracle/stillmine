/** Where our market's money comes from: Testnet gives Lumens to every new address, and somebody there pays dollars for them. */
import { OUR_POOLS, USDC } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import type { Acts } from './account.ts'
import { exchange } from './pools.ts'

const UNIT = 10_000_000n
/** It gets more when it has less than this beside what stands in the pools. */
const [DOLLARS, LUMENS] = [8_000n * UNIT, 60_000n * UNIT]
const SOLD = 30_000n * UNIT
/** Other people's pools for the two, as hex, and which of them is ours. */
const hexOf = (index: Uint8Array | string) =>
  Buffer.from(typeof index === 'string' ? index.split(',').map(Number) : index).toString('hex')

export async function poolsOf(
  who: Acts,
  pair: readonly string[],
): Promise<{ index: string; pool: string }[]> {
  const all = await who
    .ask<Record<string, string> | Map<Uint8Array, string>>(exchange(who.stellar.network).pools(pair))
    .catch(() => ({}))
  return (all instanceof Map ? [...all] : Object.entries(all)).map(([index, pool]) => ({
    index: hexOf(index),
    pool,
  }))
}

/** Sells to whoever pays the most for it right now, never to ourselves. Their prices are far off, and this evens them out. */
export async function sell(who: Acts, give: string, get: string, units: bigint, not?: string) {
  const ex = exchange(who.stellar.network)
  const offers = await Promise.all(
    (await poolsOf(who, [give, get]))
      .filter(({ pool }) => pool !== not)
      .map(async ({ index }) => ({
        index,
        brings: await who
          .ask<bigint>(ex.would({ coins: [give, get], index, give, get, units }))
          .catch(() => 0n),
      })),
  )
  const best = offers.sort((a, b) => (b.brings > a.brings ? 1 : -1))[0]
  if (!best?.brings) throw new Error(`Nobody buys ${give}`)
  const least = (best.brings * 97n) / 100n
  await who.call(ex.swap(who.address, { coins: [give, get], index: best.index, give, get, units, least }))
  return best.brings
}

/** What it did, if anything. */
export async function refill(market: Acts): Promise<string | undefined> {
  const dollar = USDC[market.stellar.network.id]
  if ((await market.has('native')) < LUMENS) return `collected ${await market.collect(10)} gifts of Lumens`
  if ((await market.has(dollar)) >= DOLLARS) return undefined
  const brings = await sell(
    market,
    'native',
    dollar,
    SOLD,
    OUR_POOLS[market.stellar.network.id]?.native?.pool,
  )
  return `sold ${fromUnits(SOLD)} XLM for ${fromUnits(brings)} dollars`
}

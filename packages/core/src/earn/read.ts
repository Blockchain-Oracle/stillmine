/** The pool and someone's money in it, from Stellar itself, without its library: Home counts it before that's loaded. */
import { LEND, type Network, type NetworkId } from '../config/index.ts'
import type { Plain } from '../read/plain.ts'
import { type Named, readRecords, record } from '../read/records.ts'
import type { Kept, Mine, PoolNow } from './check.ts'
import { lentOf, owedOf, rates, untilNow } from './sums.ts'

export const poolCoins = (network: NetworkId) => Object.keys(LEND[network].coins)

interface Config {
  bstop_rate: number
  min_collateral: bigint
  oracle: string
  status: number
}
type Shares = Record<string, bigint>
interface Positions {
  supply: Shares
  collateral: Shares
  liabilities: Shares
}

export type Pool = PoolNow & { oracle: string }

/** The sale of what stands behind somebody's loan, while there is one. */
const saleOf = (pool: string, who: string) => {
  const about: [string, Named][] = [
    ['auct_type', { u32: 0 }],
    ['user', { who }],
  ]
  return record(pool, ['Auction', { map: about }], true)
}

/** In one question. */
export async function readPool(network: Network, guard?: string, signal?: AbortSignal): Promise<Pool> {
  const { pool, coins } = LEND[network.id]
  const of = (contract: string, name: string, who: string) => record(contract, [name, { who }])
  const { records, block } = await readRecords(
    network,
    [
      record(pool),
      ...Object.values(coins).flatMap((c) => [
        of(pool, 'ResConfig', c),
        of(pool, 'ResData', c),
        of(c, 'Balance', pool),
      ]),
      ...(guard ? [of(pool, 'Positions', guard), saleOf(pool, guard)] : []),
    ],
    signal,
  )
  let config: Config | undefined
  let mine: Positions | undefined
  let sold: number | undefined
  const kept = new Map<string, Record<string, Plain>>()
  for (const { contract, name: called, says: said } of records) {
    const [name, of] = (called ?? []) as [string?, string?]
    const says = said as Record<string, Plain>
    if (!name) config = says.Config as unknown as Config
    else if (name === 'Positions') mine = says as unknown as Positions
    else if (name === 'Auction') sold = Number(says.block)
    else {
      const at = name === 'Balance' ? contract : (of ?? '')
      kept.set(at, { ...kept.get(at), [name]: says })
    }
  }
  if (!config) throw new Error('The pool can’t be read')
  const { bstop_rate: cut, status, min_collateral, oracle } = config
  const at = Math.floor(Date.now() / 1_000)
  const own: Mine = { lent: {}, down: {}, owed: {}, ...(sold && { sold }) }
  const now = Object.entries(coins).map(([id, contract]) => {
    const k = kept.get(contract)
    if (!k?.ResConfig || !k.ResData) throw new Error('The pool can’t be read')
    const c = k.ResConfig as unknown as Kept['config'] & { index: number }
    const today = untilNow({ config: c, data: k.ResData as unknown as Kept['data'] }, cut, BigInt(at))
    const [all, out] = [lentOf(today, today.data.b_supply), owedOf(today, today.data.d_supply)]
    const inside = (k.Balance as { amount?: bigint } | undefined)?.amount ?? 0n
    const spare = all > out ? all - out : 0n
    const most = (all * BigInt(c.max_util)) / 10_000_000n
    const left = spare < inside ? spare : inside
    const room = most > out ? most - out : 0n
    const part = (of?: Shares) => of?.[`${c.index}`] ?? 0n
    own.lent[id] = lentOf(today, part(mine?.supply))
    own.down[id] = lentOf(today, part(mine?.collateral))
    own.owed[id] = owedOf(today, part(mine?.liabilities))
    return {
      ...{ id, code: id === 'native' ? 'XLM' : (id.split(':')[0] ?? id), index: c.index },
      ...{ left, room: room < left ? room : left, ...rates(today, cut) },
      ...{ counts: c.c_factor / 1e7, owes: c.l_factor / 1e7 },
      ...{ open: c.enabled && all < c.supply_cap, all },
    }
  })
  return {
    ...{ block, at, status, least: Number(min_collateral) / 1e7, coins: now, oracle },
    ...(guard && { mine: own }),
  }
}

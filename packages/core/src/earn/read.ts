/** The pool and someone's money in it, from Stellar itself, without its library: Home counts it before that's loaded. */
import { bytesOf } from '../address.ts'
import { LEND, type Network, type NetworkId, TIME } from '../config/index.ts'
import { reach } from '../reach.ts'
import { type Plain, reads } from '../read/plain.ts'
import { type Kept, lentOf, type Mine, owedOf, type PoolNow, rates, untilNow } from './check.ts'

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

/** The name of one record of a contract, as Stellar writes it: what the contract calls it, and whose it is. */
function record(contract: string, name?: string, of?: string): string {
  const out: number[] = []
  const u32 = (n: number) => out.push(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255)
  const who = (address: string) => {
    u32(1)
    out.push(...bytesOf(address))
  }
  u32(6)
  who(contract)
  if (name && of) {
    for (const n of [16, 1, 2, 15, name.length]) u32(n)
    out.push(...new TextEncoder().encode(name.padEnd((name.length + 3) & ~3, '\0')))
    u32(18)
    who(of)
  } else u32(20)
  // Kept for good.
  u32(1)
  return btoa(String.fromCharCode(...out))
}

/** The first of their servers that answers. */
async function records(network: Network, keys: string[], signal?: AbortSignal) {
  let first: unknown
  for (const url of network.rpc)
    try {
      const timer = AbortSignal.timeout(TIME.request)
      const r = await reach(url, {
        ...{ method: 'POST', headers: { 'content-type': 'application/json' } },
        signal: signal ? AbortSignal.any([signal, timer]) : timer,
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLedgerEntries', params: { keys } }),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const { result } = (await r.json()) as {
        result?: { entries?: { xdr: string }[] | null; latestLedger: number }
      }
      if (!result) throw new Error('No answer')
      return result
    } catch (e) {
      if (signal?.aborted) throw e
      first ??= e
    }
  throw first
}

export type Pool = PoolNow & { oracle: string }

/** In one question. */
export async function readPool(network: Network, guard?: string, signal?: AbortSignal): Promise<Pool> {
  const { pool, coins } = LEND[network.id]
  const { entries, latestLedger } = await records(
    network,
    [
      record(pool),
      ...Object.values(coins).flatMap((c) => [
        record(pool, 'ResConfig', c),
        record(pool, 'ResData', c),
        record(c, 'Balance', pool),
      ]),
      ...(guard ? [record(pool, 'Positions', guard)] : []),
    ],
    signal,
  )
  let config: Config | undefined
  let mine: Positions | undefined
  const kept = new Map<string, Record<string, Plain>>()
  for (const { xdr } of entries ?? []) {
    const { u32, address, value } = reads(xdr)
    // What kind of record it is, and nothing extra. Then whose, its name, that it's kept for good, and what it says.
    if (u32() !== 6 || u32()) throw new Error('The pool can’t be read')
    const contract = address()
    const [name, of] = (value() ?? []) as [string?, string?]
    u32()
    const says = value() as Record<string, Plain>
    if (!name) config = says.Config as unknown as Config
    else if (name === 'Positions') mine = says as unknown as Positions
    else {
      const at = name === 'Balance' ? contract : (of ?? '')
      kept.set(at, { ...kept.get(at), [name]: says })
    }
  }
  if (!config) throw new Error('The pool can’t be read')
  const { bstop_rate: cut, status, min_collateral, oracle } = config
  const at = Math.floor(Date.now() / 1_000)
  const own: Mine = { lent: {}, down: {}, owed: {} }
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
      open: c.enabled && all < c.supply_cap,
    }
  })
  return {
    ...{ block: latestLedger, at, status, least: Number(min_collateral) / 1e7, coins: now, oracle },
    ...(guard && { mine: own }),
  }
}

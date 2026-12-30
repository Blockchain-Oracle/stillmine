/** The way through our own market. What it brings is asked of the pools themselves, one after the other. */
import { Address } from '@stellar/stellar-sdk'
import { coinContract, dryRun, NOBODY, Refused, type Stellar } from '../chain/index.ts'
import { address, bytes, fromHex, hex, list, read, u32, u128 } from '../chain/value.ts'
import { type Network, OUR_POOLS, USDC } from '../config/index.ts'
import { inOurs } from './check.ts'

const bytesOf = (contract: string) => hex(new Address(contract).toBuffer())
/** The exchange wants a pool's two coins in the order of their addresses' bytes. */
export const inOrder = (coins: readonly string[], { passphrase }: Pick<Network, 'passphrase'>) =>
  coins
    .map((id) => ({ id, contract: coinContract(id, passphrase) }))
    .sort((a, b) => (bytesOf(a.contract) < bytesOf(b.contract) ? -1 : 1))

interface Leg {
  pool: string
  index: string
  give: string
  get: string
}
/** Straight when one of them is the dollar, and else over it. Nothing when it doesn't have one of the two. */
export function oursFor({ id }: Pick<Network, 'id'>, give: string, get: string): Leg[] | undefined {
  const [all, dollar] = [OUR_POOLS[id], USDC[id]]
  const [from, to] = [all?.[give], all?.[get]]
  if (give === get || !inOurs(id, give, get)) return undefined
  return [...(from ? [{ ...from, give, get: dollar }] : []), ...(to ? [{ ...to, give: dollar, get }] : [])]
}

/** The same answer as the exchange's own. `exactly`: `units` is what comes out, and the answer is what that costs. */
export async function throughOurs(
  stellar: Stellar,
  legs: readonly Leg[],
  p: { units: bigint; exactly?: boolean },
): Promise<{ route: string; units: bigint } | undefined> {
  const { network } = stellar
  const ask = async (leg: Leg, units: bigint) => {
    const [first] = inOrder([leg.give, leg.get], network)
    const [gives, gets] = first?.id === leg.give ? [0, 1] : [1, 0]
    const { result } = await dryRun(stellar, NOBODY, {
      contract: leg.pool,
      function: p.exactly ? 'estimate_swap_strict_receive' : 'estimate_swap',
      args: [u32(gives), u32(gets), u128(units)],
      inside: [],
    })
    return result ? BigInt(read<bigint>(result.retval)) : 0n
  }
  let units = p.units
  try {
    for (const leg of p.exactly ? [...legs].reverse() : legs) units = units > 0n ? await ask(leg, units) : 0n
  } catch (e) {
    // It doesn't hold that much.
    if (e instanceof Refused) return undefined
    throw e
  }
  if (units <= 0n) return undefined
  const way = legs.map((leg) =>
    list([
      list(inOrder([leg.give, leg.get], network).map((c) => address(c.contract))),
      bytes(fromHex(leg.index)),
      address(coinContract(leg.get, network.passphrase)),
    ]),
  )
  return { route: list(way).toXdr('base64'), units }
}

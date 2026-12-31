/**
 * Paying with a coin that isn't the one needed. The exchange makes exactly as many of the needed one as it takes, in the
 * same step as whatever they're for, and what it didn't use comes back. A bet, a trade and lending all pay this way.
 */
import { xdr } from '@stellar/stellar-sdk'
import { type Call, type Coin, spareOf, type Tree } from '../chain/index.ts'
import { address, i128, read, u128 } from '../chain/value.ts'
import { EXCHANGE, type NetworkId } from '../config/index.ts'
import { atMost } from './check.ts'

/** Its own name for this. */
export const EXACTLY = 'swap_chained_strict_receive'

export interface Exactly {
  guard: string
  /** Both by their contracts. */
  give: string
  get: string
  units: bigint
  /** The most of the other that goes. */
  most: bigint
  route: string
}
/** The first thing the guard does, what it hands over for that, and the coins it takes and gives back. */
export function buysExactly(network: { id: NetworkId }, p: Exactly) {
  const { router } = EXCHANGE[network.id]
  const me = address(p.guard)
  const args = [me, xdr.ScVal.fromXdr(p.route, 'base64'), address(p.give), u128(p.units), u128(p.most)]
  const coins: Coin[] = [
    { coin: p.give, take: p.most, least: 0n },
    { coin: p.get, take: 0n, least: 0n },
  ]
  const call: Call = { contract: router, function: EXACTLY, args }
  const pays: Tree = {
    ...{ contract: p.give, function: 'transfer', inside: [] },
    args: [me, address(router), i128(p.most)],
  }
  return { coins, call, pays }
}

/** One value of one of the guard's calls, in the bytes it came in. Counted from the end when it's below zero. */
export function argOf(tree: Tree, call: number, which: number): xdr.ScVal | undefined {
  const calls = tree.args[2]
  const one = calls?.type === 'scvVec' ? calls.value?.at(call) : undefined
  const args = one?.type === 'scvMap' && one.value?.find((x) => read<string>(x.key) === 'args')?.val
  return args && args.type === 'scvVec' ? args.value?.at(which) : undefined
}
/** The way through the exchange, when that's the first thing asked for. */
export const routeIn = (tree: Tree): string => argOf(tree, 0, 1)?.toXdr('base64') ?? ''

/**
 * What it costs right now, from trying it out, and the most they say yes to: a little more, and never more than they have.
 * `also`: what comes back of the same coin for another reason, in the same step.
 */
export function costsNow(answer: xdr.ScVal | undefined, has: bigint, moves: number, also = 0n) {
  const spare = spareOf(answer)
  if (spare === undefined) throw new Error('The dry run doesn’t say what it costs')
  const costs = has + also - BigInt(spare)
  const most = atMost(costs, moves)
  return { costs: String(costs), amount: String(most < has ? most : has) }
}

/** The exchange's contracts, as somebody who puts money into a pool uses them. */
import { xdr } from '@stellar/stellar-sdk'
import { coinContract, type Tree } from '@stillmine/core/chain'
import { address, list, u32, u128 } from '@stillmine/core/chain/value'
import { EXCHANGE, type Network } from '@stillmine/core/config'
import { inOrder } from '@stillmine/core/swap'

/** The narrow kind keeps this part of each swap, in hundredths of a percent. The lowest it allows. */
export const FEE = 10

const i32 = (n: number) => xdr.ScVal.scvI32(n)
const amounts = (some: readonly bigint[]) => list(some.map(u128))
const call = (contract: string, name: string, args: xdr.ScVal[], inside: Tree[] = []): Tree => ({
  ...{ contract, function: name, args, inside },
})

export function exchange(network: Network) {
  const { router } = EXCHANGE[network.id]
  const pair = (coins: readonly string[]) => list(inOrder(coins, network).map((c) => address(c.contract)))
  const at = (id: string) => address(coinContract(id, network.passphrase))
  const which = (index: string) => xdr.ScVal.scvBytes(Buffer.from(index, 'hex'))
  return {
    pools: (coins: readonly string[]) => call(router, 'get_pools', [pair(coins)]),
    /** Costs one AQUA. */
    make: (who: string, coins: readonly string[]) =>
      call(router, 'init_concentrated_pool', [address(who), pair(coins), u32(FEE)]),
    would: (p: { coins: readonly string[]; index: string; give: string; get: string; units: bigint }) =>
      call(router, 'estimate_swap', [pair(p.coins), at(p.give), at(p.get), which(p.index), u128(p.units)]),
    swap: (
      who: string,
      p: { coins: readonly string[]; index: string; give: string; get: string; units: bigint; least: bigint },
    ) =>
      call(router, 'swap', [
        address(who),
        pair(p.coins),
        ...[at(p.give), at(p.get), which(p.index), u128(p.units), u128(p.least)],
      ]),
  }
}

/** One of its narrow pools. */
export const narrow = (pool: string) => ({
  now: call(pool, 'get_slot0', []),
  standing: call(pool, 'get_active_liquidity', []),
  spacing: call(pool, 'get_tick_spacing', []),
  held: (who: string, from: number, to: number) =>
    call(pool, 'get_position', [address(who), i32(from), i32(to)]),
  mine: (who: string) => call(pool, 'get_user_position_snapshot', [address(who)]),
  would: (from: number, to: number, some: readonly bigint[]) =>
    call(pool, 'estimate_deposit_position', [i32(from), i32(to), amounts(some)]),
  put: (who: string, from: number, to: number, some: readonly bigint[]) =>
    call(pool, 'deposit_position', [address(who), i32(from), i32(to), amounts(some), u128(1n)]),
  take: (who: string, from: number, to: number, liquidity: bigint) =>
    call(pool, 'withdraw_position', [address(who), i32(from), i32(to), u128(liquidity), amounts([0n, 0n])]),
  swap: (who: string, first: boolean, units: bigint, least: bigint) =>
    call(pool, 'swap', [address(who), u32(first ? 0 : 1), u32(first ? 1 : 0), u128(units), u128(least)]),
})

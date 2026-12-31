/**
 * Zenex's contract, in the calls we make. Everything there is an order: it takes the money and a cent, and Zenex's own
 * machine fills it a few seconds later. The cent comes back with an order that's taken off. Read from its contract and
 * its docs, and tried on Testnet, 2026-12-31.
 */
import { xdr } from '@stellar/stellar-sdk'
import type { Tree } from '../chain/index.ts'
import { address, i128, u32 } from '../chain/value.ts'
import { type NetworkId, ORDER, ZENEX } from '../config/index.ts'
import type { Trade } from '../flow/action.ts'
import { dollarsFor } from './check.ts'
import type { Calls } from './noether.ts'

/** What an order does, in Zenex's own numbers. */
export const DOES = { more: 0, less: 3, profit: 4, stop: 5 } as const
/** Whatever is there, all of it. */
export const WHOLE = 2n ** 127n - 1n
/** Its prices have eighteen places, and ours seven. */
export const FINER = 100_000_000_000n

export const zenexAt = (network: NetworkId) => {
  const its = ZENEX[network]
  if (!its) throw new Error('Zenex isn’t on this network')
  return its
}

export function zenexCalls(
  network: NetworkId,
  { guard, what, dollars }: { guard: string; what: Trade; dollars: string },
): Calls {
  const { market } = zenexAt(network)
  const me = address(guard)
  const own = (name: string, args: xdr.ScVal[]): Tree => ({
    ...{ contract: market, function: name, args: [me, ...args], inside: [] },
  })
  const pays = (units: bigint): Tree => ({
    ...{ contract: dollars, function: 'transfer', inside: [] },
    args: [me, address(market), i128(units)],
  })
  const order = (p: {
    does: number
    size?: bigint
    puts?: bigint
    at?: bigint
    worst?: bigint
    until?: number | undefined
  }) =>
    own('create_order', [
      ...[xdr.ScVal.scvBool(what.long), u32(p.does), i128(p.size ?? 0n), i128(p.puts ?? 0n)],
      ...[i128((p.at ?? 0n) * FINER), i128((p.worst ?? 0n) * FINER), u32(p.until ?? ORDER.forever)],
    ])
  const { until } = what
  if (what.does === 'open' || what.does === 'add') {
    const puts = BigInt(what.puts ?? 0)
    const opens = what.does === 'open'
    return {
      calls: [
        order({
          ...{ does: DOES.more, puts, until },
          ...(opens && { size: puts * BigInt(what.times), worst: BigInt(what.worst ?? 0) }),
        }),
      ],
      inside: [pays(puts + ORDER.costs)],
    }
  }
  if (what.does === 'close') {
    const part = what.size !== undefined
    // At whatever the price is. Whoever wants to be out must never be left in because it moved.
    const all = { does: DOES.less, until, size: part ? BigInt(what.size ?? 0) : WHOLE }
    return {
      calls: [order(part ? { ...all, puts: BigInt(what.frees ?? 0) } : all)],
      inside: [pays(ORDER.costs)],
    }
  }
  const off = (id: string) => own('cancel_order', [u32(Number(id))])
  if (what.does === 'undo') return { calls: [off(what.id ?? '')], inside: [] }
  // The old one goes off first, and pays for the new one. It's one step: there's no moment without a stop.
  const [stop, profit] = [BigInt(what.stop ?? 0), BigInt(what.profit ?? 0)]
  const sets = [
    ...(stop > 0n ? [order({ does: DOES.stop, size: WHOLE, at: stop })] : []),
    ...(profit > 0n ? [order({ does: DOES.profit, size: WHOLE, at: profit })] : []),
  ]
  return { calls: [...(what.off ?? []).map(off), ...sets], inside: sets.map(() => pays(ORDER.costs)) }
}

/** What goes from their wallet, and what at least has to come back to it. */
export const zenexTakes = (what: Trade) => ({
  take: dollarsFor(what),
  least: what.does === 'undo' ? BigInt(what.least ?? 0) : 0n,
})

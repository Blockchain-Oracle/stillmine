/**
 * Noether's contracts, in the calls we make. Whoever opens or closes there brings the newest price along, signed by
 * whoever publishes it, and the market takes none older than a minute. Its code is public; these were read from it and
 * tried on Testnet, 2026-12-30.
 */
import { xdr } from '@stellar/stellar-sdk'
import type { Tree } from '../chain/index.ts'
import { address, fromHex, i128, list, struct, symbol, u32 } from '../chain/value.ts'
import { type NetworkId, NOETHER, SIGNED_PRICES, TIME, TRADE, type TradeCoin } from '../config/index.ts'
import type { Trade } from '../flow/action.ts'

/** A price with who says so, as the market wants it. */
export interface Signed {
  on: TradeCoin
  price: bigint
  /** When it was read, in seconds. */
  at: number
  value: xdr.ScVal
}
const u64 = (n: bigint | number | string) => xdr.ScVal.scvU64(BigInt(n))
const bytes = (hex: string) => xdr.ScVal.scvBytes(fromHex(hex))

type Said = { price: string; timestamp: number; round_id: number; publisher: string; signature: string }
async function latest(signal?: AbortSignal): Promise<Record<string, Said | undefined>> {
  const late = AbortSignal.timeout(TIME.request)
  const r = await fetch(`${SIGNED_PRICES}/v1/latest`, {
    ...{ credentials: 'omit', referrerPolicy: 'no-referrer' },
    signal: signal ? AbortSignal.any([signal, late]) : late,
  })
  if (!r.ok) throw new Error(`Signed prices: ${r.status}`)
  return ((await r.json()) as { assets: Record<string, Said> }).assets
}
/** The newest one there is. It only has to be the newest: a false one, the market itself refuses. */
export async function signedPrice(on: TradeCoin, signal?: AbortSignal): Promise<Signed> {
  const p = (await latest(signal))[`${on}/USD`]
  if (!p) throw new Error(`Nobody says what ${on} costs`)
  const price = BigInt(p.price)
  return {
    ...{ on, price, at: p.timestamp },
    value: struct({
      ...{ asset: symbol(on), prices: list([i128(price)]), timestamp: u64(p.timestamp) },
      ...{ round_id: u64(p.round_id), pubkeys: list([bytes(p.publisher)]), sigs: list([bytes(p.signature)]) },
    }),
  }
}
/** What every coin costs there right now, to look at. */
export async function pricesNow(signal?: AbortSignal): Promise<Map<TradeCoin, bigint>> {
  const all = await latest(signal)
  return new Map(
    (Object.keys(TRADE.coins) as TradeCoin[]).flatMap((on) => {
      const p = all[`${on}/USD`]
      return p ? [[on, BigInt(p.price)] as const] : []
    }),
  )
}

/** What the guard is asked to call, and what its key has to agree to inside that. */
export interface Calls {
  calls: Tree[]
  inside: Tree[]
}

const leaf = (contract: string, name: string, args: xdr.ScVal[], inside: Tree[] = []): Tree => ({
  ...{ contract, function: name, args, inside },
})
export const noetherAt = (network: NetworkId) => {
  const its = NOETHER[network]
  if (!its) throw new Error('Noether isn’t on this network')
  return its
}

/** `dollars`: the contract of the coin this market works in. `price`: the signed one, for opening and closing. */
export function noetherCalls(
  network: NetworkId,
  { guard, what, dollars, price }: { guard: string; what: Trade; dollars: string; price?: xdr.ScVal },
): Calls {
  const { market, router } = noetherAt(network)
  const [me, id] = [address(guard), u64(what.id ?? 0)]
  const pays = (units: bigint) => leaf(dollars, 'transfer', [me, address(market), i128(units)])
  const brought = () => {
    if (!price) throw new Error('This needs a signed price')
    return price
  }
  /** One of theirs that the guard calls itself, so nothing else has to agree. */
  const own = (name: string, args: xdr.ScVal[]) => leaf(market, name, [me, ...args])
  if (what.does === 'open') {
    const [puts, worst] = [BigInt(what.puts ?? 0), i128(BigInt(what.worst ?? 0))]
    const [times, way] = [u32(what.times), u32(what.long ? 0 : 1)]
    return {
      calls: [leaf(router, 'open_with_price', [me, i128(puts), times, way, worst, brought()])],
      inside: [
        leaf(market, 'open_position', [me, symbol(what.on), i128(puts), times, way, worst], [pays(puts)]),
      ],
    }
  }
  if (what.does === 'add') {
    const puts = BigInt(what.puts ?? 0)
    return { calls: [own('add_collateral', [id, i128(puts)])], inside: [pays(puts)] }
  }
  if (what.does === 'close') {
    if (what.size) {
      const size = i128(BigInt(what.size))
      return {
        calls: [leaf(router, 'close_partial_with_price', [me, id, size, brought()])],
        inside: [own('close_position_partial', [id, size])],
      }
    }
    const worst = i128(BigInt(what.worst ?? 0))
    return {
      calls: [leaf(router, 'close_with_price', [me, id, worst, brought()])],
      inside: [own('close_position', [id, worst])],
    }
  }
  // One of each kind at a time, so the old one goes off first. It's one step: there's no moment without a stop.
  const slips = u32(TRADE.slips)
  const [stop, profit] = [BigInt(what.stop ?? 0), BigInt(what.profit ?? 0)]
  return {
    calls: [
      ...(what.off ?? []).map((order) => own('cancel_order', [u64(order)])),
      ...(what.follow
        ? [own('place_trailing_stop', [id, u32(what.follow), slips])]
        : stop > 0n
          ? [own('set_stop_loss', [id, i128(stop), slips])]
          : []),
      ...(profit > 0n ? [own('set_take_profit', [id, i128(profit), slips, i128(0n)])] : []),
    ],
    inside: [],
  }
}

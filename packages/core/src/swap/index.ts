/**
 * One coin for another. The exchange only says which way to go. What it brings is read from Stellar's own dry run, and
 * our guard gives everything back unless at least that arrives, whatever way it went.
 */
import { scValToNative, xdr } from '@stellar/stellar-sdk'
import {
  type ActionNumber,
  block,
  broughtBy,
  codeOf,
  coinContract,
  dryRun,
  guardCalls,
  newNumber,
  onlyThese,
  type Stellar,
  spareOf,
  type Tree,
} from '../chain/index.ts'
import { address, i128, u128 } from '../chain/value.ts'
import { EXCHANGE, type Network, TIME } from '../config/index.ts'
import type { Swap } from '../flow/action.ts'
import { fromUnits, toUnits } from '../money.ts'
import { atLeast, atMost } from './check.ts'
import { oursFor, throughOurs } from './ours.ts'

export * from './check.ts'
export * from './ours.ts'

export interface Route {
  route: string
  gets: string
  /** Only for a way that was asked for by what it brings. */
  costs?: string
}

/** Whether every coin between the two is one on Stellar's own system. Anything else is somebody's own code. */
export async function goesThroughCoins(stellar: Stellar, route: string, get: string): Promise<boolean> {
  const way = scValToNative(xdr.ScVal.fromXdr(route, 'base64')) as [unknown, unknown, string][]
  const known = [
    coinContract('native', stellar.network.passphrase),
    coinContract(get, stellar.network.passphrase),
  ]
  const between = [...new Set(way.map(([, , comes]) => comes))].filter((c) => !known.includes(c))
  const codes = await Promise.all(between.map((c) => codeOf(stellar, c)))
  return codes.every((is) => is === 'coin')
}

/**
 * The way that brings the most, or with `exactly` the one that brings just this much for the least. Nothing when nobody
 * trades these two, or not that much of them.
 */
export async function findRoute(
  stellar: Stellar,
  p: { give: string; get: string; units: bigint; exactly?: boolean },
  signal?: AbortSignal,
): Promise<Route | undefined> {
  const { id, passphrase } = stellar.network
  const legs = oursFor(stellar.network, p.give, p.get)
  if (legs) {
    const ours = await throughOurs(stellar, legs, p)
    if (ours && p.exactly) return { route: ours.route, gets: String(p.units), costs: String(ours.units) }
    if (ours) return { route: ours.route, gets: String(ours.units) }
    // More than ours holds: then whatever the others there would give.
  }
  const { prices, pools } = EXCHANGE[id]
  for (const most of pools) {
    const late = AbortSignal.timeout(TIME.request)
    const r = await fetch(`${prices}/api/external/v2/find-path${p.exactly ? '-strict-receive' : ''}/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      ...{ credentials: 'omit', referrerPolicy: 'no-referrer' },
      body: JSON.stringify({
        token_in_address: coinContract(p.give, passphrase),
        token_out_address: coinContract(p.get, passphrase),
        amount: String(p.units),
        max_depth: most,
      }),
      signal: signal ? AbortSignal.any([signal, late]) : late,
    })
    // It has never heard of one of them, so a longer way won't help either.
    if (r.status === 400) return undefined
    if (!r.ok) throw new Error(`Prices of swaps: ${r.status}`)
    const a = (await r.json()) as { success: boolean; swap_chain_xdr: string; amount: number | string }
    if (!a.success || BigInt(a.amount) <= 0n) continue
    const [route, other] = [a.swap_chain_xdr, String(a.amount)]
    return p.exactly ? { route, gets: String(p.units), costs: other } : { route, gets: other }
  }
  return undefined
}

/**
 * What the same amount would bring on Stellar's own market. The exchange has nothing to do with that answer, so a poor or
 * false price of theirs stands out beside it. Nothing when nobody trades them there.
 */
export async function onStellar(
  { horizon }: Pick<Network, 'horizon'>,
  p: { give: string; get: string; units: bigint },
  signal?: AbortSignal,
): Promise<bigint | undefined> {
  const [code = '', issuer = ''] = p.give.split(':')
  const ask = new URLSearchParams({
    ...(issuer
      ? {
          source_asset_type: code.length > 4 ? 'credit_alphanum12' : 'credit_alphanum4',
          ...{ source_asset_code: code, source_asset_issuer: issuer },
        }
      : { source_asset_type: 'native' }),
    ...{ source_amount: fromUnits(p.units), destination_assets: p.get },
  })
  const late = AbortSignal.timeout(TIME.request)
  const r = await fetch(`${horizon}/paths/strict-send?${ask}`, {
    signal: signal ? AbortSignal.any([signal, late]) : late,
  })
  if (!r.ok) throw new Error(`Stellar's own market: ${r.status}`)
  const { _embedded } = (await r.json()) as { _embedded: { records: { destination_amount: string }[] } }
  const all = _embedded.records.map((x) => toUnits(x.destination_amount))
  return all.reduce<bigint | undefined>((most, x) => (most === undefined || x > most ? x : most), undefined)
}

/**
 * What the guard is asked to do. Everything it takes goes to the exchange, and everything it gets comes to them. Asked
 * for just so much, the exchange takes the most it may cost and hands back what it didn't need, before it's over.
 */
export function swapTree(
  { id, passphrase }: Network,
  { guard, what }: { guard: string; what: Swap },
  number: ActionNumber,
): Tree {
  const { router } = EXCHANGE[id]
  const [give, get] = [coinContract(what.coin.id, passphrase), coinContract(what.into.id, passphrase)]
  const [amount, least] = [BigInt(what.amount), BigInt(what.least)]
  const way = xdr.ScVal.fromXdr(what.route, 'base64')
  return guardCalls(guard).run(
    number,
    [
      { coin: give, take: amount, least: 0n },
      { coin: get, take: 0n, least },
    ],
    [
      {
        contract: router,
        ...(what.costs === undefined
          ? {
              function: 'swap_chained',
              args: [address(guard), way, address(give), u128(amount), u128(least)],
            }
          : {
              function: 'swap_chained_strict_receive',
              args: [address(guard), way, address(give), u128(least), u128(amount)],
            }),
      },
    ],
    [
      {
        contract: give,
        function: 'transfer',
        args: [address(guard), address(router), i128(amount)],
        inside: [],
      },
    ],
  )
}

/**
 * Tries it out for real. What it would bring now is what the person reads, and the least is counted from that. The way
 * itself still comes from the exchange, and a bad one brings little, so the page holds it against other prices (`loses`).
 * One that says how much they get is tried with all they have for it, and `amount` is then the most it may cost.
 */
export async function prepareSwap(
  stellar: Stellar,
  p: { guard: string; owner: string; what: Swap; number?: ActionNumber },
) {
  const { guard, owner, what } = p
  const number = p.number ?? newNumber(await block(stellar))
  const exactly = what.costs !== undefined
  const tried = swapTree(
    stellar.network,
    { guard, what: { ...what, least: exactly ? what.gets : '1' } },
    number,
  )
  const dry = await dryRun(stellar, owner, tried)
  onlyThese(dry.result?.auth ?? [], [{ by: guard, tree: tried }])
  const gets = BigInt(broughtBy(dry.result?.retval) ?? 0)
  if (!gets) throw new Error('The dry run doesn’t say what it brings')
  const [has, spare] = [BigInt(what.amount), spareOf(dry.result?.retval)]
  if (exactly && spare === undefined) throw new Error('The dry run doesn’t say what it costs')
  const costs = has - BigInt(spare ?? 0)
  const most = atMost(costs, what.moves)
  const now: Swap = exactly
    ? { ...what, least: what.gets, costs: String(costs), amount: String(most < has ? most : has) }
    : { ...what, gets: String(gets), least: String(atLeast(gets, what.moves)) }
  const tree = swapTree(stellar.network, { guard, what: now }, number)
  return { what: now, tree, number, block: dry.latestLedger, at: Date.now() }
}

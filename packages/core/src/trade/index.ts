/**
 * Going long or short. Whoever runs the market, it's one approval: the coin they pay with becomes the market's dollars,
 * the trade opens, and what isn't needed comes back, all in one step or not at all.
 */
import type { xdr } from '@stellar/stellar-sdk'
import {
  type ActionNumber,
  type Call,
  type Coin,
  coinContract,
  dryRun,
  guardCalls,
  block as newest,
  newNumber,
  onlyThese,
  type Stellar,
  spareOf,
  type Tree,
} from '../chain/index.ts'
import { list, read } from '../chain/value.ts'
import { BLOCKS, NOETHER, ORDER, POCKETS, TRADE, ZENEX } from '../config/index.ts'
import type { Trade } from '../flow/action.ts'
import { waysThrough } from '../swap/check.ts'
import { argOf, buysExactly, costsNow, EXACTLY, routeIn } from '../swap/exactly.ts'
import { owedIn, pocketOf, pocketsAt, pocketTrades } from './blend.ts'
import { dollarsFor } from './check.ts'
import { type Calls, noetherAt, noetherCalls, signedPrice } from './noether.ts'
import { DOES, FINER, WHOLE, zenexAt, zenexCalls, zenexTakes } from './zenex.ts'

export * from './blend.ts'
export * from './check.ts'
export * from './ended.ts'
export * from './noether.ts'
export * from './price.ts'
export * from './read.ts'
export * from './sums.ts'
export * from './zenex.ts'

type Net = Stellar['network']
/** The dollars a market works in. */
export const dollarsOf = (network: Net, by: Trade['by']): string =>
  (by === 'noether' ? noetherAt(network.id) : by === 'zenex' ? zenexAt(network.id) : pocketsAt(network)).coin
const needsPrice = (w: Trade) => w.by === 'noether' && (w.does === 'open' || w.does === 'close')
/** An order at Zenex that's filled within a minute or not at all. A stop isn't one of these. */
const waits = (w: Trade) => w.by === 'zenex' && w.does !== 'set' && w.does !== 'undo'
/** The last block it may be filled in: a minute after the approval for it could land for the last time. */
const untilFrom = (block: number) => ({ until: block + BLOCKS.approval + ORDER.waits })

/** What the guard is asked to do. `give` is the contract of the coin they pay with, `price` the signed one. */
function treeOf(
  network: Net,
  p: { guard: string; owner: string; what: Trade; give: string; price?: xdr.ScVal },
  number: ActionNumber,
): Tree {
  const { guard, what, give, price } = p
  const dollars = coinContract(dollarsOf(network, what.by), network.passphrase)
  const { calls, inside }: Calls =
    what.by === 'noether'
      ? noetherCalls(network.id, { guard, what, dollars, ...(price && { price }) })
      : what.by === 'zenex'
        ? zenexCalls(network.id, { guard, what, dollars })
        : pocketTrades(network, { ...p, dollars })
  const puts = dollarsFor(what)
  const run = (coins: Coin[], first: Call[] = [], pays: Tree[] = []) =>
    guardCalls(guard).run(number, coins, [...first, ...calls], [...pays, ...inside])
  if (what.by === 'zenex' && !what.way) return run([{ coin: dollars, ...zenexTakes(what) }])
  if (what.does === 'set') return run([])
  // Our own contract pays the person itself. Noether pays the guard, which passes it on and looks at how much it is.
  const least = what.by === 'noether' ? BigInt(what.least ?? 0) : 0n
  if (what.does === 'close') {
    const coin = what.brings ? owedIn(network, what.long, dollars) : dollars
    return run([{ coin, take: BigInt(what.brings ?? 0), least }])
  }
  if (!what.way) return run([{ coin: dollars, take: puts, least: 0n }])
  const { route } = what.way
  const change = buysExactly(network, {
    ...{ guard, give, get: dollars, units: puts, most: BigInt(what.amount), route },
  })
  return run(change.coins, [change.call], [change.pays])
}
export const tradeTree = (
  network: Net,
  p: { guard: string; owner: string; what: Trade; price?: xdr.ScVal },
  number: ActionNumber,
): Tree => treeOf(network, { ...p, give: coinContract(p.what.coin.id, network.passphrase) }, number)

/** Tries it out for real. `fresh` is for the moment they've said yes: the same again, with the newest price. */
export async function prepareTrade(
  stellar: Stellar,
  p: { guard: string; owner: string; what: Trade; number?: ActionNumber },
) {
  const { guard, owner } = p
  const { network } = stellar
  const priced = needsPrice(p.what)
  const slow = waits(p.what)
  const [block, signed] = await Promise.all([
    p.number && !slow ? 0 : newest(stellar),
    priced ? signedPrice(p.what.on) : undefined,
  ])
  const number = p.number ?? newNumber(block)
  const what: Trade = {
    ...{ ...p.what, ...(slow && untilFrom(block)) },
    ...(signed && { price: String(signed.price) }),
  }
  const build = (w: Trade, price?: xdr.ScVal) =>
    tradeTree(network, { guard, owner, what: w, ...(price && { price }) }, number)
  const tried = build(what, signed?.value)
  const dry = await dryRun(stellar, owner, tried)
  onlyThese(dry.result?.auth ?? [], [{ by: guard, tree: tried }])
  let now = what
  if (what.way) {
    const { amount, costs } = costsNow(dry.result?.retval, BigInt(what.amount), what.way.moves)
    now = { ...what, amount, way: { ...what.way, costs } }
  } else if (what.does === 'close' && what.by === 'noether') {
    const comes = spareOf(dry.result?.retval)
    if (comes !== undefined) now = { ...what, amount: comes }
  }
  return {
    ...{ what: now, tree: now === what ? tried : build(now, signed?.value), number },
    ...{ block: dry.latestLedger, at: Date.now() },
    ...(priced && {
      fresh: async () => {
        const { value } = await signedPrice(what.on)
        return build(now, value)
      },
    }),
    // They may have looked at it for a while, and the approval counts from now.
    ...(slow && { fresh: async () => build({ ...now, ...untilFrom(await newest(stellar)) }) }),
  }
}

/**
 * The trade a guard is asked to make, if it's one. It's written out again from what it says and compared, so there's no
 * room in it for anything else. What the price says isn't looked at: that's for the market, which knows who signs it.
 */
export function tradeIn(
  network: Net,
  owner: string,
  tree: Tree,
): { what: Trade; contracts: string[]; through: string[] } | undefined {
  if (tree.function !== 'run') return undefined
  const [number, coins, calls] = tree.args.map((a) => read<unknown>(a)) as [
    ActionNumber,
    { coin: string; take: bigint; least: bigint }[],
    { contract: string; function: string; args: unknown[] }[],
  ]
  if (!Array.isArray(calls) || !Array.isArray(coins) || !calls.length) return undefined
  const guard = tree.contract
  const swap = calls[0]?.function === EXACTLY ? calls[0] : undefined
  const theirs = swap ? calls.slice(1) : calls
  const said =
    noetherIn(network, theirs, coins) ??
    zenexIn(network, theirs, coins) ??
    pocketIn(network, { owner, guard }, theirs, coins)
  if (!said) return undefined
  const dollars = coinContract(said.coin.id, network.passphrase)
  const first = coins[0]
  const through = swap && first ? waysThrough(network.id, swap.args[1], first.coin, dollars) : []
  if (!through || (swap && !first)) return undefined
  const what: Trade =
    swap && first
      ? {
          ...said,
          // Only its contract is known here. What it's called is for the wallet to say.
          ...{ coin: { id: first.coin, code: '' }, amount: `${first.take}` },
          way: { route: routeIn(tree), costs: `${first.take}`, moves: 0 },
        }
      : said
  const give = swap && first ? first.coin : dollars
  const price = needsPrice(what) ? argOf(tree, calls.length - 1, -1) : undefined
  if (price && price.type !== 'scvMap') return undefined
  try {
    const again = treeOf(network, { guard, owner, what, give, ...(price && { price }) }, number)
    if (list(again.args).toXdr('base64') !== list(tree.args).toXdr('base64')) return undefined
  } catch {
    return undefined
  }
  return { what, contracts: coins.map((c) => c.coin), through }
}

type Said = { contract: string; function: string; args: unknown[] }
type Taken = { coin: string; take: bigint; least: bigint }
const plainly = (coin: string) => ({ coin: { id: coin, code: coin.split(':')[0] ?? '' }, amount: '0' })
const digits = (n: unknown) => (typeof n === 'bigint' || typeof n === 'number' ? String(n) : undefined)

/** Which way it goes and what it's on isn't in every call. Then it stands here as long on Lumens, and nobody shows it. */
const UNSAID = { on: 'XLM', long: true, times: 1 } as const

function noetherIn(network: Net, calls: Said[], coins: Taken[]): Trade | undefined {
  const its = NOETHER[network.id]
  if (!its || !calls.every((c) => c.contract === its.market || c.contract === its.router)) return undefined
  const base = { kind: 'trade', by: 'noether', ...UNSAID, ...plainly(its.coin) } as const
  const [call] = calls
  const id = digits(call?.args[1])
  if (!call || !id) return undefined
  if (call.function === 'open_with_price' && calls.length === 1) {
    const [, puts, times, way, worst, price] = call.args
    if (typeof times !== 'number') return undefined
    return openedAs({ ...base, does: 'open' }, { puts, times, way, worst, price })
  }
  if (call.function === 'add_collateral' && calls.length === 1) {
    const puts = digits(call.args[2])
    return puts ? { ...base, does: 'add', id, puts, amount: puts } : undefined
  }
  const least = digits(coins[0]?.least) ?? '0'
  if (call.function === 'close_with_price' && calls.length === 1)
    return { ...base, does: 'close', id, worst: digits(call.args[2]) ?? '0', least }
  if (call.function === 'close_partial_with_price' && calls.length === 1)
    return { ...base, does: 'close', id, size: digits(call.args[2]) ?? '0', least }
  // Taking some off, and setting others.
  const off = calls.filter((c) => c.function === 'cancel_order').map((c) => digits(c.args[1]) ?? '')
  const of = (name: string) => calls.find((c) => c.function === name)
  const [stop, profit, follows] = [of('set_stop_loss'), of('set_take_profit'), of('place_trailing_stop')]
  const which = digits((stop ?? profit ?? follows)?.args[1])
  const follow = follows?.args[2]
  return {
    ...{ ...base, does: 'set', ...(which && { id: which }), ...(off.length && { off }) },
    ...(stop && { stop: digits(stop.args[2]) ?? '0' }),
    ...(profit && { profit: digits(profit.args[2]) ?? '0' }),
    ...(typeof follow === 'number' && { follow }),
  }
}
function openedAs(
  base: Trade,
  p: { puts: unknown; times: number; way: unknown; worst: unknown; price: unknown },
): Trade | undefined {
  const on = (p.price as { asset?: unknown } | undefined)?.asset
  const puts = digits(p.puts)
  if (typeof on !== 'string' || !Object.hasOwn(TRADE.coins, on) || !puts) return undefined
  return {
    ...{ ...base, on: on as Trade['on'], long: p.way === 0, times: p.times },
    ...{ puts, amount: puts, worst: digits(p.worst) ?? '0' },
  }
}

function zenexIn(network: Net, calls: Said[], coins: Taken[]): Trade | undefined {
  const its = ZENEX[network.id]
  if (!its || !calls.length || !calls.every((c) => c.contract === its.market)) return undefined
  const base = { kind: 'trade', by: 'zenex', ...UNSAID, ...plainly(its.coin) } as const
  const orders = calls
    .filter((c) => c.function === 'create_order')
    .map(({ args: [, long, does, size, puts, at, worst, until] }) => {
      const units = [size, puts, at, worst].map((n) => (typeof n === 'bigint' && n >= 0n ? n : 0n))
      const [much = 0n, goes = 0n, there = 0n, bound = 0n] = units
      return { ...{ long: long === true, does, until: Number(until) }, much, goes, at: there, bound }
    })
  const off = calls.filter((c) => c.function === 'cancel_order').map((c) => digits(c.args[1]) ?? '')
  const [one] = orders
  if (!one) {
    const least = coins[0]?.least ?? 0n
    // One that waits gives its money back. A stop has none, only its cent.
    if (off.length === 1 && least > 0n)
      return { ...base, does: 'undo', id: off[0] ?? '', least: String(least), amount: String(least) }
    return { ...base, does: 'set', off }
  }
  const { long, until } = one
  if (one.does === DOES.more || one.does === DOES.less) {
    if (calls.length !== 1) return undefined
    if (one.does === DOES.less) {
      const part = one.much !== WHOLE && { size: String(one.much), frees: String(one.goes) }
      return { ...base, does: 'close', long, until, ...part }
    }
    const puts = String(one.goes)
    const goes = { long, until, puts, amount: String(one.goes + ORDER.costs) }
    if (!one.much) return { ...base, ...goes, does: 'add' }
    const times = one.goes > 0n ? Number(one.much / one.goes) : 0
    return { ...base, ...goes, does: 'open', times, worst: String(one.bound / FINER) }
  }
  const at = (does: number) => orders.find((o) => o.does === does)?.at
  const [stop, profit] = [at(DOES.stop), at(DOES.profit)]
  return {
    ...{ ...base, does: 'set', long, ...(off.length && { off }) },
    ...(stop && { stop: String(stop / FINER) }),
    ...(profit && { profit: String(profit / FINER) }),
  }
}

function pocketIn(
  network: Net,
  who: { owner: string; guard: string },
  calls: Said[],
  coins: Taken[],
): Trade | undefined {
  const its = POCKETS[network.id]
  if (!its) return undefined
  const call = calls.at(-1)
  const makes = calls.length === 2 && calls[0]?.contract === its.at && calls[0].function === 'make'
  if (!call || calls.length > (makes ? 2 : 1) || call.contract !== pocketOf(network, who)) return undefined
  const base = {
    ...({ kind: 'trade', by: 'blend', ...UNSAID, ...plainly(its.coin) } as const),
    ...(makes && ({ first: true } as const)),
  }
  const args = call.args
  const [id, version] = [digits(args[1]) ?? '0', Number(args[2])]
  if (call.function === 'open') {
    const [puts, least] = [digits(args[3]) ?? '0', digits(args[4]) ?? '0']
    const [long, times] = [args[1] === true, Number(args[2])]
    return { ...base, does: 'open', long, times, puts, amount: puts, least }
  }
  if (call.function === 'add') {
    const puts = digits(args[3]) ?? '0'
    return { ...base, does: 'add', id, version, puts, amount: puts }
  }
  if (call.function === 'close') {
    const brings = coins[0]?.take ?? 0n
    // Only a short owes Lumens.
    const long = coins[0]?.coin !== coinContract('native', network.passphrase)
    return {
      ...{ ...base, does: 'close', id, version, part: Number(args[3]), least: digits(args[4]) ?? '0' },
      ...(brings > 0n && { long, brings: String(brings) }),
    }
  }
  if (call.function !== 'set') return undefined
  const [stop, profit] = [digits(args[3]) ?? '0', digits(args[4]) ?? '0']
  return { ...base, does: 'set', id, version, stop, profit, follow: Number(args[5]) }
}

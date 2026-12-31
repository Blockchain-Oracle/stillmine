/**
 * Lending to one pool, and borrowing from it. What's lent belongs to the person's guard there, so only their passkey
 * takes it out. Everything they read comes from Stellar itself.
 */
import {
  type ActionNumber,
  asset,
  block,
  broughtBy,
  type Call,
  type Coin,
  coinContract,
  dryRun,
  guardCalls,
  NOBODY,
  newNumber,
  onlyThese,
  Refused,
  type Stellar,
  type Tree,
  WeStop,
} from '../chain/index.ts'
import { address, choice, i128, list, read, struct, u32 } from '../chain/value.ts'
import { LEND, type NetworkId, VAULTS, type VaultId } from '../config/index.ts'
import { type Earn, goesIn } from '../flow/action.ts'
import { readPrices } from '../read/price.ts'
import { waysThrough } from '../swap/check.ts'
import { buysExactly, costsNow, EXACTLY, routeIn } from '../swap/exactly.ts'
import { loanOf, type Market, type Priced } from './check.ts'
import { poolCoins, readPool } from './read.ts'
import { loanStops, risks } from './sums.ts'
import { readVaults } from './vaults.ts'

export * from './check.ts'
export * from './read.ts'
export * from './sums.ts'
export * from './vaults.ts'

/** What the pool itself thinks these coins cost. Its prices have seven places on both networks. */
export async function poolPrices(stellar: Stellar, oracle: string, coins: string[]) {
  const all = await Promise.all(
    coins.map(async (coin): Promise<[string, Priced | undefined]> => {
      const of = choice('Stellar', address(coinContract(coin, stellar.network.passphrase)))
      const { result } = await dryRun(stellar, NOBODY, {
        ...{ contract: oracle, function: 'lastprice', args: [of], inside: [] },
      })
      const said = result && read<{ price: bigint; timestamp: bigint } | undefined>(result.retval)
      return [coin, said ? { usd: Number(said.price) / 1e7, at: Number(said.timestamp) } : undefined]
    }),
  )
  return Object.fromEntries(all) as Record<string, Priced | undefined>
}

/** The pool's own numbers for what can be asked of it. */
const ASKS = { lend: 0, 'take-out': 1, 'put-down': 2, 'take-back': 3, borrow: 4, 'pay-back': 5 } as const
const DOES = Object.keys(ASKS) as (keyof typeof ASKS)[]
/** Calling off the sale of what stands behind a loan. While one runs, the pool takes nothing else without it. */
const FREES = 9
/** More than there is. The pool gives what there is. */
const ALL = 2n ** 100n

interface Asked {
  guard: string
  what: Earn
  /** What has to come out at least, or nothing happens. */
  least?: bigint
  /** The contract of the coin they pay with. Whoever reads an action back knows no more of it than that. */
  give: string
}
type Net = Stellar['network']

/** What's asked of the pool, and the coins it then fetches from the guard. */
function poolCalls({ id, passphrase }: Net, { guard, what }: Asked): { calls: Call[]; fetches: Coin[] } {
  const { pool } = LEND[id]
  const at = (coin: string) => coinContract(coin, passphrase)
  const [who, coin, amount] = [address(guard), at(what.coin.id), BigInt(what.amount)]
  if (what.does === 'collect')
    return {
      calls: [{ contract: pool, function: 'claim', args: [who, list((what.ids ?? []).map(u32)), who] }],
      fetches: [],
    }
  const goes = goesIn(what.does)
  const down = what.down && { coin: at(what.down.coin.id), take: BigInt(what.down.amount), least: 0n }
  const asks = (coin: string, amount: bigint, type: number) =>
    struct({ address: address(coin), amount: i128(amount), request_type: u32(type) })
  // Paid back in full, a loan takes a fixed amount and the pool returns what's over. Taken out in full, it's "all".
  const asked = what.all && !goes ? ALL : amount
  const requests = list([
    ...(what.frees ? [asks(coin, 0n, FREES)] : []),
    ...(down ? [asks(down.coin, down.take, ASKS['put-down'])] : []),
    asks(coin, asked, ASKS[what.does]),
    ...(what.home ? [asks(at(what.home.coin.id), ALL, ASKS['take-back'])] : []),
  ])
  return {
    calls: [{ contract: pool, function: 'submit', args: [who, who, who, requests] }],
    fetches: [...(down ? [down] : []), ...(goes ? [{ coin, take: amount, least: 0n }] : [])],
  }
}
/** How long a vault may take its shares back, in blocks from the action's own number. It takes them in the same step. */
const LETS = 120
/** The same for a vault. It counts in shares of its own, and those stay with the guard. */
function vaultCalls({ id, passphrase }: Net, { guard, what }: Asked, made: number) {
  const its = what.vault && VAULTS[id]?.[what.vault]
  if (!its || (what.does !== 'lend' && what.does !== 'take-out')) throw new Error('No such vault')
  const [who, amount] = [address(guard), BigInt(what.amount)]
  const [least, at] = [BigInt(what.shares ?? 0), its.at]
  if (what.does === 'lend')
    return {
      calls: [
        its.shares
          ? { contract: at, function: 'deposit', args: [who, i128(amount), i128(least)] }
          : { contract: at, function: 'deposit', args: [i128(amount), who, who, who] },
      ],
      fetches: [{ coin: coinContract(what.coin.id, passphrase), take: amount, least: 0n }],
    }
  // Its shares are a coin, and it fetches them itself. So it's allowed to take these, for a few minutes.
  if (its.shares)
    return {
      calls: [
        {
          ...{ contract: its.shares, function: 'approve' },
          args: [who, address(at), i128(least), u32(made + LETS)],
        },
        { contract: at, function: 'withdraw', args: [who, i128(least), i128(amount)] },
      ],
      fetches: [],
    }
  const [name, units] = what.shares ? (['redeem', least] as const) : (['withdraw', amount] as const)
  return { calls: [{ contract: at, function: name, args: [i128(units), who, who, who] }], fetches: [] }
}

/** What the guard is asked to do. It takes the coins that go in, and hands over whatever comes out. */
function treeOf(network: Net, p: Asked, number: ActionNumber): Tree {
  const { guard, what, least, give } = p
  const { calls, fetches } = what.vault ? vaultCalls(network, p, number.made) : poolCalls(network, p)
  const [to = ''] = calls.map((c) => c.contract)
  const [coin, amount] = [coinContract(what.coin.id, network.passphrase), BigInt(what.amount)]
  const inside = fetches.map((f) => ({
    ...{ contract: f.coin, function: 'transfer', inside: [] },
    args: [address(guard), address(to), i128(f.take)],
  }))
  const run = guardCalls(guard).run
  const back = what.home && {
    ...{ coin: coinContract(what.home.coin.id, network.passphrase), take: 0n },
    least: BigInt(what.home.amount),
  }
  /** The pool's coin stays the last one and what they pay with the first: that's how the answer is read. */
  const comes = (coins: Coin[]) =>
    !back
      ? coins
      : coins.some((c) => c.coin === back.coin)
        ? coins.map((c) => (c.coin === back.coin ? { ...c, least: back.least } : c))
        : [...coins.slice(0, -1), back, ...coins.slice(-1)]
  if (!goesIn(what.does))
    return run(number, [...fetches, { coin, take: 0n, least: least ?? amount }], calls, inside)
  if (!what.pays) return run(number, comes(fetches), calls, inside)
  const { amount: most, route, own = '0' } = what.pays
  const change = buysExactly(network, {
    ...{ guard, give, get: coin, units: amount - BigInt(own), most: BigInt(most), route },
  })
  const coins = change.coins.map((c) => (c.coin === coin ? { ...c, take: BigInt(own) } : c))
  return run(number, comes(coins), [change.call, ...calls], [change.pays, ...inside])
}
export const earnTree = (
  network: Net,
  p: { guard: string; what: Earn; least?: bigint },
  number: ActionNumber,
): Tree => {
  const give = coinContract((p.what.pays ?? p.what).coin.id, network.passphrase)
  return treeOf(network, { ...p, give }, number)
}

type Said = { contract: string; function: string; args: unknown[] }
/**
 * What a guard is asked to do with the pool or a vault, if it's one of ours. It's written out again from what it says
 * and compared, so there's no room in it for anything else.
 */
export function earnIn(
  network: Net,
  tree: Tree,
): { what: Earn; contracts: string[]; through: string[] } | undefined {
  if (tree.function !== 'run') return undefined
  const [number, coins, calls] = tree.args.map((a) => read<unknown>(a)) as [
    ActionNumber,
    { coin: string; take: bigint; least: bigint }[],
    Said[],
  ]
  if (!Array.isArray(calls) || !Array.isArray(coins)) return undefined
  const swap = calls.length === 2 && calls[0]?.function === EXACTLY ? calls[0] : undefined
  const lets = calls.length === 2 && calls[0]?.function === 'approve'
  const call = calls.at(-1)
  const [first, last] = [coins[0], coins.at(-1)]
  if (!call || !first || !last || calls.length > (swap || lets ? 2 : 1)) return undefined
  const said = vaultIn(network, call, last) ?? poolIn(network, call, last, coins)
  if (!said) return undefined
  const through = swap ? waysThrough(network.id, swap.args[1], first.coin, last.coin) : []
  if (!through) return undefined
  const what: Earn = swap
    ? {
        ...said,
        pays: {
          // Only its contract is known here. What it's called is for the wallet to say.
          ...{ coin: { id: first.coin, code: '' }, amount: `${first.take}`, costs: `${first.take}` },
          ...{ route: routeIn(tree), moves: 0 },
          ...(last.take > 0n && { own: `${last.take}` }),
        },
      }
    : said
  const amounts = [
    what.amount,
    what.down?.amount ?? 1,
    what.home?.amount ?? 1,
    what.pays?.amount ?? 1,
    what.shares ?? 1,
  ]
  if (amounts.some((x) => BigInt(x) <= 0n) || (swap && !goesIn(what.does))) return undefined
  if (BigInt(what.pays?.own ?? 0) >= BigInt(what.amount)) return undefined
  try {
    const again = treeOf(network, { guard: tree.contract, what, give: first.coin }, number)
    if (list(again.args).toXdr('base64') !== list(tree.args).toXdr('base64')) return undefined
  } catch {
    return undefined
  }
  return { what, contracts: coins.map((c) => c.coin), through }
}
type Last = { coin: string; least: bigint }
function poolIn(network: Net, call: Said, last: Last, coins: Last[]): Earn | undefined {
  if (call.contract !== LEND[network.id].pool) return undefined
  const used = [...poolCoins(network.id), LEND[network.id].reward]
  const ids = new Map(used.map((id) => [coinContract(id, network.passphrase), id]))
  const named = (contract = '') => {
    const id = ids.get(contract)
    return id ? { id, code: asset(id).code } : undefined
  }
  const coin = named(last.coin)
  if (!coin) return undefined
  if (call.function === 'claim') {
    const said = call.args[1] as number[]
    if (!Array.isArray(said) || said.length > used.length * 2) return undefined
    return { kind: 'earn', does: 'collect', coin, amount: `${last.least}`, ids: said }
  }
  const asked = call.args[3] as { address: string; amount: bigint; request_type: number }[] | undefined
  if (!Array.isArray(asked)) return undefined
  const frees = asked[0]?.request_type === FREES
  const both = frees ? asked.slice(1) : asked
  const comes = both.length > 1 && both[1]?.request_type === ASKS['take-back'] ? both[1] : undefined
  const asks = comes ? [...both.slice(0, 1), ...both.slice(2)] : both
  const [one, first] = [asks.at(-1), asks.length > 1 ? asks[0] : undefined]
  const back = comes && named(comes.address)
  const home = back && coins.find((c) => c.coin === comes.address)
  const does = DOES.find((d) => ASKS[d] === one?.request_type)
  const down = named(first?.address)
  if (!one || !does || one.address !== last.coin || !!first !== !!down || (first && does !== 'borrow'))
    return undefined
  if (comes && (does !== 'pay-back' || !home)) return undefined
  return {
    ...{ kind: 'earn', does, coin, amount: `${goesIn(does) ? one.amount : last.least}` },
    ...(down && first && { down: { coin: down, amount: `${first.amount}` } }),
    ...(((!goesIn(does) && one.amount === ALL) || home) && { all: true }),
    ...(back && home && { home: { coin: back, amount: `${home.least}` } }),
    ...(frees && { frees }),
  }
}
function vaultIn(network: Net, call: Said, last: Last): Earn | undefined {
  const found = Object.entries(VAULTS[network.id] ?? {}).find(([, v]) => v.at === call.contract)
  if (!found) return undefined
  const [vault, { coin: id, shares }] = [found[0] as VaultId, found[1]]
  const base = { kind: 'earn', vault, coin: { id, code: id === 'native' ? 'XLM' : asset(id).code } } as const
  const [units, second, third] = call.args.map(String) as [string, string, string]
  const out = { ...base, does: 'take-out', amount: `${last.least}` } as const
  if (shares)
    return call.function === 'deposit'
      ? { ...base, does: 'lend', amount: second, shares: third }
      : call.function === 'withdraw'
        ? { ...out, shares: second }
        : undefined
  if (call.function === 'deposit') return { ...base, does: 'lend', amount: units }
  if (call.function === 'withdraw') return out
  return call.function === 'redeem' ? { ...out, all: true, shares: units } : undefined
}

/** Read from Stellar's own trades, not from our server: its word is never proof. */
async function market(network: NetworkId, coins: string[]): Promise<Market> {
  if (network !== 'mainnet') return 'untraded'
  const now = await readPrices(network, coins)
  return Object.fromEntries(coins.map((c) => [c, now[c]?.usd]))
}
/** Our own rule for a loan, on what the pool, its prices and the market say at this moment. */
async function keepsApart(stellar: Stellar, guard: string, what: Earn) {
  if (what.does !== 'borrow' && what.does !== 'take-back') return
  const { borrows } = LEND[stellar.network.id]
  const pool = await readPool(stellar.network, guard)
  if (!risks(what, loanOf(pool, borrows))) return
  const both = ['native', borrows]
  const [prices, now] = await Promise.all([
    poolPrices(stellar, pool.oracle, both),
    market(stellar.network.id, both),
  ])
  const why = loanStops(pool, what, borrows, prices, now, Date.now())
  if (why) throw new WeStop(why)
}

/** What the pool says while a sale runs, and what it says when it's asked to call one off that isn't there. */
const [SELLING, NO_SALE] = [1212, 1200]
/**
 * The same with calling off a sale, or without it, when that's what the pool misses. Only Stellar knows at this moment
 * whether one runs, so it's asked and not remembered.
 */
const otherwise = (e: unknown, w: Earn, pool: string): Earn | undefined => {
  if (!(e instanceof Refused) || e.by !== pool || (w.does !== 'pay-back' && w.does !== 'put-down'))
    return undefined
  if (e.code === SELLING && !w.frees) return { ...w, frees: true }
  const { frees, ...plain } = w
  return e.code === NO_SALE && frees ? plain : undefined
}

/** So much of a thousand has to be left when a pot's price moves against them, or nothing happens. */
const LEFT = 995n
/** How many shares it's about: the least a pot gives for what goes in, or so many for what comes out. */
async function counted(stellar: Stellar, guard: string, w: Earn): Promise<Earn> {
  if (w.home && !w.home.gets) {
    const { coin, amount } = w.home
    return { ...w, home: { coin, amount: String((BigInt(amount) * LEFT) / 1_000n), gets: amount } }
  }
  const its = w.vault && VAULTS[stellar.network.id]?.[w.vault]
  // Any other vault takes dollars by themselves, except for all of it.
  if (w.shares || !its || !(its.shares || w.all)) return w
  const pot = (await readVaults(stellar.network, guard)).find((v) => v.id === w.vault)
  if (!pot?.share) throw new Error('The pot can’t be read')
  if (!its.shares) return { ...w, shares: String(pot.shares) }
  const [amount, keeps] = [Number(w.amount), pot.keeps ?? 0]
  if (goesIn(w.does))
    return { ...w, shares: String((BigInt(Math.floor((amount * (1 - keeps)) / pot.share)) * LEFT) / 1_000n) }
  const asked = BigInt(Math.ceil(amount / (1 - keeps) / pot.share))
  return { ...w, shares: String(w.all || asked > pot.shares ? pot.shares : asked) }
}

/** Tries it out for real. For everything there is, what would come out now is what the person reads. */
export async function prepareEarn(
  stellar: Stellar,
  p: { guard: string; owner: string; what: Earn; number?: ActionNumber },
) {
  const { guard, owner } = p
  const { network } = stellar
  const rule = p.what.vault ? undefined : keepsApart(stellar, guard, p.what)
  // Both are waited for below, whichever says no first.
  rule?.catch(() => undefined)
  const [number, asked] = await Promise.all([
    p.number ?? block(stellar).then(newNumber),
    counted(stellar, guard, p.what),
  ])
  // Everything there is, or so many shares: how much that makes is only known from trying it.
  const open = asked.does === 'collect' || (!goesIn(asked.does) && !!(asked.all || asked.shares))
  const tries = async (what: Earn) => {
    const tried = earnTree(network, { guard, what, ...(open && { least: 1n }) }, number)
    const dry = await dryRun(stellar, owner, tried)
    onlyThese(dry.result?.auth ?? [], [{ by: guard, tree: tried }])
    return { what, tried, dry }
  }
  const [{ what, tried, dry }] = await Promise.all([
    tries(asked).catch((e) => {
      const other = otherwise(e, asked, LEND[network.id].pool)
      if (!other) throw e
      return tries(other)
    }),
    rule,
  ])
  const done = { number, block: dry.latestLedger, at: Date.now() }
  if (what.pays) {
    // Lumens that stood behind the loan come back among the ones that weren't needed to pay it.
    const { home } = what
    const also = home?.coin.id === what.pays.coin.id ? BigInt(home.gets ?? home.amount) : 0n
    const [most, moves] = [BigInt(what.pays.amount), what.pays.moves]
    const { amount, costs } = costsNow(dry.result?.retval, most, moves, also)
    const now: Earn = { ...what, pays: { ...what.pays, amount, costs } }
    return { ...{ what: now, tree: earnTree(network, { guard, what: now }, number) }, ...done }
  }
  if (!open) return { ...{ what, tree: tried }, ...done }
  const comes = BigInt(broughtBy(dry.result?.retval) ?? 0)
  if (!comes) throw new Error('The dry run doesn’t say what comes out')
  const drifts = !!what.vault && !!VAULTS[network.id]?.[what.vault]?.shares
  const now: Earn = drifts
    ? { ...what, amount: String((comes * LEFT) / 1_000n), gets: String(comes) }
    : { ...what, amount: String(comes) }
  return { ...{ what: now, tree: earnTree(network, { guard, what: now }, number) }, ...done }
}

/** What the pool would pay on top right now, from a dry run. It pays nothing for most coins, most of the time. */
export async function rewards(stellar: Stellar, guard: string, ids: number[]): Promise<bigint> {
  if (!ids.length) return 0n
  const args = [address(guard), list(ids.map(u32)), address(guard)]
  const call = { contract: LEND[stellar.network.id].pool, function: 'claim', args, inside: [] }
  const { result } = await dryRun(stellar, NOBODY, call)
  return result ? read<bigint>(result.retval) : 0n
}

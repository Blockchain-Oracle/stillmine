/**
 * Lending to one pool, and borrowing from it. What's lent belongs to the person's guard there, so only their passkey
 * takes it out. Everything they read comes from Stellar itself.
 */
import {
  type ActionNumber,
  asset,
  block,
  broughtBy,
  coinContract,
  dryRun,
  guardCalls,
  NOBODY,
  newNumber,
  onlyThese,
  type Stellar,
  type Tree,
  WeStop,
} from '../chain/index.ts'
import { address, choice, i128, list, read, struct, u32 } from '../chain/value.ts'
import { LEND, type NetworkId } from '../config/index.ts'
import { type Earn, goesIn } from '../flow/action.ts'
import { readPrices } from '../read/price.ts'
import { loanOf, loanStops, type Market, type Priced, risks } from './check.ts'
import { poolCoins, readPool } from './read.ts'

export * from './check.ts'
export * from './read.ts'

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
/** More than there is. The pool gives what there is. */
const ALL = 2n ** 100n

/**
 * What the guard is asked to do. It takes the coins that go in, and hands over whatever comes out. `least`: what has to
 * come out at least, or nothing happens.
 */
export function earnTree(
  { id, passphrase }: Stellar['network'],
  { guard, what, least }: { guard: string; what: Earn; least?: bigint },
  number: ActionNumber,
): Tree {
  const { pool } = LEND[id]
  const at = (coin: string) => coinContract(coin, passphrase)
  const [coin, amount] = [at(what.coin.id), BigInt(what.amount)]
  if (what.does === 'collect') {
    const args = [address(guard), list((what.ids ?? []).map(u32)), address(guard)]
    const call = { contract: pool, function: 'claim', args }
    return guardCalls(guard).run(number, [{ coin, take: 0n, least: least ?? amount }], [call])
  }
  const goes = goesIn(what.does)
  const down = what.down && { coin: at(what.down.coin.id), amount: BigInt(what.down.amount) }
  const asks = (coin: string, amount: bigint, does: keyof typeof ASKS) =>
    struct({ address: address(coin), amount: i128(amount), request_type: u32(ASKS[does]) })
  // Paid back in full, a loan takes a fixed amount and the pool returns what's over. Taken out in full, it's "all".
  const asked = what.all && !goes ? ALL : amount
  const pays = [...(down ? [down] : []), ...(goes ? [{ coin, amount }] : [])]
  const requests = list([
    ...(down ? [asks(down.coin, down.amount, 'put-down')] : []),
    asks(coin, asked, what.does),
  ])
  const who = address(guard)
  return guardCalls(guard).run(
    number,
    [
      ...pays.map((p) => ({ coin: p.coin, take: p.amount, least: 0n })),
      ...(goes ? [] : [{ coin, take: 0n, least: least ?? amount }]),
    ],
    [{ contract: pool, function: 'submit', args: [who, who, who, requests] }],
    pays.map((p) => ({
      ...{ contract: p.coin, function: 'transfer', inside: [] },
      args: [who, address(pool), i128(p.amount)],
    })),
  )
}

/**
 * What a guard is asked to do with the pool, if it's one of ours. It's written out again from what it says and compared,
 * so there's no room in it for anything else.
 */
export function earnIn(
  network: Stellar['network'],
  tree: Tree,
): { what: Earn; contracts: string[] } | undefined {
  const [number, coins, calls] = tree.args.map((a) => read<unknown>(a)) as [
    ActionNumber,
    { coin: string; least: bigint }[],
    { function: string; args: unknown[] }[],
  ]
  const used = [...poolCoins(network.id), LEND[network.id].reward]
  const ids = new Map(used.map((id) => [coinContract(id, network.passphrase), id]))
  const named = (contract = '') => {
    const id = ids.get(contract)
    return id ? { id, code: asset(id).code } : undefined
  }
  const [call, out] = [calls[0], coins.at(-1)]
  if (!call || !out) return undefined
  const what = (): Earn | undefined => {
    const coin = named(out.coin)
    if (!coin) return undefined
    if (call.function === 'claim')
      return { kind: 'earn', does: 'collect', coin, amount: `${out.least}`, ids: call.args[1] as number[] }
    const asks = call.args[3] as { address: string; amount: bigint; request_type: number }[] | undefined
    const [last, first] = [asks?.at(-1), asks && asks.length > 1 ? asks[0] : undefined]
    const does = DOES.find((d) => ASKS[d] === last?.request_type)
    const down = named(first?.address)
    if (!last || !does || last.address !== out.coin || !!first !== !!down || (first && does !== 'borrow'))
      return undefined
    return {
      ...{ kind: 'earn', does, coin, amount: `${goesIn(does) ? last.amount : out.least}` },
      ...(down && first && { down: { coin: down, amount: `${first.amount}` } }),
      ...(!goesIn(does) && last.amount === ALL && { all: true }),
    }
  }
  const is = what()
  if (!is || BigInt(is.amount) <= 0n || BigInt(is.down?.amount ?? 1) <= 0n) return undefined
  if ((is.ids?.length ?? 0) > used.length * 2) return undefined
  const again = earnTree(network, { guard: tree.contract, what: is }, number)
  if (list(again.args).toXdr('base64') !== list(tree.args).toXdr('base64')) return undefined
  return { what: is, contracts: coins.map((c) => c.coin) }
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

/** Tries it out for real. For everything there is, what would come out now is what the person reads. */
export async function prepareEarn(
  stellar: Stellar,
  p: { guard: string; owner: string; what: Earn; number?: ActionNumber },
) {
  const { guard, owner, what } = p
  const rule = keepsApart(stellar, guard, what)
  // Both are waited for below, whichever says no first.
  rule.catch(() => undefined)
  const number = p.number ?? newNumber(await block(stellar))
  const open = what.does === 'collect' || (what.all && what.does !== 'pay-back')
  const tried = earnTree(stellar.network, { guard, what, ...(open && { least: 1n }) }, number)
  const [dry] = await Promise.all([dryRun(stellar, owner, tried), rule])
  onlyThese(dry.result?.auth ?? [], [{ by: guard, tree: tried }])
  if (!open) return { what, tree: tried, number, block: dry.latestLedger, at: Date.now() }
  const comes = BigInt(broughtBy(dry.result?.retval) ?? 0)
  if (!comes) throw new Error('The dry run doesn’t say what comes out')
  const now: Earn = { ...what, amount: String(comes) }
  return {
    ...{ what: now, tree: earnTree(stellar.network, { guard, what: now }, number) },
    ...{ number, block: dry.latestLedger, at: Date.now() },
  }
}

/** What the pool would pay on top right now, from a dry run. It pays nothing for most coins, most of the time. */
export async function rewards(stellar: Stellar, guard: string, ids: number[]): Promise<bigint> {
  if (!ids.length) return 0n
  const args = [address(guard), list(ids.map(u32)), address(guard)]
  const call = { contract: LEND[stellar.network.id].pool, function: 'claim', args, inside: [] }
  const { result } = await dryRun(stellar, NOBODY, call)
  return result ? read<bigint>(result.retval) : 0n
}

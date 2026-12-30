/**
 * Betting on a round of Up or Down. The money goes into our own contract, which nobody can change, and comes back to the
 * person's own address when it's over. Whatever coin they pay with, the round is in dollars: another one is changed to
 * exactly as many as the bet takes, in the same approval.
 */
import { xdr } from '@stellar/stellar-sdk'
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
import { address, choice, i128, list, read, struct, symbol, u32, u128 } from '../chain/value.ts'
import { EXCHANGE, ROUND, ROUNDS } from '../config/index.ts'
import type { Bet } from '../flow/action.ts'
import { atMost } from '../swap/check.ts'
import { isRound, type Round, type Sides } from './check.ts'

export * from './check.ts'
export * from './read.ts'

const u64 = (n: number) => xdr.ScVal.scvU64(BigInt(n))
export const roundValue = (r: Round) => list([symbol(r.coin), u32(r.minutes), u64(r.start)])

const leaf = (contract: string, name: string, args: xdr.ScVal[]): Tree => ({
  ...{ contract, function: name, args, inside: [] },
})
/** The contract's own words, as in `contracts/rounds`. All but `bet` can be called by anybody. */
export const roundCalls = (at: string) => ({
  bet: (who: string, r: Round, on: Sides, to: string) =>
    leaf(at, 'bet', [address(who), roundValue(r), i128(on.up), i128(on.down), address(to)]),
  mark: (coin: string, time: number) => leaf(at, 'mark', [symbol(coin), u64(time)]),
  end: (r: Round) => leaf(at, 'end', [roundValue(r)]),
  pay: (r: Round, people: string[]) => leaf(at, 'pay', [roundValue(r), list(people.map(address))]),
  collect: (to: string) => leaf(at, 'collect', [address(to)]),
})
/** What the contract is made with, once and for good. */
export const roundTerms = (t: { oracle: string; coin: string; house: string; most: bigint }) =>
  struct({
    ...{ oracle: address(t.oracle), coin: address(t.coin), house: address(t.house) },
    ...{ least: i128(ROUND.least), most: i128(t.most) },
  })

const theirs = (network: Stellar['network']) => {
  const its = ROUNDS[network.id]
  if (!its) throw new Error('There are no rounds on this network')
  return { ...its, dollars: coinContract(its.coin, network.passphrase) }
}

/** What the guard is asked to do. The bet is the guard's, and what comes of it goes to their own address. */
export const betTree = (
  network: Stellar['network'],
  p: { guard: string; owner: string; what: Bet },
  number: ActionNumber,
): Tree => treeOf(network, { ...p, give: coinContract(p.what.coin.id, network.passphrase) }, number)

/** `give`: the contract of the coin they pay with. Whoever reads a bet back knows no more of it than that. */
function treeOf(
  network: Stellar['network'],
  { guard, owner, what, give }: { guard: string; owner: string; what: Bet; give: string },
  number: ActionNumber,
): Tree {
  const { at, dollars } = theirs(network)
  const [me, puts] = [address(guard), BigInt(what.puts)]
  const on = { up: 0n, down: 0n, [what.side]: puts }
  const bet = roundCalls(at).bet(guard, what.round, on, owner)
  const pays = (coin: string, to: string, units: bigint) =>
    leaf(coin, 'transfer', [me, address(to), i128(units)])
  const run = (coins: Coin[], calls: Call[], inside: Tree[]) =>
    guardCalls(guard).run(number, coins, calls, inside)
  if (!what.way) return run([{ coin: dollars, take: puts, least: 0n }], [bet], [pays(dollars, at, puts)])
  const { router } = EXCHANGE[network.id]
  const most = BigInt(what.amount)
  const change = {
    ...{ contract: router, function: 'swap_chained_strict_receive' },
    args: [me, xdr.ScVal.fromXdr(what.way.route, 'base64'), address(give), u128(puts), u128(most)],
  }
  return run(
    [
      { coin: give, take: most, least: 0n },
      { coin: dollars, take: 0n, least: 0n },
    ],
    [change, bet],
    [pays(give, router, most), pays(dollars, at, puts)],
  )
}

/**
 * The bet a guard is asked to make, if it's one. It's written out again from what it says and compared, so there's no
 * room in it for anything else.
 */
export function betIn(
  network: Stellar['network'],
  owner: string,
  tree: Tree,
): { what: Bet; contracts: string[]; through: string[] } | undefined {
  const its = ROUNDS[network.id]
  if (!its || tree.function !== 'run') return undefined
  const [number, coins, calls] = tree.args.map((a) => read<unknown>(a)) as [
    ActionNumber,
    { coin: string; take: bigint }[],
    { contract: string; function: string; args: unknown[] }[],
  ]
  const [bet, change] = [calls?.at(-1), calls && calls.length > 1 ? calls[0] : undefined]
  if (bet?.contract !== its.at || bet.function !== 'bet' || calls.length > 2) return undefined
  const [, said, up, down] = bet.args as [string, [string, number, bigint], bigint, bigint]
  if (!Array.isArray(said) || typeof up !== 'bigint' || typeof down !== 'bigint') return undefined
  const round = { coin: said[0], minutes: said[1], start: Number(said[2]) } as Round
  const first = coins?.[0]
  if (!isRound(round) || !first || up > 0n === down > 0n) return undefined
  const [code = ''] = its.coin.split(':')
  const plain = { kind: 'bet', round, side: up > 0n ? 'up' : 'down', puts: `${up || down}` } as const
  const through = change ? waysThrough(network, change.args[1], first.coin) : []
  if (!through) return undefined
  const what: Bet = change
    ? {
        ...plain,
        // Only its contract is known here. What it's called is for the wallet to say.
        ...{ coin: { id: first.coin, code: '' }, amount: `${first.take}` },
        way: { route: wayIn(tree) ?? '', costs: `${first.take}`, moves: 0 },
      }
    : { ...plain, coin: { id: its.coin, code }, amount: plain.puts }
  if (BigInt(what.amount) <= 0n) return undefined
  try {
    const again = treeOf(network, { guard: tree.contract, owner, what, give: first.coin }, number)
    if (list(again.args).toXdr('base64') !== list(tree.args).toXdr('base64')) return undefined
  } catch {
    return undefined
  }
  return { what, contracts: coins.map((c) => c.coin), through }
}

/** The coins on the way from theirs to the round's dollars. Nothing if it isn't a way we take. */
function waysThrough(network: Stellar['network'], way: unknown, from: string): string[] | undefined {
  const { dollars } = theirs(network)
  if (!Array.isArray(way) || way.length > Math.max(...EXCHANGE[network.id].pools)) return undefined
  const all = way.map((pool) => (Array.isArray(pool) ? String(pool[2]) : ''))
  return all.at(-1) === dollars && from !== dollars ? all : undefined
}

/** The way through the exchange, in the bytes it came in. */
function wayIn(tree: Tree): string | undefined {
  const calls = tree.args[2]
  const one = calls?.type === 'scvVec' ? calls.value?.[0] : undefined
  const args = one?.type === 'scvMap' && one.value?.find((x) => read<string>(x.key) === 'args')?.val
  return args && args.type === 'scvVec' ? args.value?.[1]?.toXdr('base64') : undefined
}

/** Tries it out for real. Paid with another coin, what it costs now is what the person reads. */
export async function prepareBet(
  stellar: Stellar,
  p: { guard: string; owner: string; what: Bet; number?: ActionNumber },
) {
  const { guard, owner, what } = p
  const number = p.number ?? newNumber(await newest(stellar))
  const tried = betTree(stellar.network, { guard, owner, what }, number)
  const dry = await dryRun(stellar, owner, tried)
  onlyThese(dry.result?.auth ?? [], [{ by: guard, tree: tried }])
  const done = { number, block: dry.latestLedger, at: Date.now() }
  if (!what.way) return { ...{ what, tree: tried }, ...done }
  const [has, spare] = [BigInt(what.amount), spareOf(dry.result?.retval)]
  if (spare === undefined) throw new Error('The dry run doesn’t say what it costs')
  const costs = has - BigInt(spare)
  const most = atMost(costs, what.way.moves)
  const now: Bet = {
    ...{ ...what, amount: String(most < has ? most : has) },
    way: { ...what.way, costs: String(costs) },
  }
  return { ...{ what: now, tree: betTree(stellar.network, { guard, owner, what: now }, number) }, ...done }
}

/** The name of a record of the contract, for whoever keeps it awake. */
export const potKey = (r: Round) => choice('Pot', roundValue(r))

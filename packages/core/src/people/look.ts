/** Everything there is to know about an address before anyone pays it. */
import { accountOf, isContract } from '../address.ts'
import { FACTORY_CODE, GUARD_CODES, NETWORKS, type NetworkId } from '../config/index.ts'
import { readAccount } from '../read/index.ts'
import { readMemoKind } from '../read/memo.ts'
import type { Receiver } from '../send/check.ts'
import type { OurServer } from '../server/index.ts'

export interface Looked extends Receiver {
  /** The kind of memo everyone else sends there. */
  memoKind?: 'id' | 'text'
}

/** How long to look at what others send there, before going on without. */
const HABIT = 4_000

/**
 * Fails only if the address itself couldn't be read. A list that's away is said, never taken for "nobody". It asks
 * the public servers, even for someone with their own: one that hides "needs a memo" would lose the money. And ours
 * never hears who's about to be paid.
 */
export async function lookUp(
  p: { network: NetworkId; to: string; server: OurServer },
  signal?: AbortSignal,
): Promise<Looked> {
  const { network, server } = p
  if (isContract(p.to)) return { opened: true, coins: [], memo: false, contract: await whatIs(network, p.to) }
  const to = accountOf(p.to)
  // The lists are about real money. On the test network they'd only get in the way.
  const real = network === 'mainnet'
  const [a, known] = await Promise.all([
    readAccount(NETWORKS[network], to, signal),
    real ? server.known(to).catch(() => 'unknown' as const) : undefined,
  ])
  const wants = a.memo || (known !== 'unknown' && !!known?.memo)
  const enough = AbortSignal.any([AbortSignal.timeout(HABIT), ...(signal ? [signal] : [])])
  const memoKind = wants
    ? await readMemoKind(NETWORKS[network], to, enough).catch(() => undefined)
    : undefined
  return {
    opened: a.opened,
    coins: a.coins.map((c) => c.id),
    memo: a.memo,
    ...(known && { known }),
    ...(memoKind && { memoKind }),
  }
}

/** A contract that isn't there loses the money. So does one that can't give it back: a coin itself, or any guard. */
async function whatIs(network: NetworkId, contract: string): Promise<NonNullable<Receiver['contract']>> {
  const [{ connect, codeOf }] = await Promise.all([import('../chain/index.ts')])
  const code = await codeOf(connect(NETWORKS[network]), contract)
  if (!code) return 'missing'
  return code === 'coin' || GUARD_CODES.includes(code) || code === FACTORY_CODE ? 'stuck' : 'fine'
}

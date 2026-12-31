/** Sending a coin: a dry run while the person reads the review, then one approval. Loads Stellar's library. */
import { Keypair, type xdr } from '@stellar/stellar-sdk'
import {
  type ActionNumber,
  approval,
  block,
  coinContract,
  dryRun,
  fills,
  gift,
  guardCalls,
  hostFunction,
  newNumber,
  onlyThese,
  payment,
  type Stellar,
  signHome,
  signPapers,
  type Tree,
  withOldKey,
  withQuantumKey,
} from '../chain/index.ts'
import { fromHex, hex, random } from '../chain/value.ts'
import { BLOCKS } from '../config/index.ts'
import { type Job, needsHelper, type Proof, type Send, type What } from '../flow/action.ts'
import { helperSeed, type Keys } from '../keys/derive.ts'
import { prepareSwap } from '../swap/index.ts'

export * from './check.ts'
export * from './receiver.ts'

export interface Prepared {
  what: What
  tree: Tree
  number: ActionNumber
  /** The newest block when this was checked. */
  block: number
  at: number
  /** The same once more with the newest price, for the moment they've said yes. Only a market that wants one signed. */
  fresh?: () => Promise<Tree>
}

/** `number` is kept when this is another try of the same payment. */
export async function prepareSend(
  stellar: Stellar,
  p: { guard: string; owner: string; what: What; number?: ActionNumber },
): Promise<Prepared> {
  const { what } = p
  if (what.kind === 'swap') return prepareSwap(stellar, { ...p, what })
  if (what.kind === 'earn') return (await import('../earn/index.ts')).prepareEarn(stellar, { ...p, what })
  if (what.kind === 'out') return (await import('../across/index.ts')).prepareOut(stellar, { ...p, what })
  if (what.kind === 'bet') return (await import('../rounds/index.ts')).prepareBet(stellar, { ...p, what })
  if (what.kind === 'trade') return (await import('../trade/index.ts')).prepareTrade(stellar, { ...p, what })
  const number = p.number ?? newNumber(await block(stellar))
  if (what.kind === 'send' && needsHelper(what)) return prepareHelped(stellar, { ...p, what, number })
  const { guard, owner } = p
  const call =
    what.kind === 'give'
      ? gift({ item: what.item, guard, owner, to: what.to })
      : payment({
          coin: coinContract(what.coin.id, stellar.network.passphrase),
          ...{ guard, owner, to: what.to, amount: BigInt(what.amount) },
        })
  const tree = guardCalls(guard).run(number, [], [call])
  const dry = await dryRun(stellar, p.owner, tree)
  onlyThese(dry.result?.auth ?? [], [{ by: p.guard, tree }])
  return { what, tree, number, block: dry.latestLedger, at: Date.now() }
}

/** The real one-time address needs the passkey, so a stand-in tries it out. Stellar treats every new address alike. */
async function prepareHelped(
  stellar: Stellar,
  p: { guard: string; owner: string; what: Send; number: ActionNumber },
): Promise<Prepared> {
  const { what, number, guard, owner } = p
  const helper = Keypair.random().publicKey()
  const { tree, room } = fills({ guard, owner, helper, what }, number, stellar.network.passphrase)
  const dry = await dryRun(stellar, owner, tree, [], !!room)
  onlyThese(dry.result?.auth ?? [], [{ by: guard, tree }, ...(room ? [{ by: helper, tree: room }] : [])])
  return { what, tree, number, block: dry.latestLedger, at: Date.now() }
}

/** The key of a payment's one-time address. The same every time it's asked for. */
export function helperKey(keys: Keys, number: string): Keypair {
  const seed = helperSeed(keys.sealing, number)
  try {
    return Keypair.fromRawEd25519Seed(seed)
  } finally {
    seed.fill(0)
  }
}

/**
 * The same for a payment through a one-time address: that one agrees too, and signs all it will ever do. By link, it only
 * signs its way home, because whoever has the link says where it goes.
 */
export function approveHelped(
  stellar: Stellar,
  p: Pick<Prepared, 'what' | 'number'>,
  { guard, owner }: { guard: string; owner: string },
  keys: Keys,
  newest: number,
): Job {
  const { passphrase } = stellar.network
  const { what, number } = p
  if (what.kind !== 'send') throw new Error('Only money goes through a one-time address')
  const key = helperKey(keys, hex(number.random))
  const helper = key.publicKey()
  const { tree, room } = fills({ guard, owner, helper, what }, number, passphrase)
  const job = approve(stellar, { tree, number }, guard, keys, newest)
  const approvals = [
    ...job.approvals,
    ...(room ? [base64(withOldKey(approval(helper, room, job.proof.until), key, passphrase))] : []),
  ]
  const money = { helper, coin: what.coin.id, amount: what.amount }
  if (what.link) {
    const link = { ...money, until: what.link, from: newest }
    return { ...job, approvals, link: { ...link, papers: signHome({ ...link, owner }, key, passphrase) } }
  }
  const errand = { ...money, to: what.to, ...(what.memo && { memo: what.memo }) }
  const papers = signPapers({ ...errand, owner }, key, newest, passphrase)
  return { ...job, approvals, onward: { ...errand, ...papers, word: hex(random(16)) } }
}

/** After Face ID. What comes out can be carried by anyone and changed by nobody. */
export function approve(
  stellar: Stellar,
  p: Pick<Prepared, 'tree' | 'number'>,
  guard: string,
  keys: Keys,
  newest: number,
): Job {
  const { passphrase, id: network } = stellar.network
  const a = approval(guard, p.tree, newest + BLOCKS.approval)
  const id = hex(p.number.random)
  return {
    id,
    network,
    call: base64(hostFunction(p.tree)),
    approvals: [base64(withQuantumKey(a, keys, passphrase))],
    proof: { by: 'mark', guard, made: p.number.made, random: id, until: a.until },
  }
}

/** The number an earlier try carried. Another try must keep it, so that only one of them can pay. */
export function numberIn(p: Proof): ActionNumber {
  if (p.by !== 'mark') throw new Error('This kind can’t be tried again')
  return { made: p.made, random: fromHex(p.random) }
}

const base64 = (x: xdr.HostFunction | xdr.SorobanAuthorizationEntry) => x.toXdr('base64')

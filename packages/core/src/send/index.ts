/** Sending a coin: a dry run while the person reads the review, then one approval. Loads Stellar's library. */
import type { xdr } from '@stellar/stellar-sdk'
import {
  type ActionNumber,
  approval,
  block,
  coinContract,
  dryRun,
  guardCalls,
  hostFunction,
  newNumber,
  onlyThese,
  payment,
  type Stellar,
  type Tree,
  withQuantumKey,
} from '../chain/index.ts'
import { fromHex, hex } from '../chain/value.ts'
import { BLOCKS } from '../config/index.ts'
import type { Job, Proof, Send } from '../flow/action.ts'
import type { KeyPair } from '../keys/derive.ts'

export * from './check.ts'

export interface Prepared {
  what: Send
  tree: Tree
  number: ActionNumber
  /** The newest block when this was checked. */
  block: number
  at: number
}

/** `number` is kept when this is another try of the same payment. */
export async function prepareSend(
  stellar: Stellar,
  p: { guard: string; owner: string; what: Send; number?: ActionNumber },
): Promise<Prepared> {
  const { what } = p
  const number = p.number ?? newNumber(await block(stellar))
  const coin = coinContract(what.coin.id, stellar.network.passphrase)
  const tree = guardCalls(p.guard).run(
    number,
    [],
    [payment({ coin, guard: p.guard, owner: p.owner, to: what.to, amount: BigInt(what.amount) })],
  )
  const dry = await dryRun(stellar, p.owner, tree)
  onlyThese(dry.result?.auth ?? [], [{ by: p.guard, tree }])
  return { what, tree, number, block: dry.latestLedger, at: Date.now() }
}

/** After Face ID. What comes out can be carried by anyone and changed by nobody. */
export function approve(
  stellar: Stellar,
  p: Pick<Prepared, 'tree' | 'number'>,
  guard: string,
  key: KeyPair,
  newest: number,
): Job {
  const { passphrase, id } = stellar.network
  const a = approval(guard, p.tree, newest + BLOCKS.approval)
  const random = hex(p.number.random)
  return {
    id: random,
    network: id,
    call: base64(hostFunction(p.tree)),
    approvals: [base64(withQuantumKey(a, key, passphrase))],
    proof: { by: 'mark', guard, made: p.number.made, random, until: a.until },
  }
}

/** The number an earlier try carried. Another try must keep it, so that only one of them can pay. */
export function numberIn(p: Proof): ActionNumber {
  if (p.by !== 'mark') throw new Error('This kind can’t be tried again')
  return { made: p.made, random: fromHex(p.random) }
}

const base64 = (x: xdr.HostFunction | xdr.SorobanAuthorizationEntry) => x.toXdr('base64')

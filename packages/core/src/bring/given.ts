/** Permissions people give on Stellar: who may take what from whom. Read from what they signed, or from its log. */
import { Address, scValToNative, xdr } from '@stellar/stellar-sdk'
import { symbol } from '../chain/value.ts'

/** A permission someone once gave. Whether it still works is asked later. */
export interface Given {
  /** The coin or collection it's for. */
  contract: string
  to: string
  /** A coin up to an amount, a whole collection, or one item of it. */
  of: 'coin' | 'collection' | 'item'
  /** Which item, in Stellar's own bytes. */
  item?: string
}
export type GivenBy = Given & { from: string }

/** What an address signed for others to do, and which contracts it called. */
export interface Signed {
  given: Given[]
  contracts: string[]
}

const isAddress = (v?: xdr.ScVal): v is Extract<xdr.ScVal, { type: 'scvAddress' }> => v?.type === 'scvAddress'
const said = (v: xdr.ScVal) => String(scValToNative(v))

/** Everything in one transaction that `owner` agreed to. */
export function signedIn(envelope: string, owner: string): Signed {
  const all: Signed = { given: [], contracts: [] }
  const e = xdr.TransactionEnvelope.fromXdr(envelope, 'base64')
  if (e.type === 'envelopeTypeTxV0') return all
  const { tx } = e.type === 'envelopeTypeTxFeeBump' ? e.value.tx.innerTx.value : e.value
  for (const o of tx.operations) {
    if (o.body.type !== 'invokeHostFunction') continue
    for (const { rootInvocation } of o.body.value.auth) walk(rootInvocation, owner, all)
  }
  return all
}

/** Stellar makes the signer list every call inside a call, so this finds them whatever the app is. */
function walk(i: xdr.SorobanAuthorizedInvocation, owner: string, all: Signed) {
  const f = i.function
  if (f.type === 'sorobanAuthorizedFunctionTypeContractFn') {
    const { contractAddress, functionName, args } = f.value
    const contract = Address.fromScAddress(contractAddress).toString()
    all.contracts.push(contract)
    const g = inCall(contract, String(functionName), args)
    if (g?.from === owner) all.given.push(plain(g))
  }
  for (const inside of i.subInvocations) walk(inside, owner, all)
}

function inCall(contract: string, name: string, args: readonly xdr.ScVal[]): GivenBy | undefined {
  const [from, to, third] = args
  if (!isAddress(from) || !isAddress(to)) return undefined
  const who = { contract, from: said(from), to: said(to) }
  if (name === 'approve_for_all') return { ...who, of: 'collection' }
  if (name !== 'approve' || !third) return undefined
  return third.type === 'scvI128'
    ? { ...who, of: 'coin' }
    : { ...who, of: 'item', item: third.toXdr('base64') }
}

const plain = ({ from: _, ...g }: GivenBy): Given => g

const topic = (name: string, who?: xdr.ScVal) => [
  symbol(name).toXdr('base64'),
  ...(who ? [who.toXdr('base64')] : []),
  '**',
]
/** What to ask Stellar's log for: permissions given by one address, or by everyone. */
export const givenFilter = (who?: xdr.ScVal) => [
  { type: 'contract' as const, topics: [topic('approve', who), topic('approve_for_all', who)] },
]

/** The same permission as the log tells it. */
export function inEvent(e: {
  contractId?: { toString(): string }
  topic: xdr.ScVal[]
  value: xdr.ScVal
}): GivenBy | undefined {
  const [name, from, third] = e.topic
  if (!e.contractId || !name || !third || !isAddress(from)) return undefined
  const who = { contract: e.contractId.toString(), from: said(from) }
  if (said(name) === 'approve_for_all')
    return isAddress(third) ? { ...who, to: said(third), of: 'collection' } : undefined
  if (isAddress(third)) return { ...who, to: said(third), of: 'coin' }
  // One item of a collection names the item first, and who may take it in the event's own data.
  const to = e.value.type === 'scvMap' && e.value.value?.find((x) => said(x.key) === 'approved')?.val
  return to && isAddress(to) ? { ...who, to: said(to), of: 'item', item: third.toXdr('base64') } : undefined
}

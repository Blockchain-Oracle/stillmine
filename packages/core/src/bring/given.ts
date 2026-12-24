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

/** One thing handed over, as its owner signed it. */
export interface Moved {
  contract: string
  to: string
  item: string
}
/** Every collectible that `owner` agreed to hand over in one transaction. */
export function movedIn(envelope: string, owner: string): Moved[] {
  const all: Moved[] = []
  each(envelope, (i) => {
    const f = i.function
    if (f.type !== 'sorobanAuthorizedFunctionTypeContractFn') return
    const { contractAddress, functionName, args } = f.value
    // `transfer(from, to, item)`, or `transfer_from(spender, from, to, item)`.
    const [from, to, item] = String(functionName) === 'transfer_from' ? args.slice(1) : args
    if (!/^transfer(_from)?$/.test(String(functionName)) || !isAddress(from) || !isAddress(to) || !item)
      return
    if (said(from) !== owner) return
    all.push({
      contract: Address.fromScAddress(contractAddress).toString(),
      to: said(to),
      item: item.toXdr('base64'),
    })
  })
  return all
}

/** Every call that somebody approved in one transaction. */
function each(envelope: string, see: (i: xdr.SorobanAuthorizedInvocation) => void) {
  const e = xdr.TransactionEnvelope.fromXdr(envelope, 'base64')
  if (e.type === 'envelopeTypeTxV0') return
  const { tx } = e.type === 'envelopeTypeTxFeeBump' ? e.value.tx.innerTx.value : e.value
  const deep = (i: xdr.SorobanAuthorizedInvocation) => {
    see(i)
    for (const inside of i.subInvocations) deep(inside)
  }
  for (const o of tx.operations)
    if (o.body.type === 'invokeHostFunction') for (const a of o.body.value.auth) deep(a.rootInvocation)
}

/** Everything in one transaction that `owner` agreed to. */
export function signedIn(envelope: string, owner: string): Signed {
  const all: Signed = { given: [], contracts: [] }
  // Stellar makes the signer list every call inside a call, so this finds them whatever the app is.
  each(envelope, (i) => {
    const f = i.function
    if (f.type !== 'sorobanAuthorizedFunctionTypeContractFn') return
    const { contractAddress, functionName, args } = f.value
    const contract = Address.fromScAddress(contractAddress).toString()
    all.contracts.push(contract)
    const g = inCall(contract, String(functionName), args)
    if (g?.from === owner) all.given.push(plain(g))
  })
  return all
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
/**
 * What to ask Stellar's log for: permissions given by one address, or by everyone. Naming the coins too would be exact,
 * but Stellar's servers then take twenty times as long and give up.
 */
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
  if (!e.contractId || !name || !isAddress(from)) return undefined
  const who = { contract: e.contractId.toString(), from: said(from) }
  const field = (called: string) =>
    e.value.type === 'scvMap' ? e.value.value?.find((x) => said(x.key) === called)?.val : undefined
  if (said(name) === 'approve_for_all') {
    // The standard's text puts who in the topics, the library everyone uses puts it in the data.
    const by = isAddress(third) ? third : field('operator')
    return by && isAddress(by) ? { ...who, to: said(by), of: 'collection' } : undefined
  }
  if (!third) return undefined
  if (isAddress(third)) {
    // A coin says how much, and an amount is a signed number. An item says which one.
    const [first] = e.value.type === 'scvVec' ? (e.value.value ?? []) : []
    const item = first && first.type !== 'scvI128' && first.type !== 'scvMap' ? first : undefined
    return {
      ...who,
      to: said(third),
      ...(item ? { of: 'item', item: item.toXdr('base64') } : { of: 'coin' }),
    }
  }
  // Here one item of a collection is named first, and who may take it in the event's own data.
  const to = field('approved')
  return to && isAddress(to) ? { ...who, to: said(to), of: 'item', item: third.toXdr('base64') } : undefined
}

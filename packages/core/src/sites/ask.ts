/**
 * What another site asks somebody to sign, read here and never taken from the site. First the paper itself: which steps
 * it has, and what each may take at most. Anything we can't put in words is refused, and so is anything that could keep
 * a right over the address once it's closed again. What it would do right now is asked in `dry.ts`.
 */
import { Address, type OperationRecord, StrKey, scValToNative, Transaction, xdr } from '@stellar/stellar-sdk'
import { accountOf } from '../address.ts'
import type { Tree } from '../chain/guard.ts'
import { isItemId, itemNumber } from '../chain/items.ts'
import { readCall } from '../chain/stellar.ts'
import { hex } from '../chain/value.ts'
import { SITES } from '../config/index.ts'
import { toUnits } from '../money.ts'

/**
 * `unreadable`: we can't say what it would do. `protection`: it touches who controls the address, or our guard.
 * `keeps`: it would go on being allowed to take something. `not-yours`: nothing in it is this address's.
 * `too-dear`: its fee is more than anything here should cost. `again`: it can't be signed as it is, but the site can
 * make another.
 */
export type SiteNo = 'unreadable' | 'protection' | 'keeps' | 'not-yours' | 'too-dear' | 'fails' | 'again'
export class SiteStop extends Error {
  override name = 'SiteStop'
  readonly why: SiteNo
  constructor(why: SiteNo, detail: string = why) {
    super(detail)
    this.why = why
  }
}
const no = (why: SiteNo, detail?: string): never => {
  throw new SiteStop(why, detail)
}

/** `coin`: "native", "CODE:ISSUER", or a contract's address until somebody knows its name. */
export interface Moves {
  coin: string
  units: bigint
  /** Who gets it, where that's one address. */
  to?: string
  /** One thing of a collection, by its number, and not an amount. Empty if it doesn't say which one. */
  item?: string
}
export interface Asks {
  /** At most, for this address. */
  leaves: Moves[]
  /** At least. What a contract brings is only known from a dry run. */
  arrives: Moves[]
  /** Coins it could receive from now on, and no longer. */
  adds: string[]
  drops: string[]
  /** It stays there until somebody takes it, or until it's taken back. */
  offers: { sells: Moves; buys: Moves; over?: true }[]
  /** Each contract it calls in the address's name, and what it calls there. */
  calls: { contract: string; name: string }[]
  /** The most the address pays Stellar for it. Nothing, when somebody else does. */
  fee: bigint
  memo?: string
  /** Somebody else signed it before, or it's somebody else's own, so not a letter of it can be changed. */
  fixed: boolean
  /** Every address named in what it calls. Money that goes to one of these was sent there on purpose. */
  named: string[]
  /** What the address says yes to inside a contract's call. Each has to be used by the dry run, or it isn't signed. */
  agrees: Tree[]
}
export interface Paper extends Asks {
  t: Transaction
}

/** Names under which a contract lets somebody else act or take things later. */
const LETS = /approv|allow|permit|grant|operator|spender|signer|delegat|authoriz/i
type Step = OperationRecord

const id = (a: { isNative(): boolean; getCode(): string; getIssuer(): string | undefined }) =>
  a.isNative() ? 'native' : `${a.getCode()}:${a.getIssuer()}`

export function treeOf(i: xdr.SorobanAuthorizedInvocation): Tree {
  const { function: f, subInvocations } = i
  if (f.type !== 'sorobanAuthorizedFunctionTypeContractFn') return no('unreadable', 'makes a contract')
  const { contractAddress, functionName, args } = f.value
  return {
    contract: Address.fromScAddress(contractAddress).toString(),
    function: String(functionName),
    args: [...args],
    inside: subInvocations.map(treeOf),
  }
}
const all = (t: Tree): Tree[] => [t, ...t.inside.flatMap(all)]
const whose = (v: xdr.ScVal | undefined) =>
  v?.type === 'scvAddress' ? Address.fromScAddress(v.value).toString() : undefined
/** A signed number is an amount. Any other is one thing of a collection. */
function taken(v: xdr.ScVal | undefined): Pick<Moves, 'units' | 'item'> {
  if (v && isItemId(v)) return { units: 1n, item: itemNumber(v) }
  const units = v?.type === 'scvI128' ? (scValToNative(v) as bigint) : -1n
  return units < 0n ? no('unreadable', 'not an amount') : { units }
}
/** Every address somewhere inside a value. */
export function namedIn(v: xdr.ScVal): string[] {
  if (v.type === 'scvAddress') return [whose(v) as string]
  if (v.type === 'scvVec') return (v.value ?? []).flatMap(namedIn)
  if (v.type === 'scvMap') return (v.value ?? []).flatMap((x) => [...namedIn(x.key), ...namedIn(x.val)])
  return []
}

/** One call the address says yes to: what it may take of its coins, and whether it's one we refuse. */
function readNode(n: Tree, owner: string, guard: string, into: Asks) {
  const { contract, args } = n
  if (contract === guard) no('protection', 'calls the guard')
  if (LETS.test(n.function)) no('keeps', n.function)
  into.named.push(...args.flatMap(namedIn))
  if (n.function === 'transfer' && args.length === 3 && whose(args[0]) === owner) {
    const to = whose(args[1])
    into.leaves.push({ coin: contract, ...taken(args[2]), ...(to && { to }) })
  } else if (n.function === 'burn' && args.length === 2 && whose(args[0]) === owner)
    into.leaves.push({ coin: contract, ...taken(args[1]) })
  else into.calls.push({ contract, name: n.function })
}

function readContract(o: Extract<Step, { type: 'invokeHostFunction' }>, p: Who, into: Asks) {
  if (o.func.type !== 'hostFunctionTypeInvokeContract') no('unreadable', 'makes a contract')
  const call = readCall(o.func)
  const before = into.calls.length + into.leaves.length
  for (const { credentials: c, rootInvocation } of o.auth ?? []) {
    if (c.type === 'sorobanCredentialsSourceAccount') {
      const whole = treeOf(rootInvocation)
      into.agrees.push(whole)
      for (const n of all(whole)) readNode(n, p.owner, p.guard, into)
      continue
    }
    const by = 'address' in c.value ? c.value.address : c.value.addressCredentials.address
    // That needs a signature of its own inside the paper, and we only sign the paper.
    if (Address.fromScAddress(by).toString() === p.owner) no('unreadable', 'signs inside')
  }
  if (call.contract === p.guard) no('protection', 'calls the guard')
  if (LETS.test(call.function)) no('keeps', call.function)
  into.named.push(...call.args.flatMap(namedIn))
  // Nothing in it needs the address's yes. It's still called from here, and that's all there is to say.
  if (into.calls.length + into.leaves.length === before)
    into.calls.push({ contract: call.contract, name: call.function })
}

interface Who {
  owner: string
  guard: string
}
/** The steps that are this address's own. */
function readStep(o: Step, p: Who, into: Asks) {
  switch (o.type) {
    case 'payment':
      into.leaves.push({ coin: id(o.asset), units: toUnits(o.amount), to: o.destination })
      if (accountOf(o.destination) === p.owner)
        into.arrives.push({ coin: id(o.asset), units: toUnits(o.amount) })
      return
    case 'createAccount':
      into.leaves.push({ coin: 'native', units: toUnits(o.startingBalance), to: o.destination })
      return
    case 'pathPaymentStrictSend':
    case 'pathPaymentStrictReceive': {
      const [most, least] =
        o.type === 'pathPaymentStrictSend' ? [o.sendAmount, o.destMin] : [o.sendMax, o.destAmount]
      const mine = accountOf(o.destination) === p.owner
      into.leaves.push({
        ...{ coin: id(o.sendAsset), units: toUnits(most) },
        ...(!mine && { to: o.destination }),
      })
      if (mine) into.arrives.push({ coin: id(o.destAsset), units: toUnits(least) })
      return
    }
    case 'changeTrust': {
      if (!('getCode' in o.line)) return no('unreadable', 'a pool')
      into[toUnits(o.limit) > 0n ? 'adds' : 'drops'].push(id(o.line))
      return
    }
    case 'manageSellOffer':
    case 'createPassiveSellOffer':
    case 'manageBuyOffer': {
      const price = Number(o.price)
      const units = toUnits(o.type === 'manageBuyOffer' ? o.buyAmount : o.amount)
      const other = BigInt(Math.round(Number(units) * price))
      const [sells, buys] = o.type === 'manageBuyOffer' ? [other, units] : [units, other]
      into.offers.push({
        sells: { coin: id(o.selling), units: sells },
        buys: { coin: id(o.buying), units: buys },
        ...(units === 0n && { over: true as const }),
      })
      return
    }
    case 'invokeHostFunction':
      return readContract(o, p, into)
    // They only pay for somebody's things to be kept, or woken.
    case 'extendFootprintTtl':
    case 'restoreFootprint':
      return
    case 'setOptions':
    case 'accountMerge':
    case 'bumpSequence':
    case 'beginSponsoringFutureReserves':
    case 'endSponsoringFutureReserves':
    case 'allowTrust':
    case 'setTrustLineFlags':
      return no('protection', o.type)
    default:
      return no('unreadable', o.type)
  }
}

/** The same address can be written with a number behind it, and would then look like somebody else's. */
const plainly = (a: string | undefined) => !a || StrKey.isValidEd25519PublicKey(a)

function readAll(t: Transaction, p: Who): Asks {
  const into: Asks = {
    ...{ leaves: [], arrives: [], adds: [], drops: [], offers: [], calls: [], named: [], agrees: [] },
    ...{ fee: t.source === p.owner ? BigInt(t.fee) : 0n },
    fixed: t.signatures.length > 0 || t.source !== p.owner,
  }
  // The number its closing waits at is further on. A paper that may skip numbers could go past it, and then nobody
  // could close the address any more.
  if (
    t.minAccountSequence ||
    t.minAccountSequenceAge ||
    t.minAccountSequenceLedgerGap ||
    t.extraSigners?.length
  )
    no('protection', 'skips numbers')
  if (!plainly(t.source) || !t.operations.every((o) => plainly(o.source)))
    no('unreadable', 'numbered address')
  let mine = 0
  for (const o of t.operations) {
    if ((o.source ?? t.source) === p.owner) {
      mine++
      readStep(o, p, into)
    } else if (o.type === 'payment' && accountOf(o.destination) === p.owner)
      into.arrives.push({ coin: id(o.asset), units: toUnits(o.amount) })
    else if (o.type === 'invokeHostFunction') no('unreadable', 'somebody else’s call')
  }
  if (!mine) no('not-yours')
  if (into.fee > SITES.dearest) no('too-dear', String(into.fee))
  return into
}

const memoIn = ({ memo }: Transaction) => {
  if (memo.type === 'none' || memo.value === null) return undefined
  if (memo.type === 'hash' || memo.type === 'return') return hex(memo.value as Uint8Array)
  return typeof memo.value === 'string' ? memo.value : new TextDecoder().decode(memo.value as Uint8Array)
}

/** Reads a paper that a site handed over. `passphrase` says which network it's for: another one can't be read as this. */
export function readAsk(envelope: string, p: Who & { passphrase: string }): Paper {
  try {
    // The oldest way to write one. Nobody makes these anymore, and one can't be moved to another number.
    if (xdr.TransactionEnvelope.fromXdr(envelope, 'base64').type === 'envelopeTypeTxV0')
      no('unreadable', 'the oldest shape')
    const t = new Transaction(envelope, p.passphrase)
    const memo = memoIn(t)
    return { ...readAll(t, p), t, ...(memo && { memo }) }
  } catch (e) {
    // Whatever the library can't make sense of, neither can we.
    throw e instanceof SiteStop ? e : new SiteStop('unreadable', String((e as Error)?.message ?? e))
  }
}

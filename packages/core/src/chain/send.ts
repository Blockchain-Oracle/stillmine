/**
 * The paying side. Someone with a little XLM, usually our server, carries what the owner approved. It pays the fee
 * and can change nothing: every approval names exactly one action.
 */
import {
  Account,
  Address,
  type FeeBumpTransaction,
  type Keypair,
  Operation,
  rpc,
  scValToNative,
  type Transaction,
  TransactionBuilder,
  type xdr,
} from '@stellar/stellar-sdk'
import type { ReasonCode } from '../flow/action.ts'
import type { Tree } from './guard.ts'
import { hostFunction, type Stellar } from './stellar.ts'

/** Stellar would do it, and we don't: it breaks a rule of our own. */
export class WeStop extends Error {
  override name = 'WeStop'
  code: ReasonCode
  constructor(code: ReasonCode) {
    super(code)
    this.code = code
  }
}

/** Stellar said no, before or after sending. `detail` keeps its own words for "See details". */
export class Refused extends Error {
  override name = 'Refused'
  detail: string
  /** The contract that said no, and its own number for why. Every contract counts from one, so never read one alone. */
  by?: string
  code?: number
  /** The reasons in its log, in its own words, first one first. */
  said: string[]
  constructor(detail: string, events: xdr.DiagnosticEvent[] = []) {
    super(detail.split('\n')[0]?.slice(0, 200) ?? 'Refused')
    this.detail = detail
    this.said = events.flatMap(reasons)
    const first = firstError(events)
    if (first) {
      this.by = first.by
      this.code = first.code
    }
  }
}

/** An error's log entry holds a sentence, alone or first in a list. */
function reasons({ event }: xdr.DiagnosticEvent): string[] {
  const { topics, data } = event.body.value
  if (topics[0]?.type !== 'scvSymbol' || String(topics[0].value) !== 'error') return []
  const said: unknown = scValToNative(data)
  return [said].flat().filter((x) => typeof x === 'string' && x.includes(' ')) as string[]
}

/** The error that started it. Later ones are only its echo in the contracts that called. */
function firstError(events: xdr.DiagnosticEvent[]) {
  for (const { event } of events) {
    const { topics } = event.body.value
    const [name, why] = topics
    if (!event.contractId || name?.type !== 'scvSymbol' || String(name.value) !== 'error') continue
    if (why?.type === 'scvError' && why.value.type === 'sceContract')
      return { by: Address.contract(event.contractId.toBytes()).toString(), code: Number(why.value.value) }
    return undefined
  }
  return undefined
}

/** Offered for a place in a block. Stellar charges what the block costs, usually far less. */
const INCLUSION = '100000'
/** Per operation, and above anything a waiting transaction offers itself. */
const MOST_FEE = '200000'

/** Stellar's own address of nobody. Good for asking, and it can't sign. */
export const NOBODY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF'

/** A dry run. With approvals it checks them for real; without, it says what must be approved. */
export async function dryRun(
  stellar: Stellar,
  payer: string,
  call: Tree,
  approved: xdr.SorobanAuthorizationEntry[] = [],
  /** Someone deeper inside the call has to agree too, not only who it's made to. */
  deeper = false,
) {
  const draft = new TransactionBuilder(new Account(payer, '0'), {
    fee: INCLUSION,
    networkPassphrase: stellar.network.passphrase,
  })
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: approved }))
    .setTimeout(0)
    .build()
  const answer = await stellar.ask((s) =>
    s.simulateTransaction(
      draft,
      undefined,
      approved.length ? 'enforce' : deeper ? 'record_allow_nonroot' : 'record',
    ),
  )
  if (rpc.Api.isSimulationError(answer)) throw new Refused(answer.error, answer.events)
  return answer
}

/** The transaction that carries a call, not signed yet. `most`: what it may cost, in smallest units. */
export async function draft(
  stellar: Stellar,
  from: string,
  number: bigint,
  call: Tree,
  approved: xdr.SorobanAuthorizationEntry[],
  seconds: number,
  most?: bigint,
): Promise<Transaction> {
  const answer = await dryRun(stellar, from, call, approved)
  if (most !== undefined && BigInt(answer.minResourceFee) > most) throw new Refused('It costs too much')
  return new TransactionBuilder(new Account(from, (number - 1n).toString()), {
    fee: INCLUSION,
    networkPassphrase: stellar.network.passphrase,
  })
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: approved }))
    .setSorobanData(answer.transactionData.build())
    .setTimeout(seconds)
    .build()
}

/**
 * Builds and signs the transaction that carries a call. `number` is the paying account's next one. `from`: that account,
 * when the key isn't its own.
 */
export async function carry(
  stellar: Stellar,
  payer: Keypair,
  number: bigint,
  call: Tree,
  approved: xdr.SorobanAuthorizationEntry[] = [],
  seconds = 120,
  from = payer.publicKey(),
  most?: bigint,
): Promise<Transaction> {
  const t = await draft(stellar, from, number, call, approved, seconds, most)
  t.sign(payer)
  return t
}

/**
 * What `payFor` may cost for this one, in smallest units. What a contract may use is written inside the transaction,
 * and whoever pays the fee pays that too, whatever the fee beside it says. Nothing if it can't be paid for at all.
 */
export function mostFor(inner: Transaction): bigint | undefined {
  const { ext } = (inner.toEnvelope().value as { tx: xdr.Transaction }).tx
  const inside = ext.type === 'sorobanData' ? ext.value.resourceFee : 0n
  const [each, steps] = [BigInt(MOST_FEE), BigInt(inner.operations.length)]
  if (inside < 0n || BigInt(inner.fee) > inside + each * steps) return undefined
  return inside + each * (steps + 1n)
}

/** Pays the fee for a transaction that already has its approvals, such as an opening or a renewal. */
export function payFor(
  stellar: Stellar,
  payer: Keypair,
  inner: Transaction,
  /** For each step. */
  fee = MOST_FEE,
): FeeBumpTransaction {
  const t = TransactionBuilder.buildFeeBumpTransaction(payer, fee, inner, stellar.network.passphrase)
  t.sign(payer)
  return t
}

/**
 * Whether a transaction somebody handed us would work right now, and the least its contract needs, in smallest units.
 * Nothing if it wouldn't: one that fails on Stellar costs its payer all the same.
 */
export async function wouldWork(stellar: Stellar, t: Transaction): Promise<bigint | undefined> {
  const answer = await stellar.ask((s) => s.simulateTransaction(t, undefined, 'enforce'))
  return rpc.Api.isSimulationError(answer) ? undefined : BigInt(answer.minResourceFee)
}

export interface Landed {
  hash: string
  block: number
  /** What the contract gave back. */
  value?: xdr.ScVal
  /** What it cost, in XLM's smallest unit. */
  fee: bigint
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** Sent again after this long without an answer. */
const AGAIN = 12_000

/** Sends and follows until Stellar has decided. Sending the same transaction twice is harmless. */
export async function send(
  stellar: Stellar,
  t: Transaction | FeeBumpTransaction,
  every = 500,
): Promise<Landed> {
  let sent = await stellar.ask((s) => s.sendTransaction(t))
  for (let i = 0; sent.status === 'TRY_AGAIN_LATER' && i < 10; i++) {
    await wait(1_000)
    sent = await stellar.ask((s) => s.sendTransaction(t))
  }
  if (sent.status === 'ERROR') throw new Refused(JSON.stringify(sent.errorResult?.toJson() ?? 'refused'))
  if (sent.status === 'TRY_AGAIN_LATER') throw new Error('Stellar is busy')
  for (let i = 0; i < 120_000 / every; i++) {
    const seen = await stellar.ask((s) => s.getTransaction(sent.hash))
    if (seen.status === 'SUCCESS')
      return {
        hash: sent.hash,
        block: seen.ledger,
        value: seen.returnValue,
        fee: BigInt(seen.resultXdr.feeCharged.toString()),
      }
    if (seen.status === 'FAILED') throw new Refused(JSON.stringify(seen.resultXdr.toJson()))
    await wait(every)
    // On a busy day Stellar can forget one it said yes to.
    if ((i + 1) % Math.ceil(AGAIN / every) === 0)
      await stellar.ask((s) => s.sendTransaction(t)).catch(() => undefined)
  }
  throw new Error('No answer from Stellar in two minutes')
}

/**
 * Changing a locked account. Its old key is off for good, so every change has to have been agreed to earlier:
 *
 *   lock      the old key's last act: agrees to four renewals and two openings, then switches itself off
 *   renewal   gives the guard its permissions again. Needs no key, only its block to be reached
 *   opening   brings in a one-time key. The spare one only works once the first has been used up
 *   middle    what the change is for, signed by the one-time key
 *   closing   takes the one-time key off, and agrees to four new renewals and the next openings
 *
 * An opening moves the account's number past every waiting renewal, so they die and the closing replaces them. The
 * closing is signed before the opening is sent, and handed to our server: if this device dies, it still gets closed.
 */
import {
  Account,
  type Asset,
  Keypair,
  Memo,
  Operation,
  rpc,
  SorobanDataBuilder,
  StrKey,
  Transaction,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import { BLOCKS, DEAREST, RENEWALS } from '../config/index.ts'
import { asOwner, onlyThese, Unexpected } from './approval.ts'
import { canSleep } from './awake.ts'
import { type Grant, guardCalls, type Tree } from './guard.ts'
import { appKey, strongKey, strongKeys, type WayIn, type Ways, wayMark } from './safe.ts'
import { type AccountState, hostFunction, type Stellar } from './stellar.ts'
import { fromHex, hex } from './value.ts'

/** Room in the account's own numbers. An opening comes after every renewal, a closing after everything in between. */
const TO_OPENING = 100n
const TO_CLOSING = 1_000n

/** What each signer may do. Two is needed to change the account, one to renew a permission or act for an app. */
const STRONG = 2
const WEAK = 1

/** Paid by our server on top of these. High enough that anyone could also send them without us. */
const FEE = '100000'
/** The most a renewal may cost, in XLM's smallest unit, and how much more for each coin. The rest comes back. */
const RENEWAL_FEE = 20_000_000n
const RENEWAL_FEE_EACH = 1_000_000n

export const closingNumber = (openingNumber: bigint) => openingNumber + TO_CLOSING
/** The first number free for a middle step, whichever way in was used. */
const middleNumber = (openingNumber: bigint) => openingNumber + TO_OPENING + 1n
export const numberOf = (t: Transaction) => BigInt(t.sequence)

/** A transaction that waits: valid from account number `after`, with no end, until the account passes `number`. */
function waiting(owner: string, number: bigint, after: bigint, passphrase: string, fee = FEE) {
  return new TransactionBuilder(new Account(owner, (number - 1n).toString()), {
    fee,
    networkPassphrase: passphrase,
    timebounds: { minTime: 0, maxTime: 0 },
  }).setMinAccountSequence(after.toString())
}

const addKey = (key: string, weight: number) =>
  Operation.setOptions({ signer: { ed25519PublicKey: key, weight } })
const agreeTo = (hash: Uint8Array, weight: number) =>
  Operation.setOptions({ signer: { preAuthTx: hash, weight } })

/** The old key at zero, and what each kind of change needs. */
const LOCKED = Operation.setOptions({
  masterWeight: 0,
  lowThreshold: WEAK,
  medThreshold: WEAK,
  highThreshold: STRONG,
})
export const LIMITS = [WEAK, WEAK, STRONG] as const

/** The number these ways were made for: where the account stands once the change that brings them is done. */
export const madeAt = ({ first }: Ways): bigint => BigInt(first.sequence) - TO_OPENING

/**
 * `base` is the account's number once it's locked or closed. A transaction that fails is used up all the same, and so
 * are the renewals before it. Without a second way in, one failure would lock the money away for good. One key comes
 * in where one paper goes out, so an opening never needs more XLM than the account already holds.
 */
export function openings(owner: string, base: bigint, secret: Uint8Array, passphrase: string): Ways {
  const way = (name: WayIn, number: bigint, after: bigint) =>
    waiting(owner, number, after, passphrase)
      .addMemo(Memo.hash(wayMark(secret, name)))
      .addOperation(addKey(strongKey(secret, name).publicKey(), STRONG))
      .build()
  const first = base + TO_OPENING
  return { first: way('first', first, base), spare: way('spare', first + TO_OPENING, first) }
}

/** The block a permission given now ends in. */
export const leaseEnd = (block: number) => block + BLOCKS.lease

export interface Renewal {
  transaction: Transaction
  /** First block it works in. */
  from: number
  until: number
}

interface Permits {
  owner: string
  guard: string
  grants: Grant[]
  block: number
}

/** Tried with an end that works today. What it reads and writes is the same later. */
async function dryRenew(stellar: Stellar, p: Permits) {
  const trial = guardCalls(p.guard).renew(p.owner, p.grants, leaseEnd(p.block))
  return dryStep(stellar, p.owner, trial)
}

/** The contract itself said no. */
class Fails extends Error {}

async function dryStep(stellar: Stellar, owner: string, call: Tree) {
  const draft = waiting(owner, 1n, 0n, stellar.network.passphrase)
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [] }))
    .build()
  const dry = await stellar.ask((s) => s.simulateTransaction(draft))
  if (rpc.Api.isSimulationError(dry)) throw new Fails(`${call.function}: ${dry.error}`)
  onlyThese(dry.result?.auth ?? [], [{ by: owner, tree: call }], owner)
  return dry.transactionData.build()
}

/** For something sent within minutes. The address may have to pay for it itself, so it asks for little more than it needs. */
const soon = (d: xdr.SorobanTransactionData) =>
  new SorobanDataBuilder(d)
    .setResources(
      more(d.resources.instructions),
      more(d.resources.diskReadBytes),
      more(d.resources.writeBytes),
    )
    .setResourceFee((d.resourceFee * 3n) / 2n)
    .build()

/**
 * For something sent after months. By then its contracts are asleep, and nobody can sign it again. So it says now that
 * they may be, which does no harm if they aren't, and brings what waking them takes.
 */
async function forLater(stellar: Stellar, d: xdr.SorobanTransactionData, coins: number) {
  const { instructions, diskReadBytes, writeBytes, footprint } = d.resources
  const { readOnly, readWrite } = footprint
  const sleeps = [...readOnly, ...readWrite].filter(canSleep)
  const { entries } = await stellar.ask((s) => s.getLedgerEntries(...sleeps))
  const size = entries.reduce((sum, e) => sum + e.key.toXdr().length + e.val.toXdr().length, 0)
  return () =>
    new xdr.SorobanTransactionData({
      ext: xdr.SorobanTransactionDataExt.resourceExt(
        new xdr.SorobanResourcesExtV0({ archivedSorobanEntries: sleeps.map((_, i) => i) }),
      ),
      resources: new xdr.SorobanResources({
        footprint: new xdr.LedgerFootprint({
          readOnly: readOnly.filter((k) => !canSleep(k)),
          readWrite: [...sleeps, ...readWrite.filter((k) => !canSleep(k))],
        }),
        // A little chance in each, so nobody can rebuild it from what's public and send it before us.
        // The dry run counts none of the waking. 30 million is under 0.01 XLM, and one that falls short is lost.
        instructions: 2 * instructions + 30_000_000 + chance(20),
        diskReadBytes: more(diskReadBytes + size) + 2_000 + chance(11),
        writeBytes: more(writeBytes + size) + 2_000 + chance(11),
      }),
      resourceFee: RENEWAL_FEE + BigInt(coins) * RENEWAL_FEE_EACH + BigInt(chance(16)),
    })
}
const more = (n: number) => Math.round(n * 1.5)
const chance = (bits: number) => (crypto.getRandomValues(new Uint32Array(1))[0] as number) >>> (32 - bits)

/**
 * Four renewals, 160 days apart. The guard must already be protecting this owner. `first`: an earlier block for the
 * first one, when the permissions standing now end sooner than new ones would. The others follow from there, so there's
 * never a day without permission.
 */
export async function renewals(
  stellar: Stellar,
  p: Permits & { base: bigint; every?: number; first?: number },
): Promise<Renewal[]> {
  const { renew } = guardCalls(p.guard)
  const data = await forLater(stellar, await dryRenew(stellar, p), p.grants.length)
  const every = p.every ?? BLOCKS.renewal
  const start = Math.min(p.block + every, Math.max(p.first ?? p.block + every, p.block))
  return Array.from({ length: RENEWALS }, (_, i) => {
    const from = start + i * every
    const until = leaseEnd(from)
    const call = renew(p.owner, p.grants, until)
    const number = p.base + BigInt(i + 1)
    const { passphrase } = stellar.network
    return {
      transaction: renewal(p.owner, number, p.base, passphrase, { from, call, data: data() }),
      from,
      until,
    }
  })
}

/**
 * Whether a waiting transaction is a renewal this wallet would have made itself: the same guard's permissions, for the
 * same coins, and nothing else. It's written again here, and has to come out the same. `base`: see `openings`.
 */
export function isRenewal(
  t: Transaction,
  p: { owner: string; guard: string; grants: Grant[]; base: bigint },
): boolean {
  const { ext } = (t.toEnvelope().value as { tx: xdr.Transaction }).tx
  if (ext.type !== 'sorobanData' || t.source !== p.owner) return false
  const from = t.ledgerBounds?.minLedger ?? 0
  const call = guardCalls(p.guard).renew(p.owner, p.grants, leaseEnd(from))
  // What it may use is taken from it as it is. Too little only makes that one fail.
  const same = renewal(p.owner, numberOf(t), p.base, t.networkPassphrase, { from, call, data: ext.value })
  return hex(same.hash()) === hex(t.hash())
}
const renewal = (
  owner: string,
  number: bigint,
  base: bigint,
  passphrase: string,
  { from, call, data }: { from: number; call: Tree; data: xdr.SorobanTransactionData },
) =>
  waiting(owner, number, base, passphrase)
    .setLedgerbounds(from, 0)
    .setSorobanData(data)
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [asOwner(call)] }))
    .build()

/** All that agreeing to a paper takes. Whoever has only this can't read it, and can't send it. */
export type Fingerprints = Record<WayIn, { hash(): Uint8Array }>

/** The old key's last act, all or nothing. `number` is the account's next one. */
export function lock(p: {
  owner: string
  number: bigint
  renewals: Transaction[]
  ways: Fingerprints
  /** Coins to be able to receive from now on. */
  accept: Asset[]
  passphrase: string
  /** How long it can still land. */
  seconds?: number
}): Transaction {
  const t = new TransactionBuilder(new Account(p.owner, (p.number - 1n).toString()), {
    fee: FEE,
    networkPassphrase: p.passphrase,
  })
  for (const asset of p.accept) t.addOperation(Operation.changeTrust({ asset }))
  for (const r of p.renewals) t.addOperation(agreeTo(r.hash(), WEAK))
  agreeToBoth(t, p.ways)
  return t
    .addOperation(LOCKED)
    .setTimeout(p.seconds ?? 120)
    .build()
}

const agreeToBoth = (t: TransactionBuilder, { first, spare }: Fingerprints) => {
  t.addOperation(agreeTo(first.hash(), STRONG)).addOperation(agreeTo(spare.hash(), STRONG))
}

/**
 * Signed for either way in: nobody can know yet which one it will be. Stellar turns down a signature it doesn't need,
 * so `signedFor` leaves the other out when it's sent.
 */
const forBoth = (t: Transaction, secret: Uint8Array) => {
  for (const key of strongKeys(secret)) t.sign(key)
  return t
}

/** As Stellar takes it now: with only the signature of the one-time key that's on the account. */
export function signedFor(t: Transaction, account: AccountState): Transaction {
  const keys = account.signers
    .filter((s) => s.kind === 'key' && s.weight >= STRONG)
    .map((s) => Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(fromHex(s.id))))
  const hash = t.hash()
  const one = t.signatures.find((s) => keys.some((k) => k.verify(hash, s.signature.toBytes())))
  const out = new Transaction(t.toXdr(), t.networkPassphrase)
  out.signatures.splice(0, out.signatures.length, ...(one ? [one] : []))
  return out
}

/** What every part of one change shares. */
export interface During {
  owner: string
  ways: Ways
  secret: Uint8Array
  account: AccountState
  passphrase: string
}

/** Where the numbers of this change start and end. Someone may have moved them on while the account was open. */
export function room({ ways, account }: Pick<During, 'ways' | 'account'>) {
  const first = numberOf(ways.first)
  const usual = closingNumber(first)
  const middle = middleNumber(first)
  const now = account.sequence
  return {
    after: first,
    middle: now >= middle ? now + 1n : middle,
    closing: now + 100n < usual ? usual : closingNumber(now),
  }
}

/**
 * The one-time keys go first. Stellar has already checked its signature by then, and it makes room: the new papers
 * never need more XLM than the old ones did. Then every other way of signing for this address, of any kind.
 */
function clear(t: TransactionBuilder, { account, secret }: During) {
  const keys = [...strongKeys(secret), appKey(secret)]
  for (const k of keys) t.addOperation(addKey(k.publicKey(), 0))
  const ours = keys.map((k) => hex(k.rawPublicKey()))
  for (const { kind, id } of account.signers) {
    if (kind === 'approved') t.addOperation(agreeTo(fromHex(id), 0))
    if (kind === 'hash') t.addOperation(Operation.setOptions({ signer: { sha256Hash: id, weight: 0 } }))
    if (kind === 'payload')
      t.addOperation(Operation.setOptions({ signer: { ed25519SignedPayload: id, weight: 0 } }))
    if (kind === 'key' && !ours.includes(id))
      t.addOperation(addKey(StrKey.encodeEd25519PublicKey(fromHex(id)), 0))
  }
}

/**
 * Ends a change. Signed before the opening goes out, with the account read just before. It works after either way in,
 * and puts the limits and the old key back as they should be, whatever happened while the account was open.
 */
export function closing(p: During & { renewals: Transaction[]; next: Ways }): Transaction {
  if (p.renewals.length < RENEWALS) throw new Error('A closing must refill every renewal')
  const { closing: number, after } = room(p)
  const t = waiting(p.owner, number, after, p.passphrase)
  clear(t, p)
  t.addOperation(LOCKED)
  for (const r of p.renewals) t.addOperation(agreeTo(r.hash(), WEAK))
  agreeToBoth(t, p.next)
  return forBoth(t.build(), p.secret)
}

/** Ends a wallet's life with us: a normal key takes over, and the limits are as Stellar first makes them. The old key
 * stays off. */
export function handOver(p: During & { to: string }): Transaction {
  const { closing: number, after } = room(p)
  const t = waiting(p.owner, number, after, p.passphrase)
  clear(t, p)
  t.addOperation(
    Operation.setOptions({ masterWeight: 0, lowThreshold: 0, medThreshold: 0, highThreshold: 0 }),
  ).addOperation(addKey(p.to, 1))
  return forBoth(t.build(), p.secret)
}

/** One middle step. `at` counts from zero. Losing one doesn't stop the next. */
const step = (p: During, at: number) => {
  const { middle, after } = room(p)
  return waiting(p.owner, middle + BigInt(at), after, p.passphrase)
}

/** Lets the address receive a coin. */
export const accepts = (p: During & { at: number; coin: Asset }): Transaction =>
  forBoth(
    step(p, p.at)
      .addOperation(Operation.changeTrust({ asset: p.coin }))
      .build(),
    p.secret,
  )

/** Ends that, for a coin with nothing in it. Stellar refuses it while there's any, or while something else needs it. */
export const forgets = (p: During & { at: number; coin: Asset }): Transaction =>
  forBoth(
    step(p, p.at)
      .addOperation(Operation.changeTrust({ asset: p.coin, limit: '0' }))
      .build(),
    p.secret,
  )

/**
 * Lets in the weak key, for as long as the address is open for another site. It can sign what a site asks for, and
 * Stellar itself refuses it anything about who controls the address.
 */
export const letsIn = (p: During & { at: number }): Transaction =>
  forBoth(
    step(p, p.at)
      .addOperation(addKey(appKey(p.secret).publicKey(), WEAK))
      .build(),
    p.secret,
  )

const callStep = (p: During & { at: number }, call: Tree, data: xdr.SorobanTransactionData) =>
  forBoth(
    step(p, p.at)
      .setSorobanData(data)
      .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [asOwner(call)] }))
      .build(),
    p.secret,
  )

/** Gives the guard its permissions again, now. */
export async function permits(
  stellar: Stellar,
  p: During & Permits & { at: number; until?: number },
): Promise<Transaction> {
  const call = guardCalls(p.guard).renew(p.owner, p.grants, p.until ?? leaseEnd(p.block))
  return callStep(p, call, soon(await dryRenew(stellar, p)))
}

/** One call of the account's own, such as ending a permission. */
export const does = async (stellar: Stellar, p: During & { call: Tree; at: number }): Promise<Transaction> =>
  callStep(p, p.call, soon(await dryStep(stellar, p.owner, p.call)))

/** A call on a stranger's contract, with what it may use. */
export interface Fair {
  call: Tree
  data: xdr.SorobanTransactionData
}
/**
 * Nothing if it doesn't work or costs more than it should, as the address may have to pay for it. What's weighed here is
 * what gets signed: a contract that gets dearer a moment later only makes its own step fail.
 */
export const fair = (stellar: Stellar, owner: string, call: Tree): Promise<Fair | undefined> =>
  dryStep(stellar, owner, call).then(
    (d) => {
      const data = soon(d)
      return data.resourceFee <= DEAREST ? { call, data } : undefined
    },
    (e) => {
      if (e instanceof Fails || e instanceof Unexpected) return undefined
      throw e
    },
  )
export const asWeighed = (p: During & { at: number }, { call, data }: Fair): Transaction =>
  callStep(p, call, data)

/** The strong key's own transactions during a change, such as accepting a new coin. */
export const during = (owner: string, number: bigint, passphrase: string) =>
  new TransactionBuilder(new Account(owner, (number - 1n).toString()), {
    fee: FEE,
    networkPassphrase: passphrase,
  }).setTimeout(120)

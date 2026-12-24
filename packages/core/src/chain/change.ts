/**
 * Changing a locked account. Its old key is off for good, so every change has to have been agreed to earlier:
 *
 *   lock      the old key's last act: agrees to four renewals and one opening, then switches itself off
 *   renewal   gives the guard its permissions again. Needs no key, only its block to be reached
 *   opening   brings in a one-time key
 *   closing   agrees to four new renewals and the next opening, and removes the one-time key
 *
 * An opening moves the account's number past every waiting renewal, so they die and the closing replaces them. The
 * closing is signed before the opening is sent, and handed to our server: if this device dies, it still gets closed.
 */
import {
  Account,
  type Asset,
  Operation,
  rpc,
  SorobanDataBuilder,
  type Transaction,
  TransactionBuilder,
} from '@stellar/stellar-sdk'
import { BLOCKS, RENEWALS } from '../config/index.ts'
import { asOwner, onlyThese } from './approval.ts'
import { type Grant, guardCalls } from './guard.ts'
import { appKey, strongKey } from './safe.ts'
import { type AccountState, hostFunction, type Stellar } from './stellar.ts'
import { fromHex, hex } from './value.ts'

/** Room in the account's own numbers. An opening comes after every renewal, a closing after everything an app did. */
const TO_OPENING = 100n
const TO_CLOSING = 1_000n

/** What each signer may do. Two is needed to change the account, one to renew a permission or act for an app. */
const STRONG = 2
const WEAK = 1

/** Paid by our server on top of these. High enough that anyone could also send them without us. */
const FEE = '100000'
/** The most a renewal may cost, in XLM's smallest unit, and for each coin past the first few. The rest comes back. */
const RENEWAL_FEE = 20_000_000n
const RENEWAL_FEE_EACH = 1_000_000n

export const closingNumber = (openingNumber: bigint) => openingNumber + TO_CLOSING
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

/** `base` is the account's number once it's locked or closed. */
export function opening(owner: string, base: bigint, secret: Uint8Array, passphrase: string): Transaction {
  return waiting(owner, base + TO_OPENING, base, passphrase)
    .addOperation(addKey(strongKey(secret).publicKey(), STRONG))
    .addOperation(addKey(appKey(secret).publicKey(), WEAK))
    .build()
}

/** The block a permission given now ends in. */
export const leaseEnd = (block: number) => block + BLOCKS.lease

export interface Renewal {
  transaction: Transaction
  /** First block it works in. */
  from: number
  until: number
}

/** Four renewals, 160 days apart. The guard must already be protecting this owner. */
export async function renewals(
  stellar: Stellar,
  p: { owner: string; guard: string; grants: Grant[]; base: bigint; block: number; every?: number },
): Promise<Renewal[]> {
  const { passphrase } = stellar.network
  const { renew } = guardCalls(p.guard)
  // Tried with an end that works today. What it reads and writes is the same later.
  const trial = renew(p.owner, p.grants, leaseEnd(p.block))
  const draft = waiting(p.owner, p.base + 1n, p.base, passphrase)
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(trial), auth: [] }))
    .build()
  const dry = await stellar.ask((s) => s.simulateTransaction(draft))
  if (rpc.Api.isSimulationError(dry)) throw new Error(`Renewal: ${dry.error}`)
  onlyThese(dry.result?.auth ?? [], [{ by: p.owner, tree: trial }], p.owner)

  // Room to spare, because prices and sizes can change before it's used.
  const used = dry.transactionData.build().resources
  const data = new SorobanDataBuilder(dry.transactionData.build())
    .setResources(more(used.instructions), more(used.diskReadBytes) + 2_000, more(used.writeBytes) + 2_000)
    .setResourceFee(RENEWAL_FEE + BigInt(p.grants.length) * RENEWAL_FEE_EACH)
    .build()

  return Array.from({ length: RENEWALS }, (_, i) => {
    const from = p.block + (i + 1) * (p.every ?? BLOCKS.renewal)
    const until = leaseEnd(from)
    // A random fee, so nobody else can rebuild the same transaction from what's public.
    const fee = 100_000 + (crypto.getRandomValues(new Uint16Array(1))[0] as number)
    const call = renew(p.owner, p.grants, until)
    const transaction = waiting(p.owner, p.base + BigInt(i + 1), p.base, passphrase, fee.toString())
      .setLedgerbounds(from, 0)
      .setSorobanData(data)
      .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [asOwner(call)] }))
      .build()
    return { transaction, from, until }
  })
}

const more = (n: number) => Math.round(n * 1.5)

/** The old key's last act, all or nothing. `number` is the account's next one. */
export function lock(p: {
  owner: string
  number: bigint
  renewals: Transaction[]
  opening: Transaction
  /** Coins to be able to receive from now on. */
  accept: Asset[]
  passphrase: string
}): Transaction {
  const t = new TransactionBuilder(new Account(p.owner, (p.number - 1n).toString()), {
    fee: FEE,
    networkPassphrase: p.passphrase,
  })
  for (const asset of p.accept) t.addOperation(Operation.changeTrust({ asset }))
  for (const r of p.renewals) t.addOperation(agreeTo(r.hash(), WEAK))
  return t
    .addOperation(agreeTo(p.opening.hash(), STRONG))
    .addOperation(
      Operation.setOptions({ masterWeight: 0, lowThreshold: 1, medThreshold: 1, highThreshold: STRONG }),
    )
    .setTimeout(120)
    .build()
}

/**
 * Ends a change. Signed before the opening goes out, with the account read just before: what's agreed to now, minus
 * the opening itself, is what dies.
 */
export function closing(p: {
  owner: string
  opening: Transaction
  secret: Uint8Array
  account: AccountState
  renewals: Transaction[]
  next: Transaction
  passphrase: string
}): Transaction {
  if (p.renewals.length < RENEWALS) throw new Error('A closing must refill every renewal')
  const live = hex(p.opening.hash())
  const number = closingNumber(numberOf(p.opening))
  const t = waiting(p.owner, number, numberOf(p.opening), p.passphrase)
  for (const s of p.account.signers)
    if (s.kind === 'approved' && s.id !== live) t.addOperation(agreeTo(fromHex(s.id), 0))
  // Every key an account keeps holds half an XLM, so the app's key goes before the new ones come.
  t.addOperation(addKey(appKey(p.secret).publicKey(), 0))
  for (const r of p.renewals) t.addOperation(agreeTo(r.hash(), WEAK))
  const strong = strongKey(p.secret)
  const signed = t
    .addOperation(agreeTo(p.next.hash(), STRONG))
    .addOperation(addKey(strong.publicKey(), 0))
    .build()
  signed.sign(strong)
  return signed
}

/** The strong key's own transactions during a change, such as accepting a new coin. */
export const during = (owner: string, number: bigint, passphrase: string) =>
  new TransactionBuilder(new Account(owner, (number - 1n).toString()), {
    fee: FEE,
    networkPassphrase: passphrase,
  }).setTimeout(120)

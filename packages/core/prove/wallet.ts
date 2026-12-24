/** The whole life of a wallet, in the order the app does it. */
import { sha256 } from '@noble/hashes/sha2.js'
import { concatBytes } from '@noble/hashes/utils.js'
import { Asset, type Keypair, Operation, type Transaction, TransactionBuilder } from '@stellar/stellar-sdk'
import {
  type AccountState,
  approval,
  block,
  closing,
  closingNumber,
  factoryCalls,
  type Grant,
  guardAddress,
  guardCalls,
  leaseEnd,
  liveSafe,
  lock,
  makeSafe,
  type NewKey,
  newNumber,
  newSecret,
  notReady,
  numberOf,
  openings,
  openSafe,
  payment,
  type Reader,
  type Renewal,
  readAccount,
  readGuard,
  renewals,
  safeValue,
  signedFor,
  strongKey,
  withOldKey,
} from '../src/chain/index.ts'
import { address, hex } from '../src/chain/value.ts'
import { BLOCKS, PAPERS } from '../src/config/index.ts'
import { sign } from '../src/keys/derive.ts'
import { fund, log, must, net, type Payer, type Person, stellar, XLM } from './kit.ts'

export interface Wallet {
  owner: string
  /** Kept only so a proof can play the thief. */
  oldKey: Keypair
  guard: string
  grants: Grant[]
  renewals: Renewal[]
}

/** A key's own yes to joining a guard. */
export const joins = (p: Person, guard: string): NewKey => ({
  key: p.signing.publicKey,
  proof: sign(concatBytes(address(guard).toXdr(), sha256(p.sealing.publicKey)), p.signing, 'belong'),
  to: p.sealing.publicKey,
})

export async function make(
  who: string,
  factory: string,
  payer: Payer,
  me: Person,
  others: Person[] = [],
  grants: Grant[] = [{ coin: XLM }],
  every?: number,
  /** Makes the first way in one that fails. Nothing we know of does that by itself anymore. */
  spoil = false,
): Promise<Wallet> {
  const oldKey = await fund()
  const owner = oldKey.publicKey()
  const guard = guardAddress(factory, me.name, 0, net.passphrase)
  const made = await payer.call(factoryCalls(factory).create(me.name, 0))
  log(who, `guard made, ${Number(made.fee) / 1e7} XLM`, made.hash)

  const [account, now] = await Promise.all([readAccount(stellar, owner), block(stellar)])
  const base = account.sequence + 1n
  const secret = newSecret()
  const ways = openings(owner, base, secret, net.passphrase)
  if (spoil) {
    const t = TransactionBuilder.cloneFrom(ways.first, { fee: '200000', networkPassphrase: net.passphrase })
    ways.first = t
      .addOperation(
        Operation.payment({ destination: payer.key.publicKey(), asset: Asset.native(), amount: '900000000' }),
      )
      .build()
  }
  const until = leaseEnd(now)
  const { guard: mine, owner: theirs } = guardCalls(guard).protect({
    owner,
    grants,
    until,
    safe: safeValue(
      makeSafe(
        ways,
        secret,
        [me, ...others].map((p) => p.reader),
      ),
    ),
    me: { key: sha256(me.signing.publicKey), to: me.sealing.publicKey },
    others: others.map((p) => joins(p, guard)),
  })
  const protectedBy = await payer.call(mine, [
    await me.approve(guard, mine),
    withOldKey(approval(owner, theirs, now + BLOCKS.approval), oldKey, net.passphrase),
  ])
  log(who, `protected, ${Number(protectedBy.fee) / 1e7} XLM`, protectedBy.hash)

  const wrong = await notReady(stellar, {
    guard,
    owner,
    keys: [me, ...others].map((p) => p.name),
    sealing: me.sealing,
    grants: grants.filter((g) => 'coin' in g && g.coin === XLM),
    until,
    ways,
  })
  must(`ready to lock (${wrong.join(', ')})`, wrong.length === 0)
  const waiting = await renewals(stellar, { owner, guard, grants, base, block: now, every })
  const off = lock({
    owner,
    number: base,
    renewals: waiting.map((r) => r.transaction),
    ways,
    accept: [],
    passphrase: net.passphrase,
  })
  off.sign(oldKey)
  const locked = await payer.waiting(off)
  log(who, `old key off, ${Number(locked.fee) / 1e7} XLM`, locked.hash)
  const after = await readAccount(stellar, owner)
  must('old key at zero', after.oldKey === 0)
  must('four renewals and two ways in', after.signers.filter((s) => s.kind === 'approved').length === PAPERS)
  return { owner, oldKey, guard, grants, renewals: waiting }
}

export async function pay(
  w: Wallet,
  payer: Payer,
  by: Person,
  to: string,
  amount: bigint,
  number = newNumber(0),
) {
  const n = number.made ? number : { ...number, made: await block(stellar) }
  const tree = guardCalls(w.guard).run(n, [], [payment({ coin: XLM, ...w, to, amount })])
  return { number: n, landed: await payer.call(tree, [await by.approve(w.guard, tree)]) }
}

/** The account as the first way in leaves it, for signing what comes next. */
const openedBy = (secret: Uint8Array) =>
  ({
    signers: [{ kind: 'key', id: hex(strongKey(secret, 'first').rawPublicKey()), weight: 2 }],
  }) as AccountState

/** What a device needs for a change, with nothing but its passkey. */
export async function reopen(w: Wallet, by: Person) {
  const [state, account] = await Promise.all([readGuard(stellar, w.guard), readAccount(stellar, w.owner)])
  if (!state) throw new Error('No guard')
  const live = liveSafe(state.safes, account.signers)
  if (!live) throw new Error('No live safe')
  return { ...openSafe(live, by.name, by.sealing, net.passphrase), state, account }
}

/** Everything that must exist before an opening goes out: the next safe is stored, the closing is signed. */
export async function prepare(
  w: Wallet,
  payer: Payer,
  by: Person,
  readers: Reader[],
  store: 'save' | { stay: string[] } = 'save',
  every?: number,
): Promise<{ open: Transaction; close: Transaction; secret: Uint8Array; waiting: Renewal[] }> {
  const { secret, ways, account } = await reopen(w, by)
  const open = ways.first
  const base = closingNumber(numberOf(open))
  const nextSecret = newSecret()
  const next = openings(w.owner, base, nextSecret, net.passphrase)
  const safe = safeValue(makeSafe(next, nextSecret, readers))
  const live = Array.from(open.hash(), (b) => b.toString(16).padStart(2, '0')).join('')
  const calls = guardCalls(w.guard)
  const tree = store === 'save' ? calls.save(live, safe) : calls.keepOnly(store.stay, live, safe)
  await payer.call(tree, [await by.approve(w.guard, tree)])
  const waiting = await renewals(stellar, { ...w, base, every, block: await block(stellar) })
  const close = closing({
    owner: w.owner,
    ways,
    secret,
    account,
    renewals: waiting.map((r) => r.transaction),
    next,
    passphrase: net.passphrase,
  })
  return { open, close: signedFor(close, openedBy(secret)), secret, waiting }
}

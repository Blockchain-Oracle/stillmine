/** The whole life of a wallet, in the order the app does it. */
import type { Keypair, Transaction } from '@stellar/stellar-sdk'
import {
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
  opening,
  openSafe,
  payment,
  type Reader,
  type Renewal,
  readAccount,
  readGuard,
  renewals,
  safeValue,
  withOldKey,
} from '../src/chain/index.ts'
import { address } from '../src/chain/value.ts'
import { BLOCKS } from '../src/config/index.ts'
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
  proof: sign(address(guard).toXdr(), p.signing, 'belong'),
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
): Promise<Wallet> {
  const oldKey = await fund()
  const owner = oldKey.publicKey()
  const guard = guardAddress(factory, me.name, 0, net.passphrase)
  const made = await payer.call(factoryCalls(factory).create(me.name, 0))
  log(who, `guard made, ${Number(made.fee) / 1e7} XLM`, made.hash)

  const [account, now] = await Promise.all([readAccount(stellar, owner), block(stellar)])
  const base = account.sequence + 1n
  const secret = newSecret()
  const first = opening(owner, base, secret, net.passphrase)
  const until = leaseEnd(now)
  const { guard: mine, owner: theirs } = guardCalls(guard).protect({
    owner,
    grants,
    until,
    safe: safeValue(
      makeSafe(
        first,
        secret,
        [me, ...others].map((p) => p.reader),
      ),
    ),
    to: me.sealing.publicKey,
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
    opening: first,
  })
  must(`ready to lock (${wrong.join(', ')})`, wrong.length === 0)
  const waiting = await renewals(stellar, { owner, guard, grants, base, block: now, every })
  const off = lock({
    owner,
    number: base,
    renewals: waiting.map((r) => r.transaction),
    opening: first,
    accept: [],
    passphrase: net.passphrase,
  })
  off.sign(oldKey)
  const locked = await payer.waiting(off)
  log(who, `old key off, ${Number(locked.fee) / 1e7} XLM`, locked.hash)
  const after = await readAccount(stellar, owner)
  must('old key at zero', after.oldKey === 0)
  must('five agreed transactions', after.signers.filter((s) => s.kind === 'approved').length === 5)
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
  store: 'save' | { remove: string } = 'save',
): Promise<{ open: Transaction; close: Transaction; secret: Uint8Array; waiting: Renewal[] }> {
  const { secret, opening: open, account } = await reopen(w, by)
  const base = closingNumber(numberOf(open))
  const nextSecret = newSecret()
  const next = opening(w.owner, base, nextSecret, net.passphrase)
  const safe = safeValue(makeSafe(next, nextSecret, readers))
  const live = Array.from(open.hash(), (b) => b.toString(16).padStart(2, '0')).join('')
  const calls = guardCalls(w.guard)
  const tree = store === 'save' ? calls.save(live, safe) : calls.removeKey(store.remove, live, safe)
  await payer.call(tree, [await by.approve(w.guard, tree)])
  const waiting = await renewals(stellar, { ...w, base, block: await block(stellar) })
  const close = closing({
    owner: w.owner,
    opening: open,
    secret,
    account,
    renewals: waiting.map((r) => r.transaction),
    next,
    passphrase: net.passphrase,
  })
  return { open, close, secret, waiting }
}

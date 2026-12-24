/** Our server pays the fees, so it may only carry what a wallet really asks for. One case per thing it refuses. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Account, Keypair, Operation, type Transaction, TransactionBuilder } from '@stellar/stellar-sdk'
import {
  type AccountState,
  approval,
  asOwner,
  coinContract,
  entry,
  guardAddress,
  guardCalls,
  hostFunction,
  leaseEnd,
  lock,
  newNumber,
  opening,
  payment,
  type Tree,
} from '@stillmine/core/chain'
import { NETWORKS, RENEWALS } from '@stillmine/core/config'
import type { Job } from '@stillmine/core/flow'
import { known, NotAllowed, readLock } from './allowed.ts'

const net = NETWORKS.testnet
const NOW = 1_000
const at = (first: string) => guardAddress(net.factory, first.repeat(64), 0, net.passphrase)
const guard = at('a')
const stranger = at('b')
const owner = Keypair.random().publicKey()
const to = Keypair.random().publicKey()
const coin = coinContract('native', net.passphrase)

const job = (tree: Tree, by = guard, until = NOW + 24): Job => ({
  id: '0'.repeat(32),
  network: 'testnet',
  call: hostFunction(tree).toXdr('base64'),
  approvals: [entry(approval(by, tree, until)).toXdr('base64')],
  proof: { by: 'mark', guard, made: NOW, random: '', until },
})
const pays = (p = {}) => payment({ coin, guard, owner, to, amount: 1n, ...p })
const run = (...calls: Tree[]) => guardCalls(guard).run(newNumber(NOW), [], calls)
const read = (j: Job) => known(j, net, NOW, async (g) => (g === guard ? { owner } : undefined))

test('a payment from the wallet’s own address is known', async () => {
  const k = await read(job(run(pays())))
  assert.deepEqual([k.kind, k.owner, k.coins], ['send', owner, [coin]])
})

const refused: [string, () => Job][] = [
  ['a guard we didn’t make', () => job(guardCalls(stranger).run(newNumber(NOW), [], [pays()]), stranger)],
  ['someone else’s money', () => job(run(pays({ owner: to })))],
  ['another guard’s permission', () => job(run(pays({ guard: stranger })))],
  ['a call that isn’t a payment', () => job(run({ ...pays(), function: 'approve' }))],
  ['nothing at all', () => job(run(pays({ amount: 0n })))],
  ['an action without calls', () => job(run())],
  ['more payments than a wallet makes at once', () => job(run(...Array.from({ length: 5 }, () => pays())))],
  [
    'coins taken for something else',
    () => job(guardCalls(guard).run(newNumber(NOW), [{ coin, take: 1n, least: 0n }], [pays()])),
  ],
  ['new code for the guard', () => job(guardCalls(guard).upgrade('0'.repeat(64)))],
  ['an approval by someone else', () => job(run(pays()), stranger)],
  ['an approval that lasts too long', () => job(run(pays()), guard, NOW + 500)],
  [
    'an end that isn’t the approval’s',
    () => ({ ...job(run(pays())), proof: { by: 'mark', guard, made: NOW, random: '', until: NOW } }),
  ],
  ['bytes that mean nothing', () => ({ ...job(run(pays())), call: 'AAAA' })],
]
for (const [what, make] of refused) test(`refuses ${what}`, () => assert.rejects(read(make()), NotAllowed))

test('the old key can give a guard its permissions again, and nobody else can', async () => {
  const again = (o: string) => guardCalls(guard).renew(o, [{ coin }], leaseEnd(NOW))
  const k = await read(job(again(owner), owner))
  assert.deepEqual([k.kind, k.owner, k.gives], ['renew', owner, 1])
  await assert.rejects(read(job(again(owner))), NotAllowed)
  await assert.rejects(read(job(again(to), to)), NotAllowed)
})

/** A real last act of an old key, with nothing sent anywhere. */
const old = Keypair.random()
const me = old.publicKey()
const on: AccountState = { sequence: 7n, oldKey: 1, thresholds: [0, 0, 0], signers: [], xlm: 0n }
const waits = (i: number, from = me, by = guard, name: 'renew' | 'upgrade' = 'renew') => {
  const calls = guardCalls(by)
  const call = name === 'renew' ? calls.renew(from, [{ coin }], NOW + i) : calls.upgrade('0'.repeat(64))
  return new TransactionBuilder(new Account(from, String(8 + i)), {
    fee: '100',
    networkPassphrase: net.passphrase,
  })
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [asOwner(call)] }))
    .setTimeout(0)
    .build()
}
const four = Array.from({ length: RENEWALS }, (_, i) => waits(i))
const last = (renewals: Transaction[], sign: Keypair | undefined = old) => {
  const way = opening(me, 8n, new Uint8Array(32), net.passphrase)
  const t = lock({ owner: me, number: 8n, renewals, opening: way, accept: [], passphrase: net.passphrase })
  if (sign) t.sign(sign)
  return t.toXdr()
}
const hands = (l: string, renewals: Transaction[], account = on, g = guard) =>
  readLock(
    { guard: g, owner: me, lock: l, renewals: renewals.map((r) => r.toXdr()) },
    account,
    net.passphrase,
  )

test('the old key’s own last act is taken, with its four renewals', () =>
  assert.equal(hands(last(four), four).renewals.length, RENEWALS))

const unsigned = (() => {
  const t = TransactionBuilder.fromXDR(last(four), net.passphrase) as Transaction
  t.signatures.length = 0
  return t.toXdr()
})()
const others = Array.from({ length: RENEWALS }, (_, i) => waits(i + 10))
const upgrades = Array.from({ length: RENEWALS }, (_, i) => waits(i, me, guard, 'upgrade'))
const elsewhere = Array.from({ length: RENEWALS }, (_, i) => waits(i, me, stranger))
const refusedLocks: [string, () => unknown][] = [
  ['nobody signed', () => hands(unsigned, four)],
  ['a stranger signed', () => hands(last(four, Keypair.random()), four)],
  ['comes after the key is already off', () => hands(last(four), four, { ...on, oldKey: 0 })],
  ['brings renewals it never agreed to', () => hands(last(four), others)],
  ['is missing a renewal', () => hands(last(four), four.slice(1))],
  ['repeats one renewal', () => hands(last(four), Array(RENEWALS).fill(four[0]))],
  ['agrees to something that isn’t a renewal', () => hands(last(upgrades), upgrades)],
  ['renews another guard', () => hands(last(elsewhere), elsewhere)],
]
for (const [what, make] of refusedLocks)
  test(`refuses a last act that ${what}`, () => assert.throws(make, NotAllowed))

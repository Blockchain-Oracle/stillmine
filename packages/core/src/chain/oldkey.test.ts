/** What another wallet gives back is only sent if it's exactly what we asked, signed by that address. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Account, Keypair, Operation, Transaction, TransactionBuilder } from '@stellar/stellar-sdk'
import { NETWORKS } from '../config/index.ts'
import { heldKey, NotTheSame, signedByThem } from './oldkey.ts'

const { passphrase } = NETWORKS.testnet
const [owner, thief] = [Keypair.random(), Keypair.random()]
const make = (masterWeight = 0, from = owner) =>
  new TransactionBuilder(new Account(from.publicKey(), '1'), { fee: '100', networkPassphrase: passphrase })
    .addOperation(Operation.setOptions({ masterWeight }))
    .setTimeout(0)
    .build()
const signed = (t: Transaction, ...by: Keypair[]) => {
  const copy = new Transaction(t.toXdr(), passphrase)
  if (by.length) copy.sign(...by)
  return copy.toXdr()
}

test('what we asked, signed by its owner, is taken', () => {
  const t = make()
  assert.equal(signedByThem(t, signed(t, owner), owner.publicKey()).signatures.length, 1)
})
test('a signature nobody asked for is left out', () => {
  const t = make()
  const back = signedByThem(t, signed(t, thief, owner), owner.publicKey())
  assert.equal(back.signatures.length, 1)
  assert.ok(owner.verify(back.hash(), back.signatures[0]?.signature.toBytes() as Uint8Array))
})
const bad: [string, () => string][] = [
  ['another transaction', () => signed(make(1), owner)],
  ['one another address signed', () => signed(make(), thief)],
  ['one nobody signed', () => signed(make())],
  ['something that can’t be read', () => 'nonsense'],
]
for (const [what, back] of bad)
  test(`${what} is never sent`, () => {
    assert.throws(() => signedByThem(make(), back(), owner.publicKey()), NotTheSame)
  })
test('a key we hold signs what was just made', async () => {
  const t = await heldKey(owner).sign(async () => make(), 'off')
  assert.ok(owner.verify(t.hash(), t.signatures[0]?.signature.toBytes() as Uint8Array))
})

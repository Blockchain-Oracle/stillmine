import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { nameOf } from '../keys/derive.ts'
import { sealingKey, signingKey } from '../keys/sign.ts'
import { closing, closingNumber, openings } from './change.ts'
import { appKey, findWay, makeSafe, newSecret, nextSecret, openSafe, strongKeys } from './safe.ts'
import { hex } from './value.ts'

const TESTNET = 'Test SDF Network ; September 2015'
const person = (n: number) => {
  const secret = new Uint8Array(32).fill(n)
  const sealing = sealingKey(secret)
  return { sealing, key: nameOf({ signing: signingKey(secret), sealing }), to: sealing.publicKey }
}

test('every key that stays can open the safe, a removed one cannot', () => {
  const [phone, words, removed] = [person(1), person(2), person(3)]
  const owner = Keypair.random().publicKey()
  const secret = newSecret()
  const ways = openings(owner, 5n, secret, TESTNET)
  const safe = makeSafe(ways, secret, [phone, words])
  for (const p of [phone, words]) {
    const found = openSafe(safe, p.key, p.sealing, TESTNET)
    assert.equal(hex(found.ways.first.hash()), safe.id)
    assert.equal(hex(found.ways.spare.hash()), hex(ways.spare.hash()))
    assert.equal(hex(found.secret), hex(secret))
  }
  assert.throws(() => openSafe(safe, removed.key, removed.sealing, TESTNET))
  // Even holding someone else's sealed secret is useless.
  assert.throws(() => openSafe(safe, phone.key, removed.sealing, TESTNET))
  // A safe that was tampered with, or swapped for another, doesn't open.
  const other = makeSafe(openings(owner, 6n, secret, TESTNET), secret, [phone])
  assert.throws(() => openSafe({ ...safe, opening: other.opening }, phone.key, phone.sealing, TESTNET))
  assert.throws(() => openSafe({ ...safe, id: other.id }, phone.key, phone.sealing, TESTNET))
})

test('a closing takes off everything that could sign, then refills four renewals and both ways in', () => {
  const owner = Keypair.random().publicKey()
  const [secret, other] = [newSecret(), newSecret()]
  const ways = openings(owner, 5n, secret, TESTNET)
  const base = closingNumber(BigInt(ways.first.sequence))
  const next = openings(owner, base, other, TESTNET)
  const renewals = [1, 2, 3, 4].map((n) => openings(owner, base + BigInt(n), newSecret(), TESTNET).first)
  const dead = 'ab'.repeat(32)
  const thief = Keypair.random()
  const account = {
    sequence: 5n,
    oldKey: 0,
    thresholds: [1, 1, 2] as [number, number, number],
    signers: [
      { kind: 'approved' as const, id: dead, weight: 1 },
      { kind: 'approved' as const, id: hex(ways.first.hash()), weight: 2 },
      { kind: 'approved' as const, id: hex(ways.spare.hash()), weight: 2 },
      { kind: 'hash' as const, id: dead, weight: 255 },
      { kind: 'key' as const, id: hex(thief.rawPublicKey()), weight: 1 },
    ],
    xlm: 0n,
    offered: 0n,
    things: 0,
  }
  const p = { owner, ways, secret, account, next, passphrase: TESTNET }
  const steps = closing({ ...p, renewals }).operations.map((o) => {
    const { signer, masterWeight, lowThreshold, medThreshold, highThreshold } = o as unknown as Record<
      string,
      never
    >
    if (!signer) return `old key ${masterWeight}, limits ${[lowThreshold, medThreshold, highThreshold]}`
    const s = signer as Record<string, unknown>
    const id =
      s.ed25519PublicKey ?? s.ed25519SignedPayload ?? hex((s.preAuthTx ?? s.sha256Hash) as Uint8Array)
    return `${id} ${s.weight}`
  })
  assert.deepEqual(steps, [
    // Out before anything comes in: each key an account keeps holds half an XLM.
    ...strongKeys(secret).map((k) => `${k.publicKey()} 0`),
    `${appKey(secret).publicKey()} 0`,
    // Then everything else that could sign, of every kind.
    `${dead} 0`,
    `${hex(ways.first.hash())} 0`,
    `${hex(ways.spare.hash())} 0`,
    `${dead} 0`,
    `${thief.publicKey()} 0`,
    'old key 0, limits 1,1,2',
    ...renewals.map((r) => `${hex(r.hash())} 1`),
    `${hex(next.first.hash())} 2`,
    `${hex(next.spare.hash())} 2`,
  ])
  // Forgetting a renewal would slowly kill the wallet, so it can't be built that way.
  assert.throws(() => closing({ ...p, renewals: renewals.slice(1) }))
})

test('the spare way in waits for the first to be used, and lands before anything in between', () => {
  const owner = Keypair.random().publicKey()
  const { first, spare } = openings(owner, 5n, newSecret(), TESTNET)
  assert.equal(spare.minAccountSequence, first.sequence)
  assert.ok(BigInt(spare.sequence) > BigInt(first.sequence))
  assert.ok(BigInt(spare.sequence) < closingNumber(BigInt(first.sequence)))
})

test('what the account shows says how far a change got', () => {
  const [phone, stranger] = [person(1), person(9)]
  const owner = Keypair.random().publicKey()
  const secret = newSecret()
  const ways = openings(owner, 5n, secret, TESTNET)
  const safes = [makeSafe(ways, secret, [phone])]
  const at = (...signers: { id: string; weight: number }[]) =>
    findWay(safes, signers, phone.key, phone.sealing, TESTNET)?.at
  const [first, spare] = [ways.first, ways.spare].map((t) => ({ id: hex(t.hash()), weight: 2 }))
  const [strong, other] = strongKeys(secret).map((k) => ({ id: hex(k.rawPublicKey()), weight: 2 }))
  assert.equal(at(first as never, spare as never), 'locked')
  assert.equal(at(spare as never), 'spare')
  assert.equal(at(spare as never, strong as never), 'open')
  assert.equal(at(other as never), 'open')
  assert.equal(at(), undefined)
  assert.equal(findWay(safes, [first as never], stranger.key, stranger.sealing, TESTNET), undefined)
})

test('using one way in says nothing about the other', () => {
  const [first, spare] = strongKeys(newSecret()).map((k) => k.publicKey())
  assert.notEqual(first, spare)
})

test('the next secret changes with who can read it', () => {
  const { sealing } = person(1)
  const at = { owner: 'G', number: 9n, passphrase: TESTNET }
  const with2 = nextSecret(sealing, at, ['b', 'a'])
  assert.equal(hex(with2), hex(nextSecret(sealing, at, ['a', 'b'])))
  assert.notEqual(hex(with2), hex(nextSecret(sealing, at, ['a'])))
  assert.notEqual(hex(with2), hex(nextSecret(sealing, { ...at, number: 10n }, ['a', 'b'])))
  assert.notEqual(hex(with2), hex(nextSecret(sealing, { ...at, passphrase: 'other' }, ['a', 'b'])))
})

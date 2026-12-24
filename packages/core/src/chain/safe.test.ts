import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { fingerprint, sealingKey, signingKey } from '../keys/derive.ts'
import { closing, closingNumber, opening } from './change.ts'
import { appKey, makeSafe, newSecret, openSafe, strongKey } from './safe.ts'
import { hex } from './value.ts'

const TESTNET = 'Test SDF Network ; September 2015'
const person = (n: number) => {
  const secret = new Uint8Array(32).fill(n)
  const sealing = sealingKey(secret)
  return { sealing, key: fingerprint(signingKey(secret).publicKey), to: sealing.publicKey }
}

test('every key that stays can open the safe, a removed one cannot', () => {
  const [phone, words, removed] = [person(1), person(2), person(3)]
  const owner = Keypair.random().publicKey()
  const secret = newSecret()
  const safe = makeSafe(opening(owner, 5n, secret, TESTNET), secret, [phone, words])
  for (const p of [phone, words]) {
    const found = openSafe(safe, p.key, p.sealing, TESTNET)
    assert.equal(hex(found.opening.hash()), safe.id)
    assert.equal(hex(found.secret), hex(secret))
  }
  assert.throws(() => openSafe(safe, removed.key, removed.sealing, TESTNET))
  // Even holding someone else's sealed secret is useless.
  assert.throws(() => openSafe(safe, phone.key, removed.sealing, TESTNET))
  // A safe that was tampered with, or swapped for another, doesn't open.
  const other = makeSafe(opening(owner, 6n, secret, TESTNET), secret, [phone])
  assert.throws(() => openSafe({ ...safe, opening: other.opening }, phone.key, phone.sealing, TESTNET))
  assert.throws(() => openSafe({ ...safe, id: other.id }, phone.key, phone.sealing, TESTNET))
})

test('a closing always refills four renewals and the next opening, and removes both one-time keys', () => {
  const owner = Keypair.random().publicKey()
  const [secret, nextSecret] = [newSecret(), newSecret()]
  const open = opening(owner, 5n, secret, TESTNET)
  const base = closingNumber(BigInt(open.sequence))
  const next = opening(owner, base, nextSecret, TESTNET)
  const renewals = [1, 2, 3, 4].map((n) => opening(owner, base + BigInt(n), newSecret(), TESTNET))
  const dead = 'ab'.repeat(32)
  const account = {
    sequence: 5n,
    oldKey: 0,
    thresholds: [1, 1, 2] as [number, number, number],
    signers: [
      { kind: 'approved' as const, id: dead, weight: 1 },
      { kind: 'approved' as const, id: hex(open.hash()), weight: 2 },
    ],
    xlm: 0n,
  }
  const p = { owner, opening: open, secret, account, next, passphrase: TESTNET }
  const signers = closing({ ...p, renewals }).operations.map((o) => {
    const s = (o as unknown as { signer: Record<string, unknown> }).signer
    const id = s.ed25519PublicKey ?? hex(s.preAuthTx as Uint8Array)
    return `${id} ${s.weight}`
  })
  assert.deepEqual(signers, [
    `${dead} 0`,
    // Out before the new ones come in: each key an account keeps holds half an XLM.
    `${appKey(secret).publicKey()} 0`,
    ...renewals.map((r) => `${hex(r.hash())} 1`),
    `${hex(next.hash())} 2`,
    `${strongKey(secret).publicKey()} 0`,
  ])
  // Forgetting a renewal would slowly kill the wallet, so it can't be built that way.
  assert.throws(() => closing({ ...p, renewals: renewals.slice(1) }))
})

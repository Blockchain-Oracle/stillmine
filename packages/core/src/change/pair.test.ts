import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coinContract } from '../chain/index.ts'
import { NETWORKS } from '../config/index.ts'
import { sealingKey, signingKey } from '../keys/derive.ts'
import { ask, newWords, secretIn, wordsOf } from '../keys/words.ts'
import { deviceCode, newPairing, openCode, packCode, pairingText, readPairing } from './index.ts'

const guard = coinContract('native', NETWORKS.testnet.passphrase)
const person = (n: number) => {
  const s = new Uint8Array(32).fill(n)
  return { signing: signingKey(s), sealing: sealingKey(s) }
}

test('a link opens only the pairing it was made for', () => {
  const p = newPairing('testnet', guard)
  assert.deepEqual(readPairing(`https://stillmine.xyz/app#add=${pairingText(p)}`), p)
  assert.equal(readPairing('testnet.GABC.00'), undefined)
  assert.equal(readPairing(`${pairingText(p)}.more`), undefined)
})

test('a link says what each key is, and nothing else gets in with it', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((x) => x.repeat(64)) as [string, string, string]
  const day = Date.UTC(2026, 11, 24, 12)
  const p = newPairing('testnet', guard, [
    { key: a, is: 'passkey', at: day + 5_000, on: 'Chrome on Mac' },
    { key: b, is: 'words', at: 0 },
    { key: c, is: 'passkey', at: day, old: true },
  ])
  assert.deepEqual(readPairing(pairingText(p))?.known, [
    { key: a.slice(0, 16), is: 'passkey', at: day, on: 'Chrome on Mac' },
    { key: b.slice(0, 16), is: 'words' },
    { key: c.slice(0, 16), is: 'passkey', at: day, old: true },
  ])
  const odd = newPairing('testnet', guard, [{ key: a, is: 'passkey', on: '<b>-. Your bank' }])
  assert.equal(readPairing(pairingText(odd))?.known?.[0]?.on, 'b Your bank')
})

test('our server can’t rename a new device', () => {
  const p = newPairing('testnet', guard)
  const packed = packCode(p, deviceCode(person(1), guard), 'iPhone')
  assert.equal(openCode(p, packed)?.on, 'iPhone')
  assert.equal(openCode(p, { ...packed, on: 'Chrome on Mac' }), undefined)
  const { on: _, ...unnamed } = packed
  assert.equal(openCode(p, unnamed), undefined)
})

test('our server can’t swap a new device’s code for its own', () => {
  const p = newPairing('testnet', guard)
  const code = deviceCode(person(1), guard)
  const packed = packCode(p, code)
  assert.deepEqual(openCode(p, packed), code)
  const ours = packCode(newPairing('testnet', guard), deviceCode(person(2), guard))
  assert.equal(openCode(p, ours), undefined)
  assert.equal(openCode(p, { ...ours, mark: packed.mark }), undefined)
  assert.equal(openCode(p, { ...packed, to: ours.to }), undefined)
  assert.equal(openCode(p, { ...packed, key: 'zz' }), undefined)
})

test('24 words hold a key, and give the same one back', () => {
  const words = newWords()
  const secret = secretIn(words)
  assert.equal(secret?.length, 32)
  assert.equal(wordsOf(secret as Uint8Array), words)
  assert.equal(secretIn(words.split(' ').slice(0, 12).join(' ')), undefined)
})

test('it asks for three different words, in order', () => {
  for (let i = 0; i < 200; i++) {
    const a = ask()
    assert.equal(new Set(a).size, 3)
    assert.ok(a.every((n, j) => n >= 1 && n <= 24 && (j === 0 || n > (a[j - 1] as number))))
  }
})

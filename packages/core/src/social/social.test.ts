import assert from 'node:assert/strict'
import { test } from 'node:test'
import { utf8ToBytes } from '@noble/hashes/utils.js'
import { nameOf } from '../keys/derive.ts'
import { keysOf, sign, verify } from '../keys/sign.ts'
import { aboutOf } from './index.ts'
import { bareName, tidyName, whyName } from './names.ts'
import { heard, type Said, speak } from './say.ts'

test('two names that look alike are the same one', () => {
  const kofi = bareName('kofi.x')
  for (const name of ['k0fi.x', 'KOFI X', 'kófi.x', 'kofi_x', 'KOF1-X'])
    assert.equal(bareName(name), kofi, name)
  assert.equal(bareName('Marnie'), bareName('Mamie'))
  assert.notEqual(bareName('kofi'), kofi)
  // A whole name in another alphabet that reads like a Latin one.
  assert.equal(bareName('сора'), bareName('copa'))
  assert.notEqual(bareName('राम'), bareName('रमा'))
})
test('what can’t be a name says why', () => {
  const code = (name: string) => whyName(name)?.code
  for (const name of ['Tunde', 'kofi.x', 'محمد', 'राम', 'さくら子', 'Ana-Lu 7', ''])
    assert.equal(code(name), undefined, name)
  assert.equal(code('ab'), 'short')
  assert.equal(code('a'.repeat(19)), 'long')
  assert.equal(code('kofi*x'), 'signs')
  assert.equal(code('...'), 'signs')
  assert.equal(code('kоfi'), 'alphabet')
  assert.deepEqual(whyName('Account 7'), { code: 'held', word: 'account' })
  assert.deepEqual(whyName('St1llmine'), { code: 'held', word: 'stillmine' })
  assert.equal(tidyName('  Ana   Lu '), 'Ana Lu')
})

const keys = keysOf(new Uint8Array(32).fill(7))
const said: Said = {
  ...{ network: 'testnet', guard: `C${'A'.repeat(55)}`, owner: `G${'A'.repeat(55)}`, does: 'page' },
  ...{ name: 'kofi.x', pass: 'ab'.repeat(32), at: 1_800_000_000_000, once: 'cd'.repeat(16) },
} as const
test('what was said is heard with whose key it was', () => {
  const spoken = speak(said, keys)
  assert.deepEqual(heard(spoken), { ...said, by: nameOf(keys) })
  assert.equal(heard({ ...spoken, text: spoken.text.replace('kofi.x', 'kofi.y') }), undefined)
  assert.equal(heard({ ...spoken, text: `${spoken.text}\nmore` }), undefined)
  // Another key's name can't be put on it either: whose it is comes out of the key that signed.
  assert.notEqual(heard({ ...spoken, to: 'ef'.repeat(32) })?.by, nameOf(keys))
})
test('it can never approve a payment, and an approval says nothing in public', () => {
  const { text, signature } = speak(said, keys)
  const bytes = Uint8Array.from(Buffer.from(signature, 'hex'))
  assert.equal(verify(bytes, utf8ToBytes(text), keys.signing.publicKey, 'approve'), false)
  const approval = sign(utf8ToBytes(text), keys.signing, 'approve')
  assert.equal(verify(approval, utf8ToBytes(text), keys.signing.publicKey, 'say'), false)
})
test('a swap is about the coin, not about the dollars it was paid with', () => {
  const [usdc, eurc] = ['USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN', 'EURC:G']
  assert.deepEqual(aboutOf(usdc, 'native'), { coin: 'native', bought: true })
  assert.deepEqual(aboutOf(eurc, usdc), { coin: eurc, bought: false })
  assert.deepEqual(aboutOf('native', eurc), { coin: eurc, bought: true })
  assert.deepEqual(aboutOf(eurc, 'native'), { coin: eurc, bought: false })
})

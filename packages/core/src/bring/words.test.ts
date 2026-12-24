/** Checked against the examples Stellar publishes with its standard (SEP-5). They're public, so never use them. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { secretsOf } from './keys.ts'
import { putWord, readTyped } from './words.ts'

/** Words, then addresses 0, 1 and 9. An address comes from exactly one key, so the key needn't be written down. */
const PUBLISHED: [string, string[]][] = [
  [
    'illness spike retreat truth genius clock brain pass fit cave bargain toe',
    [
      'GDRXE2BQUC3AZNPVFSCEZ76NJ3WWL25FYFK6RGZGIEKWE4SOOHSUJUJ6',
      'GBAW5XGWORWVFE2XTJYDTLDHXTY2Q2MO73HYCGB3XMFMQ562Q2W2GJQX',
      'GBTVYYDIYWGUQUTKX6ZMLGSZGMTESJYJKJWAATGZGITA25ZB6T5REF44',
    ],
  ],
  [
    'resource asthma orphan phone ice canvas fire useful arch jewel impose vague theory cushion top',
    [
      'GAVXVW5MCK7Q66RIBWZZKZEDQTRXWCZUP4DIIFXCCENGW2P6W4OA34RH',
      'GDFCYVCICATX5YPJUDS22KM2GW5QU2KKSPPPT2IC5AQIU6TP3BZSLR5K',
      'GB3C6RRQB3V7EPDXEDJCMTS45LVDLSZQ46PTIGKZUY37DXXEOAKJIWSV',
    ],
  ],
  [
    'bench hurt jump file august wise shallow faculty impulse spring exact slush thunder author capable act festival slice deposit sauce coconut afford frown better',
    [
      'GC3MMSXBWHL6CPOAVERSJITX7BH76YU252WGLUOM5CJX3E7UCYZBTPJQ',
      'GB3MTYFXPBZBUINVG72XR7AQ6P2I32CYSXWNRKJ2PV5H5C7EAM5YYISO',
      'GDXOY6HXPIDT2QD352CH7VWX257PHVFR72COWQ74QE3TEV4PK2KCKZX7',
    ],
  ],
  [
    'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about',
    [
      'GB3JDWCQJCWMJ3IILWIGDTQJJC5567PGVEVXSCVPEQOTDN64VJBDQBYX',
      'GDVSYYTUAJ3ACHTPQNSTQBDQ4LDHQCMNY4FCEQH5TJUMSSLWQSTG42MV',
      'GAKFARYSPI33KUJE7HYLT47DCX2PFWJ77W3LZMRBPSGPGYPMSDBE7W7X',
    ],
  ],
]

/** The first example's own address and secret key. */

test('words open the addresses the standard says', async () => {
  for (const [words, addresses] of PUBLISHED) {
    assert.deepEqual(readTyped(words), { is: 'words', words })
    const secrets = await secretsOf(words, 10)
    for (const [i, n] of [0, 1, 9].entries()) {
      assert.equal(Keypair.fromRawEd25519Seed(secrets[n] as Uint8Array).publicKey(), addresses[i])
    }
  }
})

const TWELVE = 'illness spike retreat truth genius clock brain pass fit cave bargain toe'

test('pasted words are cleaned', () => {
  const messy = TWELVE.split(' ')
    .map((w, i) => `${i + 1}. ${w[0]?.toUpperCase()}${w.slice(1)},`)
    .join('\r\n')
  assert.deepEqual(readTyped(` ${messy} `), { is: 'words', words: TWELVE })
})

test('a wrong word is named, with the one they meant', () => {
  assert.deepEqual(readTyped('illness spike retreet truth'), {
    is: 'wrong-word',
    at: 3,
    word: 'retreet',
    near: ['retreat'],
  })
  const swapped = readTyped('illness spkie ')
  assert.equal(swapped.is === 'wrong-word' && swapped.near[0], 'spike')
  assert.equal(putWord('1. Illness\n2. retreet', 2, 'retreat'), '1. Illness\n2. retreat')
})

test('a word being typed is not wrong yet', () => {
  assert.deepEqual(readTyped('illness spi'), {
    is: 'more',
    count: 1,
    unfinished: 'spi',
    next: ['spice', 'spider', 'spike'],
  })
  assert.equal(readTyped('illness spi ').is, 'wrong-word')
  assert.equal(readTyped('illness spi', true).is, 'wrong-word')
})

test('right words in the wrong order', () => {
  const mixed = 'spike illness retreat truth genius clock brain pass fit cave bargain toe'
  // Twelve could still be the first half of twenty-four.
  assert.equal(readTyped(mixed).is, 'more')
  assert.equal(readTyped(mixed, true).is, 'wrong-order')
})

test('a secret key works, and an address is told apart from it', async () => {
  const [seed] = await secretsOf(TWELVE, 1)
  const key = Keypair.fromRawEd25519Seed(seed as Uint8Array)
  const [address, secret] = [key.publicKey(), key.secret()]
  assert.deepEqual(readTyped(`${secret}\n`), { is: 'secret', secret })
  assert.equal(readTyped(address).is, 'address')
  assert.equal(readTyped(`${secret.slice(0, 55)}A`).is, 'wrong-secret')
  assert.equal(readTyped(secret.slice(0, 40)).is, 'more')
  assert.equal(readTyped(secret.slice(0, 40), true).is, 'wrong-secret')
})

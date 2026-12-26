import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { HELPER, NETWORKS } from '../config/index.ts'
import { wayNow } from '../send/onward.ts'
import {
  type Errand,
  type HelperNow,
  isEmpty,
  lastFinish,
  nextPaper,
  paper,
  papersFor,
  signPapers,
  whyStuck,
} from './helper.ts'

const key = Keypair.random()
const owner = Keypair.random().publicKey()
const COIN = `TRY:${Keypair.random().publicKey()}`
const from = 1_000
const errand: Errand = {
  helper: key.publicKey(),
  owner,
  coin: COIN,
  amount: '50',
  to: Keypair.random().publicKey(),
}
const { passphrase } = NETWORKS.testnet
const o = { ...errand, ...signPapers(errand, key, from, passphrase), word: '' }
const at = (more: Partial<HelperNow>): HelperNow => ({
  open: true,
  ...{ holds: 50n, spare: 0n },
  sequence: 0n,
  block: 1_010,
  ...more,
})
const used = (n: number) => (BigInt(n) << 32n) + 1n

test('a paper waits for its block, and only the ones that pay ever end', () => {
  for (const does of ['finish', 'pay'] as const) {
    const { ledgerBounds: b } = paper({ ...errand, from }, does, 1_005, passphrase)
    assert.deepEqual([b?.minLedger, b?.maxLedger], [1_006, lastFinish(from)])
  }
  for (const does of ['back', 'give'] as const)
    assert.deepEqual(paper({ ...errand, from }, does, 1_005, passphrase).ledgerBounds?.maxLedger, 0)
})

test('the next paper is the first unused one whose block has come', () => {
  assert.deepEqual(nextPaper(o, at({}), 'finish'), { does: 'finish', n: from })
  assert.deepEqual(nextPaper(o, at({ sequence: used(1_004) }), 'finish'), { does: 'finish', n: 1_005 })
  assert.equal(nextPaper(o, at({ sequence: used(1_010) }), 'finish'), 'wait')
  assert.equal(nextPaper(o, at({ sequence: used(5_000) }), 'back'), undefined)
})

test('a speck on the coin’s line picks the papers that don’t close', () => {
  const speck = at({ holds: 51n, sequence: used(1_004) })
  assert.deepEqual(nextPaper(o, speck, 'finish'), { does: 'pay', n: 1_006 })
  assert.deepEqual(nextPaper(o, speck, 'back'), { does: 'give', n: 1_006 })
  assert.equal(isEmpty(o, speck), false)
  assert.equal(isEmpty(o, at({ holds: 1n })), true)
  assert.equal(isEmpty({ ...o, coin: 'native' }, at({ holds: 0n })), false)
})

test('there is a paper after every block the money can land in', () => {
  const [last] = papersFor('pay', from).slice(-1)
  assert.ok((last ?? 0) > from + 24)
  assert.equal(o.papers.finish?.length, 33)
  assert.equal(o.papers.pay?.length, 11)
})

test('after about an hour it only goes home, whatever was chosen', () => {
  const late = from + HELPER.lasts + 1
  assert.equal(wayNow({}, o, from + 1), 'finish')
  assert.equal(wayNow({ stuck: { code: 'not-accepted' } }, o, from + 1), undefined)
  assert.equal(wayNow({ stuck: { code: 'not-accepted' }, way: 'finish' }, o, from + 1), 'finish')
  assert.equal(wayNow({}, o, late), 'back')
  assert.equal(wayNow({ way: 'finish' }, o, late), 'back')
  assert.equal(wayNow({ byHand: true }, o, late), undefined)
})

test('only the exchange’s own no is a no', () => {
  const said = (payment: string, trust: string) => JSON.stringify([{ payment }, { change_trust: trust }])
  assert.deepEqual(whyStuck('finish', said('line_full', 'invalid_limit'))?.reason.code, 'not-accepted')
  assert.equal(whyStuck('finish', said('line_full', 'invalid_limit'))?.byHand, undefined)
  assert.equal(whyStuck('finish', said('success', 'invalid_limit')), undefined)
  assert.equal(whyStuck('finish', 'tx_bad_seq'), undefined)
  assert.equal(whyStuck('back', said('no_trust', 'invalid_limit'))?.byHand, true)
})

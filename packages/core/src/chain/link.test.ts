/** Money behind a link: what brings it home can't work early, and can't pay anybody else. */
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Asset, Keypair, Operation } from '@stellar/stellar-sdk'
import { atMinute, BLOCKS, HELPER, LINK, minuteOf, NETWORKS } from '../config/index.ts'
import { type HelperNow, inside, shortly } from './helper.ts'
import { homePaper, type Lent, nextHome, signHome, waysHome } from './link.ts'

const { passphrase } = NETWORKS.testnet
const key = Keypair.random()
const owner = Keypair.random().publicKey()
const COIN = `USDC:${Keypair.random().publicKey()}`
const from = 1_000
const until = minuteOf(Date.now() + 7 * 86_400_000)
const lent = (coin = COIN): Lent => ({ helper: key.publicKey(), owner, coin, amount: '50', until, from })
const signed = (coin = COIN) => ({ ...lent(coin), papers: signHome(lent(coin), key, passphrase) })
const first = (n: number) => BigInt(n) << 32n
const at = (more: Partial<HelperNow> = {}): HelperNow => ({
  ...{ open: true, holds: 50n, spare: 0n, sequence: first(from + 3), block: from + 90_000 },
  ...more,
})

test('no paper works before the minute both people were told, and none ever ends', () => {
  for (const coin of ['native', COIN])
    for (const way of waysHome(coin))
      for (let i = 0; i < LINK.papers; i++) {
        const { timeBounds, ledgerBounds } = homePaper(lent(coin), way, i, passphrase)
        assert.deepEqual([timeBounds?.minTime, timeBounds?.maxTime], [String(atMinute(until) / 1000), '0'])
        assert.equal(ledgerBounds, undefined)
      }
})

test('they pay nobody but whoever sent it', () => {
  for (const coin of ['native', COIN])
    for (const way of waysHome(coin))
      for (const o of homePaper(lent(coin), way, 0, passphrase).operations)
        if ('destination' in o) assert.equal(o.destination, owner)
        else assert.equal(o.type, 'changeTrust')
})

test('a paper’s signature is for that paper: another date or another address needs the link’s own key', () => {
  const l = signed()
  const papers = [
    { ...l, until: until - 1 },
    { ...l, owner: Keypair.random().publicKey() },
    { ...l, amount: '49' },
  ]
  for (const p of papers) {
    const t = homePaper(p, 'back', 0, passphrase)
    assert.equal(key.verify(t.hash(), Buffer.from(l.papers.back[0] ?? '', 'base64')), false)
  }
  const real = homePaper(l, 'back', 0, passphrase)
  assert.equal(key.verify(real.hash(), Buffer.from(l.papers.back[0] ?? '', 'base64')), true)
})

test('whichever block the money landed in, there’s a paper, also after a try to take it was refused', () => {
  const l = signed()
  const last = from + BLOCKS.approval
  for (const sequence of [first(from + 1), first(last), first(last) + 4n])
    assert.equal(nextHome(l, at({ sequence }), passphrase)?.sequence, String(first(last + 2) + 1n))
})

test('a used paper isn’t sent again, and with none left there’s nothing', () => {
  const l = signed()
  const used = (n: number) => first(from + BLOCKS.approval + 2 + n) + 1n
  assert.equal(nextHome(l, at({ sequence: used(0) }), passphrase)?.sequence, String(used(1)))
  assert.equal(nextHome(l, at({ sequence: used(LINK.papers - 1) }), passphrase), undefined)
})

test('a speck somebody sent there doesn’t keep the money there', () => {
  const steps = (holds: bigint) =>
    nextHome(signed(), at({ holds }), passphrase)?.operations.map((o) => o.type)
  assert.deepEqual(steps(50n), ['payment', 'changeTrust', 'accountMerge'])
  assert.deepEqual(steps(51n), ['payment'])
})

test('taking it can only land in the next few blocks, whatever this device thinks the time is', () => {
  const real = Date.now
  const stellar = { network: NETWORKS.testnet, ask: () => Promise.reject(new Error('Not asked')) }
  for (const wrong of [-3_600_000, 0, 3_600_000]) {
    Date.now = () => real() + wrong
    try {
      const pays = Operation.payment({ destination: owner, asset: Asset.native(), amount: '1' })
      const { timeBounds, ledgerBounds } = shortly(stellar, key.publicKey(), at()).addOperation(pays).build()
      assert.equal(timeBounds?.maxTime, '0')
      assert.deepEqual(ledgerBounds, { minLedger: 0, maxLedger: from + 90_000 + HELPER.tries + 1 })
    } finally {
      Date.now = real
    }
  }
})

test('what’s behind a link is what’s at its address now, less what it costs to move', () => {
  assert.equal(inside(COIN, at()), 50n)
  assert.equal(inside(COIN, at({ open: false })), 0n)
  assert.equal(inside('native', at({ spare: 30_000_000n })), 30_000_000n - BigInt(HELPER.fee * 2))
  // Only the bit that keeps an address open: that isn't money for anybody.
  assert.equal(inside('native', at({ spare: 1n })), 0n)
})

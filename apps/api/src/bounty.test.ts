import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { bountyOf } from './bounty.ts'

const its = Keypair.random()
const [address, key] = [its.publicKey(), its.secret()]
const opens = '2027-02-01T12:00:00.000Z'
const at = Date.parse(opens)
const set = JSON.stringify({ opens, address, key })
const off = async () => true

test('nobody gets the bounty’s key or address a moment before it opens', async () => {
  const b = bountyOf(set, off)
  // The day, and nothing else.
  assert.deepEqual(await b(at - 1), { is: 'soon', opens: at })
  assert.deepEqual(await b(at), { opens: at, address, key })
})
test('a key that can still move the money never goes out', async () => {
  const closed = { is: 'soon', opens: at }
  assert.deepEqual(await bountyOf(set, async () => false)(at + 1), closed)
  // Nor while Stellar can't be read.
  let reads = 0
  const b = bountyOf(set, async () => {
    if (++reads < 2) throw new Error('busy')
    return true
  })
  assert.deepEqual(await b(at + 1), closed)
  assert.deepEqual(await b(at + 2), { opens: at, address, key })
  // It's off for good, so nobody asks again.
  await b(at + 3)
  assert.equal(reads, 2)
})
test('a bounty whose key isn’t the address’s own never opens', async () => {
  const wrong = { opens, address: Keypair.random().publicKey(), key }
  for (const no of [undefined, '', '{', JSON.stringify(wrong), JSON.stringify({ address, key })])
    assert.deepEqual(await bountyOf(no, off)(at + 1), { is: 'soon' })
})

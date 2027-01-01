import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import { bountyOf } from './bounty.ts'

const its = Keypair.random()
const [address, key] = [its.publicKey(), its.secret()]
const opens = '2027-02-01T12:00:00.000Z'
const at = Date.parse(opens)
const guard = 'its guard'
const set = JSON.stringify({ opens, address, guard, key })
const yes = async (a: string, g: string) => a === address && g === guard

test('nobody gets the bounty’s key or address a moment before it opens', async () => {
  const b = bountyOf(set, yes)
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
  assert.deepEqual(await b(at), closed)
  // However many look, Stellar is asked once in five seconds.
  assert.deepEqual(await b(at + 4999), closed)
  assert.equal(reads, 1)
  assert.deepEqual(await b(at + 5000), { opens: at, address, key })
  // It's locked for good, so nobody asks again.
  await b(at + 60_000)
  assert.equal(reads, 2)
})
test('a bounty whose key isn’t the address’s own never opens', async () => {
  const wrong = { opens, address: Keypair.random().publicKey(), guard, key }
  const some = [{ address, guard, key }, { opens, address, key }, wrong]
  for (const no of [undefined, '', '{', ...some.map((x) => JSON.stringify(x))])
    assert.deepEqual(await bountyOf(no, async () => true)(at + 1), { is: 'soon' })
})

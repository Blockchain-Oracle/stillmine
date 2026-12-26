import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answered } from './stellar.ts'

/** A server that answers with nothing the first time. */
function busy() {
  const heard: string[] = []
  const post = answered(async (_, { method = '' }) => {
    heard.push(method)
    return { data: heard.length > 1 ? { result: 'here' } : undefined }
  })
  return { heard, post }
}

test('a question that got an empty answer is asked once more', async () => {
  const { heard, post } = busy()
  assert.deepEqual((await post('', { method: 'getLatestLedger' })).data, { result: 'here' })
  assert.equal(heard.length, 2)
})

test('a sending never is: it may have arrived', async () => {
  const { heard, post } = busy()
  assert.equal((await post('', { method: 'sendTransaction' })).data, undefined)
  assert.equal(heard.length, 1)
})

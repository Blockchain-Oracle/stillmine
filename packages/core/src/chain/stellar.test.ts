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

test('a server with a full queue is asked again', async () => {
  let asked = 0
  const post = answered(async () => {
    asked++
    return { data: asked < 3 ? { error: { code: -32004, message: 'preflight queue full' } } : { result: 1 } }
  })
  assert.deepEqual((await post('', { method: 'simulateTransaction' })).data, { result: 1 })
  assert.equal(asked, 3)
})

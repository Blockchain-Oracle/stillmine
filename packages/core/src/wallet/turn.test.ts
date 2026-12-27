import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alone, inTurn } from './turn.ts'

// Node has these itself since 24.5, and a phone doesn't.
Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

test('without a browser, a second change still waits until the first is over', async () => {
  const did: string[] = []
  const first = alone(async () => {
    await wait(20)
    did.push('first')
  }, 'a')
  await wait(5)
  await assert.rejects(alone(async () => void did.push('second'), 'a'))
  await alone(async () => void did.push('another'), 'b')
  await first
  await alone(async () => void did.push('third'), 'a')
  assert.deepEqual(did, ['another', 'first', 'third'])
})

test('and those that wait go in turn, also after one that broke', async () => {
  const did: number[] = []
  const all = [30, 0, 10].map((ms, i) =>
    inTurn('c', async () => {
      await wait(ms)
      did.push(i)
      if (i === 1) throw new Error('broke')
    }),
  )
  const how = await Promise.allSettled(all)
  assert.deepEqual(did, [0, 1, 2])
  assert.deepEqual(
    how.map((h) => h.status),
    ['fulfilled', 'rejected', 'fulfilled'],
  )
})

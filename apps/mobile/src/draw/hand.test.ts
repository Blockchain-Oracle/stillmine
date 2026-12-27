import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as later } from 'node:timers/promises'
import { inTurn } from './hand.ts'

/** Until everything that waited had its turn, however busy the computer is. */
const settled = async () => {
  await new Promise<void>((done) => inTurn(done))
  await later(5)
}

test('presses that come at once each find the page as the one before left it', async () => {
  // What's typed, and what of it has been drawn. A press works from what was drawn.
  let typed = ''
  let drawn = ''
  const press = (key: string) => () => {
    typed = drawn + key
    queueMicrotask(() => {
      drawn = typed
    })
  }
  for (const key of ['1', '.', '5']) inTurn(press(key))
  assert.equal(typed, '1', 'only the first at once')
  await settled()
  assert.equal(drawn, '1.5')
})

test('one that goes wrong doesn’t hold up the next', async () => {
  let done = 0
  assert.throws(() =>
    inTurn(() => {
      throw new Error('no')
    }),
  )
  inTurn(() => done++)
  await settled()
  assert.equal(done, 1)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Stellar } from '@stillmine/core/chain'
import { Blocks } from './blocks.ts'

/** Stellar, with a new block at every question. */
const moving = (at: number) => {
  let sequence = at
  return { ask: async () => ({ sequence: sequence++ }) } as unknown as Stellar
}

test('what couldn’t be read comes again, and a restart goes on from where it was', async () => {
  const blocks = new Blocks(moving(105))
  const asked: [number, number][] = []
  let on = true
  await new Promise<void>((done) => {
    blocks.each(
      () => on,
      async (from, to) => {
        asked.push([from, to])
        if (asked.length === 1) throw new Error('no answer')
        if (asked.length === 3) {
          on = false
          done()
        }
        // Only a part of it, the second time.
        return asked.length === 2 ? 103 : to
      },
      100,
    )
    blocks.wake()
  })
  assert.deepEqual(
    asked.map(([from]) => from),
    [101, 101, 104],
  )
})

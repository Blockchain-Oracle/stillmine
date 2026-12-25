/** Checking that words were written down: the right one is always there, and never twice. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ask, choices, newWords } from './words.ts'

test('the right word is always among them, once, and the others are theirs too', () => {
  for (let i = 0; i < 200; i++) {
    const all = newWords().split(' ')
    for (const n of ask()) {
      const some = choices(all, n)
      assert.equal(some.length, 4)
      assert.equal(new Set(some).size, 4)
      assert.ok(some.includes(all[n - 1] as string))
      assert.ok(some.every((w) => all.includes(w)))
    }
  }
})
test('a word that comes twice is offered once', () => {
  const all = Array.from({ length: 24 }, (_, i) => (i < 20 ? 'river' : `stone${i}`))
  const some = choices(all, 1)
  assert.deepEqual([some.length, new Set(some).size], [4, 4])
})

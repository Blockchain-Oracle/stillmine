import assert from 'node:assert/strict'
import { test } from 'node:test'

process.env.DATA = ':memory:'
const { Pictures } = await import('./public.ts')

const drawing = (letters: number) =>
  `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"><!--${'x'.repeat(letters)}--></svg>`
const MB = 1_000_000

test('a picture that failed doesn’t take the server down once the store is full', async () => {
  const p = new Pictures()
  await assert.rejects(p.get('gone', async () => undefined))
  await assert.rejects(p.get('not a picture', async () => 'data:text/plain,hello'))
  for (let i = 0; i < 20; i++) await p.get(`${i}`, async () => drawing(5.9 * MB))
  // An unhandled failure would have ended this test by now.
  await new Promise((next) => setTimeout(next, 20))
  const { bytes, count } = p.holds
  assert.ok(bytes <= 96 * MB && bytes > 90 * MB, `${bytes}`)
  // Only as many went as had to: sixteen that fit, and the two that failed.
  assert.equal(count, 18)
  // The newest is still the same one, not fetched again.
  await p.get('19', async () => assert.fail('It was here'))
})

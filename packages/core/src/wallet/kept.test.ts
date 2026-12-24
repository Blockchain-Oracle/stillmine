import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Keep, Kept, Saved } from './index.ts'
import { shared } from './kept.ts'

const wallet = (owner: string) => ({ owner, name: owner }) as Saved
const making = { owner: 'B', guard: 'C1' } as Kept['making']

/** One device's storage, slow enough for two windows to get in each other's way. */
function device(first: Kept) {
  let on = first
  const soon = () => new Promise((r) => setTimeout(r, 1))
  const keep: Keep = {
    read: () => soon().then(() => structuredClone(on)),
    write: (k) =>
      soon().then(() => {
        on = structuredClone(k)
      }),
  }
  return { keep, on: () => on }
}

test('a window left open never wipes what another one is halfway through', async () => {
  const d = device({ wallets: [wallet('A')], current: 'A', used: 1 })
  const [open, busy] = [shared(d.keep), shared(d.keep)]
  await Promise.all([open.read(), busy.read()])

  await busy.change((k) => ({ ...k, making }))
  await open.change((k) => ({ ...k, used: 2 }))

  assert.deepEqual(d.on(), { wallets: [wallet('A')], current: 'A', used: 2, making })
  assert.deepEqual(open.get().making, making)
})

test('changes from two windows at the same moment all land', async () => {
  const d = device({ wallets: [], used: 0 })
  const windows = [shared(d.keep), shared(d.keep)]
  const names = Array.from({ length: 10 }, (_, i) => `W${i}`)
  await Promise.all(
    names.map((n, i) => windows[i % 2]?.change((k) => ({ ...k, wallets: [...k.wallets, wallet(n)] }))),
  )
  assert.deepEqual(
    d
      .on()
      .wallets.map((w) => w.owner)
      .sort(),
    names,
  )
})

test('storage that can’t be read is never written over', async () => {
  let wrote = false
  const s = shared({
    read: () => Promise.reject(new Error('Unreadable')),
    write: async () => {
      wrote = true
    },
  })
  await assert.rejects(s.change((k) => ({ ...k, used: 1 })))
  assert.equal(wrote, false)
})

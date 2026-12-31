import type { Health, Saved } from '@stillmine/core/wallet'
import { expect, test } from 'vitest'
import { changed, listed, others } from './keys.ts'
import { healing, onlyA, trouble } from './says.ts'

const health = (keys: string[], more: Partial<Health> = {}) => ({ keys, stands: 'fine', ...more }) as Health
const saved = {
  key: 'aaaa',
  keys: {
    bbbb: { is: 'words', at: 0 },
    cccc: { is: 'passkey', at: 0, old: true },
    dddd: { is: 'passkey', at: 0, on: 'Chrome on Mac' },
    eeee: { is: 'passkey', at: 0, on: 'Chrome on Mac' },
  },
} as unknown as Saved

test('unknown keys are shown before familiar devices so they can be noticed', () => {
  const rows = listed(health(['bbbb', 'dddd', 'unknown', 'aaaa', 'cccc']), saved)
  expect(rows.map((k) => [k.key, k.is])).toEqual([
    ['aaaa', 'here'],
    ['unknown', 'other'],
    ['cccc', 'old'],
    ['bbbb', 'words'],
    ['dddd', 'device'],
  ])
  expect(others(rows).map((k) => k.key)).toEqual(['unknown', 'cccc', 'dddd'])
})

test('two devices with the same description can still be told apart', () => {
  const rows = listed(health(['aaaa', 'dddd', 'eeee']), saved)
  expect(rows[0]?.tag).toBe('aaaa')
  expect(rows.find((r) => r.key === 'dddd')?.note).toContain('dddd')
  expect(rows.find((r) => r.key === 'eeee')?.note).toContain('eeee')
})

test('a device added while the list was open stops a removal before it can cut that device off', async () => {
  const before = health(['a', 'b'])
  expect(await changed(async () => ({ data: health(['a', 'b', 'c']), isError: false }), before)).toBe(
    'A key was added just now. Look at the list again.',
  )
  expect(await changed(async () => ({ data: health(['a']), isError: false }), before)).toBeUndefined()
})

test('an old key list is never enough to remove a device while Stellar cannot be reached', async () => {
  for (const reply of [{ data: health(['a']), isError: true }, { isError: false }])
    expect(await changed(async () => reply, health(['a']))).toBe('Couldn’t reach Stellar.')
})

test('an open visit takes precedence over a coin which is not ready to send', () => {
  const h = health([], { stands: 'open', visit: true, added: ['native'] } as unknown as Partial<Health>)
  expect(trouble(h)?.title).toBe('Open for other sites')
  expect(trouble(h, true)?.fix).toBe('It’s still open. Try again.')
})

test('a problem with one coin is explained as a coin problem and healed as one', () => {
  const h = health([], { stands: 'loose', added: ['native'] })
  expect(trouble(h)).toEqual({ title: 'XLM can’t be sent yet', fix: 'Get it ready' })
  expect(healing(h)).toEqual({ kind: 'renew', heals: 'coins' })
  expect(trouble(health([], { stands: 'left' }))).toBeUndefined()
})

test('a coin refusal is local only while it has not left the wallet open', () => {
  type Change = Parameters<typeof onlyA>[1]
  const c = { want: { kind: 'coin', coin: 'AQUA:G' } } as Change
  expect(onlyA('coin', c)).toBe(true)
  expect(onlyA('collection', c)).toBe(false)
  expect(onlyA('coin', { want: { kind: 'drop', coin: 'AQUA:G' } } as Change)).toBe(true)
  expect(onlyA('coin', { ...c, stopped: { code: 'busy', open: true } } as Change)).toBe(false)
})

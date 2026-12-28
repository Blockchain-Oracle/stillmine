import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { fromAddress, keepPlace } from './place.ts'

const NOW = Date.UTC(2026, 11, 28, 12)
const kept = new Map<string, string>()
let entries: { key: string; index: number; url: string }[]
let state: unknown
let location: URL
beforeEach(() => {
  mock.timers.enable({ apis: ['Date', 'setInterval'], now: NOW })
  kept.clear()
  state = null
  location = new URL('chrome-extension://test/popup.html')
  entries = [{ key: '0', index: 0, url: location.href }]
  const put = (value: unknown, url: string, pushes: boolean) => {
    state = value
    location = new URL(url, location.href)
    Object.assign(globalThis, { location })
    const index = pushes ? entries.length : entries.length - 1
    entries[index] = { key: `${index}`, index, url: location.href }
  }
  Object.assign(globalThis, {
    location,
    localStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    },
    history: {
      get state() {
        return state
      },
      replaceState: (value: unknown, _title: string, url: string) => put(value, url, false),
      pushState: (value: unknown, _title: string, url: string) => put(value, url, true),
    },
    window: {
      navigation: {
        get currentEntry() {
          return entries.at(-1)
        },
        entries: () => entries,
        addEventListener() {},
      },
      addEventListener() {},
    },
  })
})
afterEach(() => mock.timers.reset())
const save = (pages: { at: string; state?: unknown }[], age = 0) =>
  kept.set('stillmine-popup', JSON.stringify({ when: NOW - age, pages }))

test('a popup closed to copy an address opens at the same unfinished payment', () => {
  save([
    { at: '/send', state: null },
    { at: '/send/amount', state: { from: '/send' } },
  ])
  keepPlace()
  assert.equal(location.hash, '#/send/amount')
  assert.deepEqual(state, { from: '/send' })
  assert.equal(entries.length, 2)
})

test('a backup screen is never shown again to whoever opens the popup next', () => {
  for (const at of ['/bring', '/backup', '/protection/words']) {
    save([{ at }])
    keepPlace()
    assert.equal(location.hash, '')
  }
})

test('secret screens in the way back are removed before a normal page is restored', () => {
  save([{ at: '/protection/words' }, { at: '/settings', state: { from: '/' } }])
  keepPlace()
  assert.equal(location.hash, '#/settings')
  assert.equal(entries.length, 1)
})

test('an old draft and a receipt that was already seen stop returning to the popup', () => {
  for (const [at, age] of [
    ['/send/amount', 300_000],
    ['/payment/one', 60_000],
    ['/activity/one', 60_000],
  ] as const) {
    save([{ at }], age)
    keepPlace()
    assert.equal(location.hash, '')
  }
})

test('an explicitly opened page takes precedence over what a previous popup remembered', () => {
  Object.assign(globalThis, { location: new URL('chrome-extension://test/popup.html#/receive') })
  save([{ at: '/send/amount' }])
  keepPlace()
  assert.equal(globalThis.location.hash, '#/receive')
})

test('an address opened for a backup keeps its purpose and removes it from the address bar', () => {
  Object.assign(globalThis, { location: new URL('chrome-extension://test/app.html?for=backup#/bring') })
  fromAddress()
  assert.equal(state, 'backup')
  assert.equal(location.search, '')
})

import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { fingers, keyAt } from './fingers.ts'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'erase']
const ROOM = { left: 10, top: 500, width: 300, height: 240 }
const at = (key: string) => {
  const i = KEYS.indexOf(key)
  return [60 + (i % 3) * 100, 530 + Math.floor(i / 3) * 60] as const
}
function keypad() {
  let typed = ''
  const f = fingers((key) => {
    typed += key
  })
  return {
    ...{ gone: f.gone, click: f.click, typed: () => typed },
    down: (finger: number, key: string) => f.down(finger, keyAt(KEYS, at(key), ROOM), at(key)),
    up: (finger: number, key: string) => f.up(finger, at(key)),
  }
}

test('every key is found by its place, and nothing beside them', () => {
  for (const key of KEYS) assert.equal(keyAt(KEYS, at(key), ROOM), key)
  for (const beside of [
    [5, 530],
    [311, 530],
    [60, 499],
    [60, 741],
  ] as const)
    assert.equal(keyAt(KEYS, beside, ROOM), undefined)
})

test('one finger after another', () => {
  const k = keypad()
  for (const key of ['1', '.', '5']) {
    k.down(0, key)
    k.up(0, key)
    // The phone makes a press of it as well.
    k.click(key)
  }
  assert.equal(k.typed(), '1.5')
})

test('thumbs that overlap, whichever lifts first', () => {
  const k = keypad()
  k.down(0, '1')
  k.down(1, '.')
  k.up(0, '1')
  k.down(0, '5')
  k.up(0, '5')
  k.up(1, '.')
  assert.equal(k.typed(), '1.5')
})

test('the same key with both thumbs, and a finger told of twice', () => {
  const k = keypad()
  k.down(0, '5')
  k.down(1, '5')
  k.down(1, '5')
  k.up(0, '5')
  k.up(1, '5')
  k.up(1, '5')
  assert.equal(k.typed(), '55')
})

test('one that slides away or scrolls the page types nothing', () => {
  const k = keypad()
  k.down(0, '1')
  k.up(0, '7')
  k.click('1')
  k.down(0, '5')
  k.gone(0)
  assert.equal(k.typed(), '')
})

test('a press without a finger counts', () => {
  mock.timers.enable({ apis: ['Date'], now: 1_000_000 })
  const k = keypad()
  k.click('1')
  k.down(0, '5')
  k.up(0, '5')
  k.click('5')
  mock.timers.tick(1_000)
  k.click('5')
  mock.timers.reset()
  assert.equal(k.typed(), '155')
})

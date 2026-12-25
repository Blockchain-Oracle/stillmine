import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  changed,
  cursorIn,
  erasedAhead,
  joined,
  pastedAmount,
  pointIn,
  pressed,
  showTyped,
} from './typing.ts'

/** Presses our own keys one after another, the way the page does: from what's shown, with the cursor where it was left. */
function press(keys: string[], locale: string) {
  const point = pointIn(locale)
  let value = ''
  let shown = ''
  let end = 0
  for (const key of keys) {
    const next = pressed(shown, end, end, key, point)
    value = next.value
    shown = showTyped(value, locale)
    end = cursorIn(shown, next.at, point)
  }
  return { value, shown }
}

test('the same keys make the same amount in every language, however it’s written', () => {
  for (const [locale, shown] of [
    ['en-US', '1,234,567.05'],
    ['pt-BR', '1.234.567,05'],
    ['id-ID', '1.234.567,05'],
    ['fr-FR', '1\u202f234\u202f567,05'],
    ['ar-u-nu-latn', '1,234,567.05'],
  ] as const) {
    const all = press([...'1234567', pointIn(locale), '0', '5'], locale)
    assert.deepEqual(all, { value: '1234567.05', shown }, locale)
    const less = press([...'1234', 'erase', 'erase', 'erase', 'erase', 'erase'], locale)
    assert.deepEqual(less, { value: '', shown: '' }, locale)
  }
})

test('a mark we put there is never read as a point, and one they typed always is', () => {
  // "1,234" on screen, and a 5 typed after it.
  assert.deepEqual(changed('1,2345', 6, '5', '.'), { value: '12345', at: 5 })
  // The comma of a phone keyboard, in a language that writes a point.
  assert.deepEqual(changed('1,234,', 6, ',', '.'), { value: '1234.', at: 5 })
  assert.deepEqual(changed('1.2345', 6, '5', ','), { value: '12345', at: 5 })
  assert.deepEqual(changed('1.234.', 6, '.', ','), { value: '1234.', at: 5 })
  // One of our marks was deleted: nothing they typed is gone.
  assert.equal(changed('1234', 1, null, '.').value, '1234')
})

test('what’s pasted is the number it reads as on this screen', () => {
  const same = {
    '1,234.5': '1234.5',
    '1.234,5': '1234.5',
    '1,234,567': '1234567',
    '1,00,000': '100000',
    '1.234.567,89 XLM': '1234567.89',
    'Pay 25.00.': '25.00',
    '12,5': '12.5',
    '0,125': '0.125',
    '1234,567': '1234.567',
    '.5': '.5',
    '١٬٢٣٤٫٥': '1234.5',
  }
  for (const locale of ['en-US', 'pt-BR', 'fr-FR'])
    for (const [text, want] of Object.entries(same)) assert.equal(pastedAmount(text, locale), want, text)
  // Alone, one mark and three digits can be either. It's whichever this language would have written.
  assert.deepEqual([pastedAmount('1,234', 'en-US'), pastedAmount('1.234', 'en-US')], ['1234', '1.234'])
  assert.deepEqual([pastedAmount('1,234', 'pt-BR'), pastedAmount('1.234', 'pt-BR')], ['1.234', '1234'])
  assert.deepEqual([pastedAmount('1,234', 'fr-FR'), pastedAmount('1.234', 'fr-FR')], ['1.234', '1.234'])
})

test('Delete takes the digit behind our mark, and never one it didn’t touch', () => {
  // "1,234" with the cursor before the comma: the comma went, and the 2 was meant.
  assert.deepEqual(erasedAhead('1,234', '1234', 1, '.'), { value: '134', at: 1 })
  // "0.05" with the cursor in front: the 0 went, and comes back. The amount may not become a hundred times more.
  assert.equal(erasedAhead('0.05', '.05', 0, '.').value, '0.05')
  assert.deepEqual(erasedAhead('1,234', '1,34', 2, '.'), { value: '134', at: 1 })
  // A whole selection.
  assert.equal(erasedAhead('1,234', '', 0, '.').value, '')
})

test('digits of an Arabic keyboard are typed like any others', () => {
  assert.deepEqual(changed('1٢', 2, '٢', '.'), { value: '12', at: 2 })
  assert.deepEqual(changed('١٢٣', 3, null, '.'), { value: '123', at: 3 })
})

test('the cursor stays where they were working', () => {
  // 9 put in front of the 2 of "1,234".
  const next = changed('1,9234', 3, '9', '.')
  assert.deepEqual(next, { value: '19234', at: 2 })
  assert.equal(cursorIn(showTyped(next.value, 'en-US'), next.at, '.'), 2)
  assert.deepEqual(pressed('1,234', 0, 5, '7', '.'), { value: '7', at: 1 })
})

test('it starts the way a number starts', () => {
  assert.deepEqual(joined('', '.', ''), { value: '0.', at: 2 })
  assert.deepEqual(joined('0', '5', ''), { value: '5', at: 1 })
  assert.deepEqual(joined('0', '0', ''), { value: '0', at: 1 })
  assert.deepEqual(joined('1.5', '.', ''), { value: '1.5', at: 3 })
  // More digits than there is money are still shown exactly as typed.
  assert.equal(showTyped('99999999999999999999', 'en-US'), '99999999999999999999')
})

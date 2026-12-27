// A sum read wrong is a sum paid wrong, so this is about how amounts are written, and about never guessing.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readAmount, readSentence } from './sentence.ts'

const about = {
  people: [
    { of: 'ANA', names: ['Ana'] },
    { of: 'ANABEL', names: ['Anabel Souza'] },
    { of: 'JOSE', names: ['José', 'jose*example.com'] },
  ],
  coins: [
    { id: 'native', code: 'XLM', name: 'Stellar Lumens' },
    { id: 'USDC:G', code: 'USDC', name: 'USD Coin' },
    { id: 'EURC:G', code: 'EURC', name: 'Euro Coin' },
  ],
  verbs: { pay: 'pay, send', ask: 'ask', swap: 'swap', buy: 'buy', small: 'to, for, in, with' },
  group: ',',
}
const read = (text: string) => readSentence(text, about)

test('a thousand is what their language calls one', () => {
  assert.equal(readAmount('1,000', ','), '1000')
  assert.equal(readAmount('1,000', '.'), '1')
  assert.equal(readAmount('1.000', '.'), '1000')
  assert.equal(readAmount('1.000,50', '.'), '1000.5')
  assert.equal(readAmount('1,000.50', ','), '1000.5')
  assert.equal(readAmount('0,5', ','), '0.5')
  assert.equal(readSentence('1 000 xlm', { ...about, group: '\u202f' })?.amount, '1000')
})
test('what isn’t an amount is never made into one', () => {
  for (const text of ['12,34,567', '1,00.5', '5.123456789', '0', '99999999999999999999'])
    assert.equal(readAmount(text, ','), undefined, text)
})
test('the order of the words doesn’t matter, and the closest name comes first', () => {
  for (const text of ['20 to Ana', 'ana 20', 'pay ana 20'])
    assert.deepEqual([read(text)?.amount, read(text)?.who], ['20', ['ANA', 'ANABEL']], text)
  assert.deepEqual(read('$20 jose'), { who: ['JOSE'], amount: '20', coin: 'USDC:G' })
})
test('the amount is in the coin beside it, and buying never fills in what they give', () => {
  assert.deepEqual(read('swap usdc 100 xlm'), {
    ...{ who: [], does: 'swap', amount: '100', coin: 'native', into: 'USDC:G' },
  })
  assert.deepEqual(read('buy 10 eurc with xlm'), { who: [], does: 'swap', into: 'EURC:G', coin: 'native' })
})
test('one word that belongs to nobody, and it’s only something to look for', () => {
  for (const text of ['20 20 ana', 'ana', 'xlm', 'ana 20 xlm usdc']) assert.equal(read(text), undefined, text)
  for (const text of ['rent 20', '20 to zoe', '20 abc'])
    assert.deepEqual(Object.keys(read(text) ?? {}), ['who', 'lost'], text)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { meant } from './typed.ts'

const ANA = 'GCGS5Z5IKLO6RE34PMBZI5KB56FLPTQOAQZ4JX7V4KIAKWGTE57HT5AX'

test('an address, however it was pasted', () => {
  assert.deepEqual(meant(ANA), { is: 'address', to: ANA })
  assert.deepEqual(
    meant(
      ` ${ANA.toLowerCase()
        .match(/.{1,4}/g)
        ?.join(' ')} `,
    ),
    { is: 'address', to: ANA },
  )
})
test('half of one isn’t a mistake yet, and a whole wrong one is', () => {
  assert.deepEqual(meant(ANA.slice(0, 20)), { is: 'part', wrong: false })
  assert.deepEqual(meant(`${ANA.slice(0, 55)}A`), { is: 'part', wrong: true })
  assert.deepEqual(meant('0x52908400098527886E0F7030069857D2E4169EE7BB12345678901234567'), {
    is: 'part',
    wrong: true,
  })
})
test('names, links and everyone else', () => {
  assert.deepEqual(meant('Ada*Example.com'), { is: 'star', name: 'Ada*Example.com' })
  assert.deepEqual(meant('Grandma Lee'), { is: 'search', text: 'grandma lee' })
  assert.deepEqual(meant('Gregoria'), { is: 'search', text: 'gregoria' })
  const link = meant(`web+stellar:pay?destination=${ANA}&amount=5`)
  assert.equal(link.is === 'link' && link.link.kind === 'ask' && link.link.ask.amount, '5')
})

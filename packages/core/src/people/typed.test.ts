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
})
test('an address from another network, and what only looks like one', () => {
  const it = '0x52908400098527886E0F7030069857D2E4169EE7'
  assert.deepEqual(meant(` ${it} `), { is: 'other', text: it })
  assert.deepEqual(meant('0x5290'), { is: 'other', text: '0x5290' })
  assert.deepEqual(meant(`${it}BB12345678901234567`), { is: 'other', text: `${it}BB12345678901234567` })
  assert.deepEqual(meant(`${it.slice(0, 41)}O`), { is: 'other', text: `${it.slice(0, 41)}O` })
  assert.deepEqual(meant(`ethereum:${it}`), { is: 'other', text: it })
  assert.deepEqual(meant(`ethereum:${it}@8453`), { is: 'other', text: it, chain: 8453 })
  // Its first address is the coin's own. Money sent there is gone.
  assert.notEqual(meant(`ethereum:${it}@1/transfer?address=${it}&uint256=1`).is, 'other')
  assert.deepEqual(meant('0xMaki'), { is: 'search', text: '0xmaki' })
})
test('one on Solana has only its length and its letters to show for it', () => {
  const it = 'BRRQ4qUdTgWtoGQBV6bpQgFeYWBe4iP1FdRSd4ahPEqo'
  for (const way of [it, ` ${it} `, `solana:${it}`]) assert.deepEqual(meant(way), { is: 'other', text: it })
  assert.deepEqual(meant(it.slice(0, 30)), { is: 'other', text: it.slice(0, 30) })
  assert.deepEqual(meant(`${it}4`), { is: 'other', text: `${it}4` })
  // A code that asks for more than an address, a Stellar one in small letters, and a very long name.
  assert.notEqual(meant(`solana:${it}?amount=1`).is, 'other')
  for (const none of [ANA.slice(0, 40).toLowerCase(), ANA.slice(0, 40), 'Maximiliana Alexandrina Smith 2nd'])
    assert.notEqual(meant(none).is, 'other', none)
})
test('names, links and everyone else', () => {
  assert.deepEqual(meant('Ada*Example.com'), { is: 'star', name: 'Ada*Example.com' })
  assert.deepEqual(meant('Grandma Lee'), { is: 'search', text: 'grandma lee' })
  assert.deepEqual(meant('Gregoria'), { is: 'search', text: 'gregoria' })
  const link = meant(`web+stellar:pay?destination=${ANA}&amount=5`)
  assert.equal(link.is === 'link' && link.link.kind === 'ask' && link.link.ask.amount, '5')
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Round } from './check.ts'
import type { Room, RoundNow } from './live.ts'
import { roomsWith } from './rooms.ts'

const round: Round = { coin: 'BTC', minutes: 5, start: 1_798_640_700 }
const name = 'BTC-5-1798640700'
const there: Room = `round:testnet:${name}`
const soon = () => new Promise((r) => setTimeout(r))
const now: RoundNow = { name, up: '5', down: '7', many: 2, faces: [] }

test('Two parts of a page share a room, and it’s only left when both are gone', async () => {
  const said: Room[][] = []
  const rooms = roomsWith((list) => said.push(list))
  let [one, two] = [0, 0]
  const outOne = rooms.enter(there, () => one++)
  const outTwo = rooms.enter(there, () => two++)
  await soon()
  assert.deepEqual(said, [[there]])
  rooms.hear({ type: 'round', network: 'testnet', round: now, now: Date.now() })
  // Whoever came second got nothing of their own from our server, and still knows it.
  assert.deepEqual([one, two, rooms.round('testnet', round)?.down], [1, 1, '7'])
  outOne()
  outOne()
  await soon()
  assert.equal(said.length, 1)
  outTwo()
  await soon()
  assert.deepEqual(said[1], [])
  assert.equal(rooms.round('testnet', round), undefined)
  // Something that was still on its way when they left isn't kept.
  rooms.hear({ type: 'round', network: 'testnet', round: now, now: Date.now() })
  assert.equal(rooms.round('testnet', round), undefined)
})

test('A page with many slips says where it is once, and keeps what it knows when one part takes over from another', async () => {
  const said: Room[][] = []
  const rooms = roomsWith((list) => said.push(list))
  const out = rooms.enter(there, () => {})
  for (let i = 1; i <= 30; i++) rooms.enter(`round:testnet:ETH-5-${round.start + i * 300}`, () => {})
  await soon()
  assert.deepEqual([said.length, said[0]?.length], [1, 31])
  rooms.hear({ type: 'round', network: 'testnet', round: now, now: Date.now() })
  out()
  rooms.enter(there, () => {})
  await soon()
  assert.equal(rooms.round('testnet', round)?.down, '7')
})

test('When the public price lands, the whole line moves to it', () => {
  const rooms = roomsWith(() => {})
  rooms.enter('price:BTC', () => {})
  rooms.hear({ ...{ type: 'line', coin: 'BTC', now: Date.now() }, points: [[10, 100]], off: 1 })
  rooms.hear({ type: 'price', coin: 'BTC', at: 11, usd: 102, off: 1 })
  // Twice the same one, as after a short break in the line.
  rooms.hear({ type: 'price', coin: 'BTC', at: 11, usd: 102, off: 1 })
  const all = () => rooms.price('BTC')?.points.map((p) => p.usd)
  assert.deepEqual(all(), [101, 103])
  rooms.hear({ type: 'price', coin: 'BTC', at: 12, usd: 103, off: -1 })
  assert.deepEqual(all(), [99, 101, 102])
})

test('A clock that’s wrong is put right by our server’s', () => {
  const rooms = roomsWith(() => {})
  rooms.enter(there, () => {})
  const real = Date.now() + 180_000
  rooms.hear({ type: 'round', network: 'testnet', round: now, now: real - 900 })
  rooms.hear({ type: 'round', network: 'testnet', round: now, now: real })
  assert.ok(Math.abs(rooms.now() * 1_000 - real) < 100)
})

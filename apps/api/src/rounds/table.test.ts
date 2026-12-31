import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ROUND } from '@stillmine/core/config'
import type { Round } from '@stillmine/core/rounds/check'
import { type RoomMessage, roomIn } from '@stillmine/core/rounds/live'
import { Lines } from './line.ts'
import { type RoomLine, roundRooms } from './rooms.ts'
import { type Heard, Table } from './table.ts'

const START = 1_798_640_700
const round: Round = { coin: 'BTC', minutes: 5, start: START }
const [ADA, BEN] = ['CADA', 'CBEN']
const bet = (who: string, up: bigint, down: bigint, pot: [bigint, bigint]): Heard => ({
  ...{ type: 'bet', round, who, to: `G${who}`, up: `${up}`, down: `${down}` },
  pot: [`${pot[0]}`, `${pot[1]}`],
})
const price = (at: number, usd: number): Heard => ({ type: 'price', coin: 'BTC', at, usd })

test('a round is told from its events: who is in, how much, and what decided it', () => {
  const t = new Table('testnet')
  assert.deepEqual(t.now(round), { name: `BTC-5-${START}`, up: '0', down: '0', many: 0, faces: [] })
  t.hear(bet(ROUND.house, 550n, 550n, [550n, 550n]))
  t.hear(bet(ADA, 30n, 0n, [580n, 550n]))
  t.hear(bet(BEN, 0n, 70n, [580n, 620n]))
  t.hear(bet(ADA, 50n, 0n, [600n, 620n]))
  // Ours is told apart from people's, and the largest comes first.
  const now = t.now(round)
  assert.deepEqual(
    [now.up, now.down, now.many, now.faces, now.ours],
    [...['600', '620', 2], [`G${BEN}`, `G${ADA}`], '550'],
  )
  assert.deepEqual(t.hear(price(START, 48_000)), [`BTC-5-${START}`])
  t.hear(price(START + 300, 48_090))
  assert.deepEqual([t.now(round).from, t.now(round).to], [48_000, 48_090])
})

test('money goes out when a round can be decided, once', () => {
  const t = new Table('testnet')
  t.hear(bet(ADA, 30n, 0n, [30n, 0n]))
  // Nobody on the other side, and nobody can come any more.
  assert.equal(t.due(START - ROUND.step - 1).length, 0)
  assert.equal(t.due(START - ROUND.step).length, 1)
  t.hear(bet(BEN, 0n, 70n, [30n, 70n]))
  assert.equal(t.due(START + 299).length, 0)
  // Over, and its price isn't there yet. One that's very late may never come, so the contract is asked.
  assert.equal(t.due(START + 310).length, 0)
  assert.equal(t.due(START + 601).length, 1)
  t.hear(price(START + 300, 48_090))
  assert.equal(t.due(START + 310).length, 1)
  t.hear({ type: 'ended', round, went: 'up' })
  t.hear({ type: 'paid', round, who: ADA, got: '97', went: 'up', hash: 'x' })
  assert.deepEqual([...(t.due(START + 330)[0]?.people.keys() ?? [])], [BEN])
  t.hear({ type: 'paid', round, who: BEN, got: '0', went: 'up', hash: 'x' })
  assert.equal(t.due(START + 340).length, 0)
  // Everybody who was in is still told.
  assert.equal(t.now(round).many, 2)
})

test('the line is moved by what lay between us and Reflector', () => {
  const lines = new Lines()
  for (let at = START - 320; at <= START; at++) lines.add('BTC', at, 48_000)
  lines.meets('BTC', START, 48_012)
  assert.equal(Math.round(lines.off.get('BTC') ?? 0), 12)
  // One percent apart isn't a difference between two markets. Something's wrong, and the line stays.
  lines.meets('BTC', START, 49_000)
  assert.equal(Math.round(lines.off.get('BTC') ?? 0), 12)
  // Without all five minutes there's nothing to compare.
  lines.meets('ETH', START, 1_600)
  assert.equal(lines.off.get('ETH'), undefined)
})

test('a page hears only the rooms it is in, and what it missed when it comes', () => {
  const heard: RoomMessage[] = []
  const line: RoomLine = { send: (text) => heard.push(JSON.parse(text)) }
  const asked: string[][] = []
  roundRooms.starts((m) => asked.push(m.rooms))
  roundRooms.hear({ ...{ kind: 'price', coin: 'BTC', at: 1_000, usd: 48_000 }, off: 5 })
  roundRooms.set(line, [
    'price:BTC',
    `round:testnet:BTC-5-${START}`,
    'price:DOGE',
    'round:testnet:BTC-7-1',
    3,
  ])
  assert.deepEqual(asked.at(-1), ['price:BTC', `round:testnet:BTC-5-${START}`])
  const [first, second] = heard
  assert.ok(first?.type === 'line' && first.off === 5 && first.points.length === 1)
  assert.ok(second?.type === 'round' && second.round.name === `BTC-5-${START}`)
  roundRooms.hear({ ...{ kind: 'price', coin: 'ETH', at: 1_001, usd: 1_600 }, off: 0 })
  roundRooms.hear({ ...{ kind: 'price', coin: 'BTC', at: 1_001, usd: 48_001 }, off: 5 })
  assert.equal(heard.length, 3)
  // Said again to keep the line awake: nothing new to hear.
  roundRooms.set(line, ['price:BTC', `round:testnet:BTC-5-${START}`])
  assert.equal(heard.length, 3)
  roundRooms.leave(line)
  assert.deepEqual(asked.at(-1), [])
  roundRooms.hear({ ...{ kind: 'price', coin: 'BTC', at: 1_002, usd: 48_002 }, off: 5 })
  assert.equal(heard.length, 3)
})

test('somebody with many slips still hears the price, and their newest rounds', () => {
  const asked: string[][] = []
  roundRooms.starts((m) => asked.push(m.rooms))
  const many: RoomLine = { send: () => {} }
  const slips = Array.from({ length: 100 }, (_, i) => `round:testnet:BTC-5-${START + i * 300}`)
  roundRooms.set(many, [...slips, 'price:BTC'])
  const last = asked.at(-1) ?? []
  assert.equal(last.length, 65)
  assert.ok(last.includes('price:BTC') && last.includes(slips.at(-1) as string))
  roundRooms.leave(many)
})

test('a line that can’t keep up misses a price', () => {
  let told = 0
  const slow: RoomLine = { send: () => told++, raw: { bufferedAmount: 100_000 } }
  roundRooms.set(slow, ['price:SOL'])
  roundRooms.hear({ ...{ kind: 'price', coin: 'SOL', at: 1_000, usd: 60 }, off: 0 })
  assert.equal(told, 1)
  roundRooms.leave(slow)
})

test('only rooms of ours', () => {
  for (const no of [
    'price:DOGE',
    'price:BTC:x',
    'round:testnet:BTC-5-1',
    'round:moon:BTC-5-1798640700',
    '',
    4,
  ])
    assert.equal(roomIn(no), undefined)
})

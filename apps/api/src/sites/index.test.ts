/** What another site may be, and what a page may say to our server about one. */
import assert from 'node:assert/strict'
import { test } from 'node:test'

process.env.DATA = ':memory:'
const { answerFrom, crowded, gives, hostIn, makesRoom, SENDS, SIGNS, wanted, whoIs } = await import(
  './index.ts'
)
const { asks: kept, sites } = await import('../phone/store.ts')

const [here, there] = ['stellar:testnet', 'stellar:pubnet']
const asks = (chains: string[], methods = [SIGNS], events: string[] = []) => ({
  stellar: { chains, methods, events },
})
const can = (must: object, may: object = {}) =>
  gives('testnet', {
    params: {
      pairingTopic: '',
      proposer: { metadata: {} },
      requiredNamespaces: must,
      optionalNamespaces: may,
    } as never,
  })

test('a site gets only the two things we do, on the network they’re on', () => {
  const more = asks([here], [SENDS, 'stellar_signMessage', 'stellar_signAuthEntry'])
  assert.deepEqual(can(asks([here]), more), { methods: [SIGNS, SENDS], events: [] })
  // Newer kits ask for everything as a wish.
  assert.deepEqual(can({}, asks([here, there], [SIGNS, 'stellar_signMessage'])), {
    methods: [SIGNS],
    events: [],
  })
  assert.deepEqual(can({}, { 'stellar:testnet': { methods: [SIGNS] } }), { methods: [SIGNS], events: [] })
})
test('a site that wants something else is told no before anyone looks at it', () => {
  assert.equal(can(asks([there])), 'network')
  assert.equal(can(asks([here, there])), 'network')
  assert.equal(can({}, asks([there])), 'network')
  assert.equal(can(asks([here], [SIGNS, 'stellar_signMessage'])), 'needs')
  assert.equal(can({}, asks([here], ['stellar_signMessage'])), 'needs')
  assert.equal(can({ eip155: { chains: ['eip155:1'], methods: ['eth_sign'] }, ...asks([here]) }), 'needs')
  assert.equal(can({}), 'needs')
})
const who = (metadata: object, verified?: object) =>
  whoIs({ params: { proposer: { metadata } } as never, ...(verified && { verifyContext: { verified } }) })
test('who a site says it is, and where it really is', () => {
  const meta = { name: 'Blend', url: 'https://testnet.blend.capital/app' }
  assert.deepEqual(who(meta), { name: 'Blend', says: 'testnet.blend.capital' })
  assert.deepEqual(who(meta, { validation: 'UNKNOWN', origin: 'https://x.y' }).real, undefined)
  assert.equal(who(meta, { validation: 'INVALID', origin: 'https://thief.example' }).real, 'thief.example')
  assert.equal(
    who(meta, { validation: 'VALID', origin: 'https://testnet.blend.capital', isScam: true }).scam,
    true,
  )
})
test('a site that says nothing about itself, or too much', () => {
  assert.deepEqual(who({ name: '', url: '' }), { name: '', says: '' })
  assert.deepEqual(who({}), { name: '', says: '' })
  assert.equal(who({ name: '<b>Pay</b>\u202e me\n'.repeat(20) }).name.length <= 40, true)
  assert.equal(who({ name: '\u202eknalB' }).name, 'knalB')
})
test('an address that looks like another one is written in plain letters', () => {
  assert.match(hostIn('https://blеnd.capital'), /^xn--[a-z0-9-]+\.capital$/)
  for (const x of ['javascript:alert(1)', 'data:text/html,x', '', undefined, `https://${'a'.repeat(90)}.com`])
    assert.equal(hostIn(x), '')
})
test('a page asks about its own sites by number, and nothing else gets through', () => {
  const id = 'ab'.repeat(16)
  assert.deepEqual(wanted(`${id}:0,${id}:17`), [
    { id, seen: 0 },
    { id, seen: 17 },
  ])
  for (const x of [undefined, '', id, `${id}:`, `${id}:1;`, `${id.toUpperCase()}:1`])
    assert.equal(wanted(x), undefined)
})
test('an answer is a paper, how it went, or a no', () => {
  assert.deepEqual(answerFrom({ ask: 1, envelope: 'AAAA' }), { ask: 1, answer: { envelope: 'AAAA' } })
  assert.deepEqual(answerFrom({ ask: 1, landed: true }), { ask: 1, answer: { landed: true } })
  assert.deepEqual(answerFrom({ ask: 1, no: 'cant', envelope: 'AAAA' }), { ask: 1, answer: { no: 'cant' } })
  for (const x of [
    {},
    { ask: 1 },
    { ask: '1', no: 'cant' },
    { ask: 1, no: 'maybe' },
    { ask: 1, envelope: '' },
  ])
    assert.equal(answerFrom(x), undefined)
})

test('connected sites don’t use up the room for new ones', () => {
  const [me, street, town] = ['me', 'street', 'town']
  const some = (n: number, ...visitor: string[]) => Array.from({ length: n }, () => ({ visitor }))
  const full = (waiting: number, connected: number, from = [me, street, town]) =>
    crowded([me, street, town], { waiting: some(waiting, ...from), connected: some(connected, ...from) })
  assert.equal(full(0, 0), false)
  // A family with eleven sites between them, and one more on its way.
  assert.equal(full(1, 11), false)
  assert.equal(full(29, 99), false)
  assert.equal(full(30, 0), true)
  assert.equal(full(0, 100), true)
  // Neighbours count too, only not as much.
  assert.equal(full(119, 0, ['neighbour', street, town]), false)
  assert.equal(full(120, 0, ['neighbour', street, town]), true)
  assert.equal(full(999, 5_000, ['somebody', 'elsewhere']), false)
  assert.equal(full(1_000, 0, ['somebody', 'elsewhere']), true)
})
test('whoever takes up every place only loses their own', () => {
  const none = new Set<string>()
  const one = (visitor: string, made: number) => ({ id: `${visitor} ${made}`, visitor: [visitor], made })
  const people = Array.from({ length: 4_000 }, (_, i) => one(`p${i}`, i))
  const crowd = Array.from({ length: 1_000 }, (_, i) => one(`bad${i % 10}`, 10_000 + i))
  assert.equal(makesRoom([...people, ...crowd.slice(1)], none), undefined)
  assert.equal(makesRoom([...people, ...crowd], none)?.made, 10_000)
  // Asking for something is no way to stay.
  assert.match(makesRoom([...people, ...crowd], new Set(crowd.map((s) => s.id)))?.id ?? '', /^bad/)
  // With one each, the oldest goes. One whose site waits for an answer goes last.
  const each = Array.from({ length: 5_000 }, (_, i) => one(`p${i}`, i))
  assert.equal(makesRoom(each, new Set(['p0 0']))?.made, 1)
})
test('what sites ask for is kept apart, and each only loses its own', () => {
  const site = (id: string, visitor: string) => {
    const s = { ...{ id, network: 'testnet' as const, owner: 'G', topic: id }, visitor: [visitor], made: 1 }
    sites.save({ ...s, who: { name: '', says: '' } })
    return { ...s, who: { name: '', says: '' } }
  }
  const [a, b] = [site('a', 'me'), site('b', 'them')]
  const later = Date.now() + 60_000
  const ask = (id: number, until = later) => ({ id, envelope: 'x'.repeat(100), sends: false, until })
  kept.add(a, ask(2))
  kept.add(a, ask(1))
  kept.add(b, ask(1, Date.now() - 1))
  assert.deepEqual(
    kept.of('a').map((x) => x.id),
    [2, 1],
  )
  assert.deepEqual(kept.of('b'), [])
  assert.deepEqual([...kept.busy()], ['a'])
  assert.deepEqual(kept.letters('me'), { theirs: 200, all: 300 })
  // Both picked the same number. Only one of them has run out.
  assert.deepEqual(kept.over(1), ['b'])
  kept.clean()
  assert.deepEqual(kept.letters('them'), { theirs: 0, all: 200 })
  sites.forget('a')
  assert.deepEqual(kept.letters('me'), { theirs: 0, all: 0 })
})
test('a page may ask about all of its sites at once', () => {
  const ids = (n: number) =>
    Array.from({ length: n }, (_, i) => `${i.toString(16).padStart(32, '0')}:0`).join(',')
  assert.equal(wanted(ids(1))?.length, 1)
  assert.equal(wanted(ids(100))?.length, 100)
  assert.equal(wanted(ids(101)), undefined)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atMinute, TIME } from '../config/index.ts'
import {
  type Action,
  after,
  again,
  begin,
  canClose,
  changesSoon,
  type Event,
  isDue,
  type Job,
  look,
  openLike,
  type ReasonCode,
  TODAY,
  wayOn,
} from './action.ts'
import { engine, type GoOn, type Judge, NotSaved, type Server } from './engine.ts'

const job = (n = 1, until = 124): Job => ({
  id: 'a1',
  network: 'testnet',
  call: `call ${n}`,
  approvals: [`approval ${n}`],
  proof: { by: 'mark', guard: 'C', made: 100, random: '00', until },
})
const what = {
  kind: 'send',
  coin: { id: 'native', code: 'XLM' },
  amount: '10',
  to: 'G',
} as const
const start = () => begin({ network: 'testnet', owner: 'G', what, job: job() }, 0)
const run = (a: Action, ...events: Event[]) => events.reduce((x, e, i) => after(x, e, i + 1), a)

const landed: Event = { type: 'happened', block: 110, hash: 'h' }
const busy: Event = { type: 'refused', public: true, reason: { code: 'busy' } }
const early: Event = { type: 'refused', public: false, reason: { code: 'too-little' } }
const sent: Event = { type: 'sent', hash: 'h' }
const notYet: Event = { type: 'not-seen', over: false }
const never: Event = { type: 'not-seen', over: true }

test('money behind a link is done once it’s there, and is looked after until nothing is left', () => {
  const link = { helper: 'L', coin: 'native', amount: '10', until: 10, from: 100, papers: { back: ['p'] } }
  const a = run({ ...start(), job: { ...job(), link } }, { type: 'taken' }, landed)
  assert.equal(a.state, 'done')
  const date = atMinute(10)
  assert.deepEqual([isDue(a, date), isDue(a, date + 6 * 60_000)], [false, true])
  const b = after(a, { type: 'emptied', how: 'back' }, 5)
  assert.deepEqual([b.state, b.emptied, isDue(b, date + 6 * 60_000)], ['done', 'back', false])
  // Nothing else has a link to empty.
  assert.equal(run(start(), landed, { type: 'emptied', how: 'back' }).emptied, undefined)
})

test('no answer is never called failed', () => {
  const a = run(start(), { type: 'taken' }, sent, notYet, notYet)
  assert.equal(a.state, 'waiting')
  assert.equal(look(a, a.since + TIME.slow), 'slow')
  assert.equal(look(a, a.since + 10 * TIME.still), 'still')
})

test('nobody is told to close it while it is only on their device', () => {
  const a = start()
  assert.equal(look(a, a.since), 'handing')
  assert.equal(look(a, a.since, false), 'offline')
  assert.equal(look({ ...a, state: 'waiting' }, a.since + 60_000, false), 'away')
  for (const wait of [TIME.slow, TIME.still, 10 * TIME.still]) assert.equal(look(a, a.since + wait), 'unsent')
  assert.equal(canClose(a), false)
})

test('refused in a block stays open until its approval has ended', () => {
  const a = run(start(), sent, busy, notYet)
  assert.equal(a.state, 'checking')
  assert.equal(look(a, a.since), 'still')
  assert.equal(run(a, never).state, 'failed')
  // Someone resent the same approval and it went through.
  assert.equal(run(a, landed).state, 'done')
})

test('refused before sending ends as soon as Stellar agrees, and a late payment still wins', () => {
  const a = run(start(), early)
  assert.equal(a.state, 'checking')
  const b = run(a, notYet)
  assert.equal(b.state, 'failed')
  assert.equal(b.final, undefined)
  assert.equal(run(b, landed).state, 'done')
  assert.equal(run(b, never).final, true)
  // Once it was sent, our server's "I never sent it" counts for nothing.
  assert.equal(run(start(), sent, early, notYet).state, 'checking')
})

test('"already used" means it paid: it is looked up and never called failed', () => {
  const a = run(start(), { type: 'already' }, notYet, never)
  assert.equal(a.state, 'checking')
  assert.equal(run(a, { type: 'happened', block: 109 }).state, 'done')
})

test('the second source fills in what the first one missed', () => {
  const balances = [{ id: 'native', units: '5' }]
  const a = run(start(), { type: 'happened', block: 110 }, { ...landed, balances }, never, busy)
  assert.deepEqual(a.end, { block: 110, hash: 'h', balances })
  assert.equal(a.state, 'done')
})

test('another try keeps the number and waits for the last approval of all', () => {
  const a = run(start(), sent, busy, never)
  const b = again(a, job(2, 90), 50)
  assert.deepEqual([b.id, b.until, b.at, b.sent, b.no], ['a1', 124, 0, undefined, undefined])
  assert.throws(() => again(a, { ...job(2), id: 'other' }, 50))
  assert.throws(() => again(start(), job(2), 50))
})

/** A clock that jumps, a server and a Stellar that do as they're told. */
function world(p: {
  server?: Partial<Server>
  judge?: Judge
  goOn?: GoOn
  saved?: Action[]
  save?: () => Promise<void>
}) {
  let clock = 0
  const kept = new Map((p.saved ?? []).map((a) => [a.id, a]))
  const silent = async () => {
    throw new Error('no answer')
  }
  const e = engine({
    server: { hand: silent, ask: silent, choose: silent, ...p.server },
    judge: p.judge ?? silent,
    goOn: p.goOn ?? silent,
    store: {
      all: async () => [...kept.values()],
      save: p.save ?? (async (a) => void kept.set(a.id, JSON.parse(JSON.stringify(a)))),
    },
    now: () => clock,
    sleep: async (ms) => {
      clock += ms
      await new Promise((done) => setImmediate(done))
    },
  })
  const until = async (state: Action['state']) => {
    for (let i = 0; i < 500; i++) {
      if (e.list()[0]?.state === state) return e.list()[0] as Action
      await new Promise((done) => setImmediate(done))
    }
    throw new Error(`Never got to ${state}, still ${e.list()[0]?.state}`)
  }
  return { e, kept, until, time: () => clock }
}

test('a payment this device can’t save is never sent, and never listed as if it was', async () => {
  let handed = 0
  const w = world({
    server: { hand: async () => ({ type: 'taken', n: ++handed }) as never },
    save: async () => {
      throw new Error('Full')
    },
  })
  await assert.rejects(w.e.start(start()), NotSaved)
  await new Promise((done) => setImmediate(done))
  assert.deepEqual([handed, w.e.list().length], [0, 0])
})

test('a device that stops saving halfway still follows it to its end', async () => {
  let saves = 0
  const w = world({
    server: { hand: async () => ({ type: 'taken' }) },
    judge: async () => ({ type: 'happened', block: 111 }),
    save: async () => {
      if (++saves > 1) throw new Error('Full')
    },
  })
  await w.e.start(start())
  assert.equal((await w.until('done')).end?.block, 111)
  w.e.stop()
})

test('our server dies right after taking it: Stellar alone settles it', async () => {
  let asked = 0
  const w = world({
    server: { hand: async () => ({ type: 'taken' }) },
    judge: async () => (++asked < 4 ? notYet : { type: 'happened', block: 111 }),
  })
  await w.e.start(start())
  const a = await w.until('done')
  assert.equal(a.end?.block, 111)
  w.e.stop()
})

test('a wallet closed in the middle picks it up from what it saved', async () => {
  const first = world({ server: { hand: async () => ({ type: 'taken' }) } })
  await first.e.start(start())
  await first.until('waiting')
  first.e.stop()
  const saved = [...first.kept.values()]
  assert.equal(canClose(saved[0] as Action), true)

  const second = world({ saved, server: { ask: async () => landed }, judge: async () => landed })
  await second.e.resume()
  assert.equal((await second.until('done')).end?.hash, 'h')
  second.e.stop()
})

test('the server never answers and nothing reached Stellar: failed only once the approval has ended', async () => {
  const w: ReturnType<typeof world> = world({
    judge: async () => ({ type: 'not-seen', over: w.time() > 120_000 }),
  })
  await w.e.start(start())
  assert.equal((await w.until('failed')).final, true)
  assert.ok(w.time() > 120_000)
  w.e.stop()
})

test('a message on the live line is heard while it waits', async () => {
  const w = world({
    server: { hand: async () => sent, ask: async () => undefined },
    judge: async () => (said ? { type: 'happened', block: 110 } : notYet),
  })
  const balances = [{ id: 'native', units: '5' }]
  let said = false
  await w.e.start(start())
  await w.until('waiting')
  said = true
  w.e.heard('a1', { ...landed, balances })
  const { end } = await w.until('done')
  assert.deepEqual([end?.hash, end?.balances], ['h', balances])
  w.e.stop()
})

test('our server says it was paid and Stellar never saw it: it’s never shown as paid', async () => {
  const states = new Set<string>()
  const w: ReturnType<typeof world> = world({
    server: { hand: async () => landed, ask: async () => landed },
    judge: async () => ({ type: 'not-seen', over: w.time() > 120_000 }),
  })
  w.e.watch(() => void states.add(w.e.list()[0]?.state ?? ''))
  await w.e.start(start())
  await w.until('failed')
  assert.equal(states.has('done'), false)
  w.e.stop()
})

test('a retry that hears "already done" reopens the first try and finds it, never "nothing was sent"', async () => {
  let paid = false
  const failed = run(start(), sent, busy, never)
  assert.equal(failed.final, true)
  const w = world({ saved: [failed], judge: async () => (paid ? landed : never) })
  await w.e.resume()
  paid = true
  w.e.heard('a1', { type: 'already' })
  assert.equal((await w.until('done')).end?.block, 110)
})

test('our server says an exchange was paid: this device sees it on Stellar before it says so', async () => {
  const errand = { helper: 'H', coin: 'native', amount: '10', to: 'G', from: 100, papers: {}, word: 'w' }
  const a: Action = { ...start(), job: { ...job(), onward: errand } }
  const says: Event = { type: 'ended', way: 'finish', block: 112, hash: 'made-up' }
  let paid = false
  let looked = 0
  const w = world({
    server: { hand: async () => says, ask: async () => says },
    goOn: async () => (++looked && paid ? { type: 'ended', way: 'finish', hash: 'real' } : undefined),
  })
  await w.e.start(a)
  await w.until('halfway')
  w.e.heard('a1', says)
  while (looked < 30) await new Promise((done) => setImmediate(done))
  assert.equal(w.e.list()[0]?.state, 'halfway')
  paid = true
  assert.equal((await w.until('done')).end?.hash, 'real')
  w.e.stop()
})

test('trying again is only offered when it could work', () => {
  const no = (code: ReasonCode, public_ = true) =>
    run(start(), { type: 'refused', public: public_, reason: { code } }, never)
  assert.equal(wayOn(no('busy'), TIME.retry - 1), 'retry')
  assert.equal(wayOn(no('busy'), TIME.retry), 'again')
  assert.equal(wayOn(run(start(), never), 1), 'retry')
  const day = run(
    start(),
    { type: 'refused', public: false, reason: { code: 'limit', detail: TODAY } },
    never,
  )
  assert.deepEqual(
    [wayOn(day, 1), wayOn(day, TIME.retry), wayOn(day, 86_400_000)],
    [undefined, undefined, 'again'],
  )
  assert.equal(wayOn(no('not-accepted'), 1), 'change')
  // Only our server says it never went out. The first can still land, so a second number has to wait.
  const early = run(start(), { type: 'refused', public: false, reason: { code: 'not-accepted' } }, notYet)
  assert.deepEqual([early.state, wayOn(early, 1), changesSoon(early)], ['failed', undefined, true])
  const over = run(early, never)
  assert.deepEqual([wayOn(over, 1), changesSoon(over)], ['change', false])
  assert.equal(wayOn(no('key-removed'), 1), undefined)
  assert.equal(wayOn(start(), 1), undefined)
  // A swap has a new price each time, and keeps its number, so nobody has to wait for the first approval to end.
  const swap = (code: ReasonCode) => ({ ...no(code), what: { ...what, kind: 'swap' } }) as unknown as Action
  assert.deepEqual([wayOn(swap('price-moved'), 1), wayOn(swap('busy'), TIME.retry)], ['price', 'price'])
  assert.equal(wayOn(swap('key-removed'), 1), undefined)
})

const swapped = (a: Action) => ({ ...a, what: { ...what, kind: 'swap' } }) as unknown as Action

test('the next swap takes the number of one that stopped, for as long as that could still happen', () => {
  const stopped = run(swapped(start()), early, notYet)
  assert.equal(openLike([start(), stopped], 'swap'), stopped)
  assert.equal(openLike([run(stopped, never)], 'swap'), undefined)
  assert.equal(openLike([swapped(start())], 'swap'), undefined)
  // The first approval may still be the one that's used, and then it's not this price that counted.
  assert.equal(again(stopped, job(2, 200), 50).tried, true)
  assert.equal(again(run(start(), early, notYet), job(2, 200), 50).tried, undefined)
})

test('what a swap brought is Stellar’s word, never our server’s', async () => {
  const lie = { ...landed, got: '50000000000' } as Event
  for (const got of ['408000000', undefined]) {
    const w = world({
      server: { hand: async () => lie },
      judge: async (_, __, ___, how) => ({ type: 'happened', block: 111, ...(how === 'brings' && { got }) }),
    })
    await w.e.start(swapped(start()))
    assert.equal((await w.until('done')).end?.got, got)
    w.e.heard('a1', lie)
    await new Promise((done) => setImmediate(done))
    assert.equal(w.e.list()[0]?.end?.got, got)
    w.e.stop()
  }
})

test('a later try from another window is taken in, and an older copy never comes back', async () => {
  const stopped = { ...run(swapped(start()), early, never), until: 124 }
  const w = world({ saved: [stopped] })
  await w.e.resume()
  const landedThere = run({ ...swapped(start()), until: 200 }, landed)
  w.kept.set('a1', landedThere)
  await w.e.resume()
  assert.deepEqual([w.e.list().length, w.e.list()[0]?.state], [1, 'done'])
  w.kept.set('a1', stopped)
  await w.e.resume()
  assert.equal(w.e.list()[0]?.state, 'done')
  w.e.stop()
})

test('that an earlier try is over says nothing about the one started since', async () => {
  const first = run(swapped(start()), early, notYet)
  const second = again(first, job(2, 200), 60)
  let asked = 0
  const w = world({
    saved: [first],
    server: { hand: async () => ({ type: 'taken' }), ask: async () => ({ type: 'taken' }) },
    judge: async (_, __, until) => {
      // They press again while Stellar is still being asked about the first.
      if (!asked++) await w.e.start(second)
      return { type: 'not-seen', over: until === 124 }
    },
  })
  await w.e.resume()
  for (let i = 0; i < 50; i++) await new Promise((done) => setImmediate(done))
  const [a] = w.e.list()
  assert.deepEqual([a?.until, a?.final, a?.state === 'failed'], [200, undefined, false])
  w.e.stop()
})

test('one nobody can tell about anymore is over after a week, and lets the next one go', async () => {
  const w = world({ saved: [run(swapped(start()), early, notYet)] })
  await w.e.resume()
  // Stellar never answers. The clock runs half a minute further with each look.
  for (let i = 0; i < 30_000 && !w.e.list()[0]?.final; i++) await new Promise((done) => setImmediate(done))
  assert.equal(w.e.list()[0]?.final, true)
  assert.equal(openLike(w.e.list(), 'swap'), undefined)
  w.e.stop()
})

test('with two that stopped, the next one takes the number of the one they’re trying again', () => {
  const x = run(swapped(start()), early, notYet)
  const y = { ...x, id: 'a2' }
  assert.equal(openLike([y, x], 'swap', 'a1'), x)
  assert.equal(openLike([y, x], 'swap'), y)
  assert.equal(openLike([y, x], 'earn', 'a1'), undefined)
})

const dollars = {
  kind: 'out',
  coin: { id: 'USDC:C', code: 'USDC' },
  amount: '100',
  fee: '10',
  there: 'base',
  to: '0x1',
}
const leaving = (a: Action) => ({ ...a, what: dollars }) as unknown as Action

test('leaving Stellar isn’t arriving: dollars are on their way until they’re there', () => {
  const a = run(leaving(start()), { type: 'taken' }, sent, landed)
  assert.deepEqual([a.state, a.mid?.hash], ['halfway', 'h'])
  assert.equal(look(a, a.since + TIME.slow), 'passing')
  // Nothing anyone says about its first half can end it, or call it failed.
  for (const e of [busy, early, never, { type: 'already' }, sent] as Event[]) assert.equal(after(a, e, 9), a)
  const b = run(a, { type: 'ended', way: 'finish', there: '0xthere' })
  // Its place on Stellar stays the one it left at: that's the line their history has.
  assert.deepEqual([b.state, b.end], ['done', { block: 110, hash: 'h', there: '0xthere' }])
})

test('dollars that never left can be tried again, with the number they had', () => {
  const a = run(leaving(start()), early, notYet)
  assert.equal(a.state, 'failed')
  assert.equal(openLike([a], 'out'), a)
  assert.equal(again(a, job(2, 200), 50).tried, true)
  const no = run(leaving(start()), { type: 'refused', public: true, reason: { code: 'way-closed' } }, never)
  assert.equal(wayOn(no, TIME.retry), 'price')
})

test('when the first of two tries is the one that left, that’s the one that’s shown', () => {
  const was = { kind: 'out', coin: dollars.coin, amount: '700', fee: '10', there: 'arc', to: '0x2' } as const
  const a = run(leaving(start()), { type: 'taken' }, landed, {
    type: 'ended',
    way: 'finish',
    there: '0xthere',
    was,
  })
  assert.deepEqual([a.state, a.what], ['done', was])
})

test('only the other network’s own record says that dollars arrived', async () => {
  let there = false
  const asked = new Set<string | undefined>()
  const w = world({
    server: { hand: async () => ({ ...landed, hash: 'made-up' }) as Event, ask: async () => landed },
    judge: async (_, __, ___, how) => ({ type: 'happened', block: 111, ...(!how && { hash: 'real' }) }),
    goOn: async (a) => {
      asked.add(a.mid?.hash)
      return there ? { type: 'ended', way: 'finish', there: '0xthere' } : undefined
    },
  })
  await w.e.start(leaving(start()))
  await w.until('halfway')
  w.e.heard('a1', { type: 'ended', way: 'finish', hash: 'made-up' })
  w.e.heard('a1', { type: 'stuck', reason: { code: 'other' } })
  while (!asked.has('real')) await new Promise((done) => setImmediate(done))
  assert.deepEqual([w.e.list()[0]?.state, w.e.list()[0]?.stuck], ['halfway', undefined])
  there = true
  const { end } = await w.until('done')
  assert.deepEqual([end?.hash, end?.there], ['real', '0xthere'])
  w.e.stop()
})

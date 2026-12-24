import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TIME } from '../config/index.ts'
import {
  type Action,
  after,
  again,
  begin,
  canClose,
  type Event,
  type Job,
  look,
  type ReasonCode,
  wayOn,
} from './action.ts'
import { engine, type Judge, type Server } from './engine.ts'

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
function world(p: { server?: Partial<Server>; judge?: Judge; saved?: Action[] }) {
  let clock = 0
  const kept = new Map((p.saved ?? []).map((a) => [a.id, a]))
  const silent = async () => {
    throw new Error('no answer')
  }
  const e = engine({
    server: { hand: silent, ask: silent, ...p.server },
    judge: p.judge ?? silent,
    store: {
      all: async () => [...kept.values()],
      save: async (a) => void kept.set(a.id, JSON.parse(JSON.stringify(a))),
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

  const second = world({ saved, server: { ask: async () => landed } })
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
    judge: async () => notYet,
  })
  await w.e.start(start())
  await w.until('waiting')
  w.e.heard('a1', landed)
  await w.until('done')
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

test('trying again is only offered when it could work', () => {
  const no = (code: ReasonCode, public_ = true) =>
    run(start(), { type: 'refused', public: public_, reason: { code } }, never)
  assert.equal(wayOn(no('busy'), TIME.retry - 1), 'retry')
  assert.equal(wayOn(no('busy'), TIME.retry), 'again')
  assert.equal(wayOn(run(start(), never), 1), 'retry')
  assert.equal(wayOn(no('not-accepted'), 1), 'change')
  assert.equal(wayOn(no('key-removed'), 1), undefined)
  assert.equal(wayOn(start(), 1), undefined)
})

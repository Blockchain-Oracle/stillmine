import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import type { Settings } from '../settings.ts'

process.env.DATA = ':memory:'
const { spent, wallets } = await import('../store.ts')
const { offering, Ours } = await import('./ours.ts')

const XLM = 10_000_000n
const pays = { all: 100n * XLM, each: 3n * XLM, late: XLM / 2n, last: XLM / 10n, strangers: 30n * XLM }
const settings = {
  ...{
    network: 'mainnet',
    pays,
    safety: pays,
    starts: { ...pays, each: XLM / 4n, late: XLM / 4n },
    gift: 0n,
  },
  opens: { each: 1, all: 1 },
} as Settings
const ours = new Ours(undefined as never, undefined as never, undefined as never, settings)
const make = (guard: string) => {
  wallets.protects('mainnet', guard, `G${guard}`)
  wallets.made('mainnet', guard)
  wallets.locked('mainnet', `G${guard}`, guard)
  return guard
}

test('A crowd can’t use up the money of someone who has hardly paid', () => {
  const [busy, calm] = [make('CBUSY'), make('CCALM')]
  spent.add('mainnet', 'pay', XLM, busy)
  assert.equal(ours.may('pay', busy), true)
  // Half of the day is gone, then most of it.
  spent.add('mainnet', 'pay', 50n * XLM, 'CROWD')
  assert.deepEqual([ours.may('pay', busy), ours.may('pay', calm)], [false, true])
  spent.add('mainnet', 'pay', XLM / 5n, calm)
  assert.equal(ours.may('pay', calm), true)
  spent.add('mainnet', 'pay', 35n * XLM, 'CROWD')
  assert.equal(ours.may('pay', calm), false)
  assert.equal(ours.may('pay', make('CFRESH')), true)
  // What keeps a wallet safe has money of its own.
  assert.equal(ours.may('safety', busy), true)
})

test('Dear ones at once are held at what they really cost, and only the first few go out', () => {
  const thief = make('CTHIEF')
  let out = 0
  for (let i = 0; i < 6; i++) ours.hold(`d${i}`, 'safety', thief)
  for (let i = 0; i < 6; i++) {
    ours.hold(`d${i}`, 'safety', thief, 2n * XLM)
    if (ours.may('safety', thief, { id: `d${i}`, units: 2n * XLM })) out++
    else ours.free(`d${i}`)
  }
  assert.equal(out, 1)
  for (let i = 0; i < 6; i++) ours.free(`d${i}`)
})

test('Someone who brings many coins may cost a little more, and only while they start', () => {
  const [few, many] = ['CFEW', 'CMANY']
  for (const g of [few, many]) wallets.made('mainnet', g)
  assert.equal(ours.may('setup', few, { units: XLM }), false)
  assert.equal(ours.may('setup', many, { units: XLM, gives: 40 }), true)
  assert.equal(ours.may('safety', make('CLOCKED'), { units: 4n * XLM, gives: 40 }), false)
})

test('Someone who brought many coins may do it again, but not once half of the day is gone', () => {
  const again = 'CAGAIN'
  wallets.made('mainnet', again)
  wallets.brings('mainnet', again, 7)
  wallets.brings('mainnet', again, 0)
  spent.add('mainnet', 'setup', (3n * XLM) / 10n, again)
  // One more step of its own brings nothing, and still costs.
  assert.equal(ours.may('setup', again, { units: XLM / 10n }), true)
  const now = spent.today('mainnet', 'setup')
  spent.add('mainnet', 'setup', 50n * XLM - now, 'CFLOOD')
  assert.equal(ours.may('setup', again, { units: XLM / 10n }), false)
  wallets.made('mainnet', 'CPLAIN')
  assert.equal(ours.may('setup', 'CPLAIN', { units: XLM / 10n }), true)
  spent.add('mainnet', 'setup', now - 50n * XLM, 'CFLOOD')
})

test('One that was never finished counts among the strangers after a few days', () => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() })
  try {
    wallets.made('mainnet', 'COLD')
    mock.timers.tick(4 * 86_400_000)
    assert.equal(ours.kindOf(false, 'COLD'), 'pay')
    const before = spent.byStrangers('mainnet', 'pay')
    spent.add('mainnet', 'pay', 30n * XLM - before, 'COLD')
    // Their share is gone, so another one like it gets nothing, and a finished one still does.
    wallets.protects('mainnet', 'COLD2', 'GCOLD2')
    assert.equal(ours.may('pay', 'COLD2'), false)
    assert.equal(ours.may('pay', make('CDONE')), true)
  } finally {
    mock.timers.reset()
  }
})

test('What’s under way counts, so many at once don’t all see an empty day', () => {
  const quick = make('CQUICK')
  for (let i = 0; i < 20; i++) ours.hold(`a${i}`, 'safety', quick)
  assert.equal(ours.may('safety', quick), true)
  for (let i = 20; i < 60; i++) ours.hold(`a${i}`, 'safety', quick)
  assert.equal(ours.may('safety', quick), false)
  for (let i = 0; i < 60; i++) ours.free(`a${i}`)
  assert.equal(ours.may('safety', quick), true)
})

test('Until its address is locked, a wallet lives on what we set aside for making it', () => {
  wallets.made('mainnet', 'CNEW')
  assert.equal(ours.kindOf(true, 'CNEW'), 'setup')
  assert.equal(ours.may('setup', 'CNEW'), true)
  spent.add('mainnet', 'setup', XLM / 4n, 'CNEW')
  assert.equal(ours.may('setup', 'CNEW'), false)
  assert.deepEqual([ours.kindOf(true, 'COTHER'), ours.kindOf(false, 'COTHER')], ['safety', 'pay'])
})

test('One that Stellar said yes to and forgot is offered again until it lands, and not after', async (c) => {
  c.mock.timers.enable({ apis: ['setInterval'] })
  let offered = 0
  let land: (how: string) => void = () => undefined
  const decision = new Promise<string>((done) => {
    land = done
  })
  const over = offering(decision, () => {
    // It took the second one.
    if (++offered === 2) land('landed')
  })
  c.mock.timers.tick(10_000)
  assert.equal(offered, 1)
  c.mock.timers.tick(10_000)
  assert.equal(await over, 'landed')
  c.mock.timers.tick(60_000)
  assert.equal(offered, 2)
})

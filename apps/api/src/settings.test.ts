import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Settings } from './settings.ts'

process.env.DATA = ':memory:'
process.env.WALLETCONNECT_PROJECT_ID = 'x'
const { limits, phonesOn } = await import('./settings.ts')
const { changes, spent, wallets } = await import('./store.ts')
const { Ours } = await import('./carry/ours.ts')

/**
 * What each asks for on the real network, in XLM: measured on the contracts with its own settings on 2026-12-27
 * (`contracts/tests/src/cost.rs`), with the 15% that Stellar's servers add. Most of it is paid in advance, for 120 days.
 */
const COSTS = {
  guard: 0.07,
  protect: 0.75,
  pay: 0.05,
  words: 0.77,
  change: 0.58,
  asleep: 1.21,
  shutOut: 0.98,
}
/** What we offer for a place in a block, on top. */
const PLACE = 400_000n
const units = (xlm: number) => BigInt(Math.round(xlm * 1e7))
const settings = { network: 'mainnet', secret: '', ...limits.mainnet } as Settings
const ours = new Ours(undefined as never, undefined as never, undefined as never, settings)
/** Asks like the server does, and pays if it may. */
function does(what: 'setup' | 'pay' | 'safety', guard: string, xlm: number, gives = 0) {
  const may = ours.may(what, guard, { units: units(xlm), gives })
  if (may) spent.add('mainnet', what, units(xlm), guard)
  return may
}
const begin = (guard: string) => wallets.made('mainnet', guard)
function finish(guard: string) {
  wallets.protects('mainnet', guard, `G${guard}`)
  wallets.locked('mainnet', `G${guard}`, guard)
}

test('a wallet on a phone can’t be connected for real money while our server writes what it’s asked', () =>
  assert.deepEqual([phonesOn('testnet'), phonesOn('mainnet')], [true, false]))

test('nothing a wallet needs is dearer than we pay for on the real network', () => {
  for (const [what, xlm] of Object.entries(COSTS))
    assert.ok(units(xlm) + PLACE <= limits.mainnet.most, `${what} costs ${xlm} XLM`)
})

test('a new wallet can be made, given backup words and lose a device in one day', () => {
  begin('CNEW')
  assert.equal(does('setup', 'CNEW', COSTS.guard), true)
  assert.equal(does('setup', 'CNEW', COSTS.protect, 2), true)
  finish('CNEW')
  assert.equal(does('pay', 'CNEW', COSTS.pay), true)
  assert.equal(does('safety', 'CNEW', COSTS.words), true)
  assert.equal(does('safety', 'CNEW', COSTS.shutOut), true)
})

test('on a day that’s nearly used up, someone who has asked for nothing still gets what they need', () => {
  const { starts, safety } = limits.mainnet
  spent.add('mainnet', 'setup', (starts.all * 17n) / 20n, 'CROWD')
  begin('CLATE')
  assert.equal(does('setup', 'CLATE', COSTS.guard), true)
  assert.equal(does('setup', 'CLATE', COSTS.protect, 2), true)
  spent.add('mainnet', 'safety', (safety.all * 17n) / 20n, 'CROWD')
  finish('CLATE')
  assert.equal(does('safety', 'CLATE', COSTS.asleep), true)
  // It can't be asked for again and again.
  assert.equal(does('safety', 'CLATE', COSTS.asleep), false)
})

test('a day of making wallets, and of keeping them safe, is worth more than a handful', () => {
  const { starts, safety, opens } = limits.mainnet
  assert.ok(starts.all >= units(COSTS.guard + COSTS.protect) * BigInt(opens.all))
  assert.ok(safety.all >= units(COSTS.words) * 100n)
  assert.ok(limits.mainnet.changes.strangers < limits.mainnet.changes.all / 2)
  assert.equal(changes.since('mainnet', 'CNEW', 0).strangers, 0)
})

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { around, priceOf, tickOf, toReach } from './narrow.ts'

test('the pool’s own numbers read as its price', () => {
  // Read from the exchange's Lumens pool on Testnet, 2026-12-30: 14.55 Lumens for a dollar.
  const price = priceOf(302214826205542522784929025240n)
  assert.ok(Math.abs(price - 14.55) < 0.01)
  assert.equal(Math.floor(tickOf(price)), 26777)
})

test('money stands around the price, on the places the pool has', () => {
  const { from, to } = around(14.55, 0.15, 20)
  assert.ok(from % 20 === 0 && to % 20 === 0)
  assert.ok(1.0001 ** from <= 14.55 / 1.15 && 1.0001 ** to >= 14.55 * 1.15)
})

test('one trade reaches the price, and both ways cost the same side', () => {
  const liquidity = 1_000_000_000_000n
  const up = toReach({ price: 9, wants: 9.09, liquidity, fee: 0 })
  assert.equal(up.first, false)
  // √9.09 − √9 of the second coin for each unit that stands there.
  assert.equal(up.units, BigInt(Math.floor(1e12 * (Math.sqrt(9.09) - 3))))
  const down = toReach({ price: 9.09, wants: 9, liquidity, fee: 0 })
  assert.equal(down.first, true)
  // What the first trade took out, at about nine for one.
  assert.ok(Math.abs(Number(up.units) / Number(down.units) - 9.045) < 0.01)
  assert.equal(toReach({ price: 9, wants: 9, liquidity, fee: 0.001 }).units, 0n)
  assert.ok(toReach({ price: 9, wants: 9.09, liquidity, fee: 0.001 }).units > up.units)
})

/** "Why can't I?" always has an answer on a screen. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NOTS } from './index.ts'

const states = readFileSync(new URL('../../../ui/src/wallet/states.tsx', import.meta.url), 'utf8')

for (const [id, not] of Object.entries(NOTS))
  test(`${id} has words, a way on and a screen`, () => {
    assert.ok(not.says.trim() && not.fix.trim())
    if (not.later) return assert.match(not.later, /^S(0[5-9]|1[0-2])$/)
    assert.ok(not.on?.length)
    for (const s of not.on ?? []) assert.ok(states.includes(`'${s}':`), `No state called ${s}`)
  })

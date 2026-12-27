/** "Why can't I?" always has an answer on a screen. */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { NOTS } from './index.ts'

/** Every screen by its name, on a computer that has the list. */
const list = new URL('../../../ui/src/wallet/states.tsx', import.meta.url)
const screens = existsSync(list) ? readFileSync(list, 'utf8') : undefined

for (const [id, not] of Object.entries(NOTS))
  test(`${id} has words, a way on and a screen`, () => {
    assert.ok(not.says.trim() && not.fix.trim())
    if (not.later) return assert.match(not.later, /^S(0[5-9]|1[0-2])$/)
    assert.ok(not.on?.length)
    if (screens) for (const s of not.on ?? []) assert.ok(screens.includes(`'${s}':`), `No screen called ${s}`)
  })

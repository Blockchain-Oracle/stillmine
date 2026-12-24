import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makesRightKeys } from './known.ts'

test('the key recipe still gives the answer every wallet depends on', () => assert.ok(makesRightKeys()))

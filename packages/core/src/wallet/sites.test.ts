import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SiteAsk, SiteWho } from '../server/index.ts'
import { before, type SiteNow } from './sites.ts'

const lab: SiteWho = { name: 'Stellar Lab', says: 'lab.stellar.org', real: 'lab.stellar.org' }
const ask: SiteAsk = { id: 1, envelope: '', sends: false, until: 0 }
const asks = (who: SiteWho): SiteNow => ({ id: 'new', at: 'asks', who })
const here = (id: string, who: SiteWho, wants: SiteAsk[] = []): SiteNow => ({
  ...{ id, who, at: 'here', owner: 'G', asks: wants },
})

test('a site that connects again ends its own connection from before', () => {
  assert.deepEqual(before('new', [here('old', lab), here('older', lab), asks(lab)]), ['old', 'older'])
})

test('what a connection from before still asks for is never thrown away', () => {
  assert.deepEqual(before('new', [here('old', lab, [ask]), asks(lab)]), [])
})

test('a site that only calls itself the same never ends the real one', () => {
  const fake = { name: lab.name, says: lab.says }
  assert.deepEqual(before('new', [here('old', lab), asks(fake)]), [])
  assert.deepEqual(before('new', [here('old', lab), asks({ ...lab, real: 'lab-stellar.example' })]), [])
})

test('sites that don’t say where they are aren’t the same site', () => {
  const nobody = { name: '', says: '' }
  assert.deepEqual(before('new', [here('old', nobody), asks(nobody)]), [])
})

test('a site that isn’t asking anymore ends nothing', () => {
  assert.deepEqual(before('new', [here('old', lab), { id: 'new', at: 'gone' }]), [])
  assert.deepEqual(before('new', [here('old', lab)]), [])
})

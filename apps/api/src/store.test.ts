/** What must never be forgotten: a renewal somebody's wallet will need, and what we've promised to pay for. */
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { minuteOf } from '@stillmine/core/config'

process.env.DATA = ':memory:'
const { changes, close, jobs, links, papers, permissions, perVisitor, spent, tidy, wallets } = await import(
  './store.ts'
)
const { placesOf } = await import('./limits.ts')
after(close)

const paper = (hash: string, number: number, owner = 'G1') => ({
  network: 'testnet' as const,
  owner,
  hash,
  number: String(number),
  kind: 'renewal' as const,
  starts: number,
  until: number,
  envelope: hash,
})
const held = (owner = 'G1') => papers.waiting('testnet', owner).map((p) => p.hash)

test('new renewals live through a look at the account in the middle of a change', () => {
  papers.offer([paper('old', 11)])
  papers.settle('testnet', 'G1', { agreed: ['old'], at: 10n })
  papers.offer([paper('new', 21)])
  // Before the change, and then with the account open: it hasn't agreed to the new one yet.
  papers.settle('testnet', 'G1', { agreed: ['old'], at: 10n })
  assert.deepEqual(held(), ['old'])
  papers.settle('testnet', 'G1', { agreed: [], at: 15n })
  assert.deepEqual(held(), [])
  papers.settle('testnet', 'G1', { agreed: ['new'], at: 20n })
  assert.deepEqual(held(), ['new'])
})
test('one whose number has passed is over, even if the account still names it', () => {
  papers.settle('testnet', 'G1', { agreed: ['new'], at: 21n })
  assert.deepEqual(held(), [])
})
test('one the account hasn’t answered for is asked about again, and one it has isn’t', () => {
  papers.offer([paper('late', 31, 'G2')])
  assert.deepEqual(papers.undecided('testnet', 0), ['G2'])
  papers.settle('testnet', 'G2', { agreed: ['late'], at: 30n })
  assert.deepEqual(papers.undecided('testnet', 0), [])
})
test('changes are counted in money, for one wallet and for all of them', () => {
  const row = { network: 'testnet' as const, owner: 'G1', state: 'running' as const, made: Date.now() }
  changes.save({ ...row, id: 'a', guard: 'C1', most: 30 })
  changes.save({ ...row, id: 'b', guard: 'C1', most: 12 })
  changes.save({ ...row, id: 'c', guard: 'C2', most: 5 })
  changes.save({ ...row, id: 'd', guard: 'C1', most: 99, made: 1 })
  assert.deepEqual(changes.since('testnet', 'C1', 1_000), { each: 42, all: 47, strangers: 47 })
  assert.deepEqual(changes.since('testnet', 'C3', 1_000), { each: 0, all: 47, strangers: 47 })
  // One made through us is nobody's stranger.
  wallets.made('testnet', 'C1')
  wallets.locked('testnet', 'G1', 'C1')
  assert.equal(changes.since('testnet', 'C2', 1_000).strangers, 5)
})
test('each kind of thing we pay for is counted by itself', () => {
  for (const who of ['1.2.3.4', '1.2.3.5', 'coin 1.2.3.4', 'lock C1', 'renew G1', 'renew G1'])
    wallets.opened('testnet', who)
  assert.deepEqual(wallets.openedSince('testnet', '1.2.3.4', 0), { each: 1, all: 2 })
  assert.deepEqual(wallets.openedSince('testnet', 'coin 1.2.3.9', 0), { each: 0, all: 1 })
  assert.deepEqual(wallets.openedSince('testnet', 'renew G1', 0), { each: 2, all: 2 })
})
test('a home with many addresses is still one home', () => {
  const [home = '', near = '', wide = ''] = placesOf('2001:db8:1:2::1')
  assert.deepEqual(placesOf('2001:0DB8:1:2:ffff::9'), [home, near, wide])
  assert.deepEqual(placesOf('2001:db8:1:ff::1'), ['2001:0db8:0001:00ff', near, wide])
  assert.deepEqual(placesOf('::ffff:1.2.3.4'), ['1.2.3.4'])
  const most = { each: 2, all: 100 }
  let made = 0
  for (let i = 0; i < 256; i++) {
    const from = placesOf(`2001:db8:1:${i.toString(16)}::1`)
    if (!perVisitor.may('testnet', 'wallet', from, most)) continue
    perVisitor.add('testnet', 'wallet', from)
    made++
  }
  assert.equal(made, 4)
})
test('what we paid is counted for each wallet, and for all that weren’t made through us', () => {
  wallets.made('mainnet', 'C1')
  wallets.locked('mainnet', 'G9', 'C1')
  spent.add('mainnet', 'pay', 30n, 'C1')
  spent.add('mainnet', 'pay', 12n, 'C2')
  spent.add('mainnet', 'pay', 5n)
  // What else we spend is counted apart, and never against payments.
  spent.add('mainnet', 'safety', 900n, 'C2')
  spent.add('mainnet', 'gift', 7_000n)
  assert.deepEqual(
    [spent.by('mainnet', 'pay', 'C1'), spent.byStrangers('mainnet', 'pay'), spent.today('mainnet', 'pay')],
    [30n, 12n, 47n],
  )
  assert.deepEqual([spent.byStrangers('mainnet', 'safety'), spent.today('mainnet', 'gift')], [900n, 7_000n])
  assert.equal(spent.today('testnet', 'pay'), 0n)
  assert.equal(spent.ever('mainnet', 'gift'), 7_000n)
})
test('a stranger’s contract can’t fill what we write down, and never hides a real coin', () => {
  const lie = (n: number) => ({
    from: 'G9',
    contract: 'CLIAR',
    to: `C${n}`,
    of: 'coin' as const,
    block: n,
    sure: false,
  })
  permissions.save(
    'testnet',
    Array.from({ length: 500 }, (_, n) => lie(n)),
    { first: 1, last: 2 },
  )
  permissions.save('testnet', [{ ...lie(1), contract: 'CREAL', to: 'CTHIEF', sure: true }], {
    first: 1,
    last: 3,
  })
  const all = permissions.of('testnet', 'G9')
  assert.equal(all.length, 51)
  assert.ok(all.some((p) => p.contract === 'CREAL'))
})
test('what’s over keeps its answer and loses what it carried', () => {
  const row = {
    network: 'testnet' as const,
    owner: 'G1',
    guard: 'C1',
    kind: 'send',
    call: 'long',
    approvals: ['longer'],
  }
  jobs.save({ ...row, id: 'x', until: 1, state: 'refused', reason: { code: 'busy' }, public: false, made: 1 })
  jobs.save({ ...row, id: 'y', until: 1, state: 'happened', block: 5, public: false, made: 1 })
  const real = Date.now
  Date.now = () => real() + 2 * 86_400_000
  tidy('testnet')
  Date.now = real
  const [x, y] = [jobs.get('testnet', 'x'), jobs.get('testnet', 'y')]
  assert.deepEqual([x?.call, x?.approvals, x?.reason?.code], ['', [], 'busy'])
  assert.deepEqual([y?.call, y?.approvals, y?.block], ['long', [], 5])
})

test('money behind a link is remembered until its date, and its address after that', () => {
  const minute = minuteOf(Date.now())
  const link = (until: number) => ({
    ...{ helper: `L${until}`, coin: 'native', amount: '5', until, from: 1, papers: { back: ['p'] } },
  })
  const row = { network: 'testnet' as const, guard: 'C1', owner: 'GLINK' }
  // A paper counts from ten seconds after its minute, so the one that just began could still be too early.
  links.save({ ...row, id: 'now', link: link(minute - 2) })
  links.save({ ...row, id: 'later', link: link(minute + 5) })
  const [due, ...more] = links.due('testnet')
  assert.deepEqual([due?.id, due?.link.papers.back, more.length], ['now', ['p'], 0])
  if (!due) return
  links.later(due, 60_000)
  assert.equal(links.due('testnet').length, 0)
  links.later(due, -1)
  assert.equal(links.due('testnet').length, 1)
  links.over(due)
  assert.equal(links.due('testnet').length, 0)
  const at = { id: 'now', helper: `L${minute - 2}`, coin: 'native' }
  assert.deepEqual(links.helped('testnet', 'GLINK'), [at])
})

test('A wallet is ours once its address is locked, and an address has one', () => {
  for (const guard of ['CA', 'CB']) {
    wallets.protects('mainnet', guard, 'GOWNER')
    wallets.made('mainnet', guard)
  }
  assert.deepEqual([wallets.isOurs('mainnet', 'CA'), wallets.isNew('mainnet', 'CA')], [false, true])
  wallets.locked('mainnet', 'GOWNER', 'CA')
  assert.equal(wallets.isOurs('mainnet', 'CA'), true)
  wallets.locked('mainnet', 'GOWNER', 'CB')
  assert.deepEqual([wallets.isOurs('mainnet', 'CA'), wallets.isOurs('mainnet', 'CB')], [false, true])
  // One we never made stays a stranger's.
  wallets.locked('mainnet', 'GOWNER', 'CC')
  assert.equal(wallets.isOurs('mainnet', 'CC'), false)
})

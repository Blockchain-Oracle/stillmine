/** What happens next to a wallet that's being changed, for every way it can stand. A wrong answer here loses a wallet. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Keypair } from '@stellar/stellar-sdk'
import {
  type AccountState,
  accepts,
  appKey,
  asset,
  closing,
  coinContract,
  letsIn,
  openings,
  strongKeys,
} from '../chain/index.ts'
import { hex } from '../chain/value.ts'
import { NETWORKS, USDC } from '../config/index.ts'
import { sealingKey, signingKey } from '../keys/derive.ts'
import type { OurServer } from '../server/index.ts'
import { addKey, decided, deviceCode, letters } from './index.ts'
import { lacks, next, type Parts } from './steps.ts'

type Signer = AccountState['signers'][number]

const { passphrase, factory } = NETWORKS.testnet
const owner = Keypair.random().publicKey()
const [secret, fresh] = [new Uint8Array(32).fill(1), new Uint8Array(32).fill(2)]
const ways = openings(owner, 10n, secret, passphrase)
const later = openings(owner, 1_110n, fresh, passphrase)
const four = [1, 2, 3, 4].map((n) => openings(owner, 1_110n + BigInt(n), fresh, passphrase).first)
const id = (t: { hash(): Uint8Array }) => hex(t.hash())
const paper = (id: string, weight = 2) => ({ kind: 'approved' as const, id, weight })
const [strong, other] = strongKeys(secret).map((k) => ({
  kind: 'key' as const,
  id: hex(k.rawPublicKey()),
  weight: 2,
})) as [Signer, Signer]

const locked: AccountState = {
  sequence: 10n,
  oldKey: 0,
  thresholds: [1, 1, 2],
  signers: [
    ...[1, 2, 3, 4].map((n) => paper(`0${n}`.repeat(32), 1)),
    paper(id(ways.first)),
    paper(id(ways.spare)),
  ],
  // Exactly what Stellar holds for six papers: nothing to spare.
  xlm: 40_000_000n,
  offered: 0n,
  things: 6,
}
const during = { owner, ways, secret, account: locked, passphrase }
const [step, end] = [
  accepts({ ...during, at: 0, coin: asset(USDC.testnet) }),
  closing({ ...during, renewals: four, next: later }),
]
const wrap = (transaction: typeof step) => ({ transaction, hash: id(transaction) })
const after = [...four, later.first, later.spare].map(id)
const parts: Parts = {
  id: id(end),
  opening: wrap(ways.first),
  spare: wrap(ways.spare),
  middle: [wrap(step)],
  closing: wrap(end),
  renewals: four.map(wrap),
  strong: [strong.id, other.id],
  after,
  leaves: false,
  releases: [],
}
const removal = { ...parts, middle: [] }
const open: AccountState = { ...locked, sequence: 110n, signers: [paper(id(ways.spare)), strong] }
/** The first way in failed: its paper is gone, the renewals are dead but still there. */
const half: AccountState = {
  ...locked,
  signers: locked.signers.filter((s) => s.id !== id(ways.first)),
  things: 5,
}
const closed: AccountState = { ...locked, sequence: 1_110n, signers: after.map((x) => paper(x)) }
const none = new Set<string>()
const kept = { stored: true, released: true, sent: none }
const bare = { ...kept, stored: false }
/** Leaving: two tries at taking back what our guard may move, then the hand-over. */
const back = [0, 1].map((at) => ({
  ...wrap(accepts({ ...during, at, coin: asset(USDC.testnet) })),
  releases: true,
}))
const leaving: Parts = { ...parts, middle: back, renewals: [], leaves: true, releases: ['C'] }
const holds = { ...kept, released: false }
const say = (n: ReturnType<typeof next>) => (n.do === 'send' ? n.as : n.do === 'stop' ? n.why : n.do)

/** Open for another site: one key too weak to change anything comes in, and it waits until its time is over. */
const app = { kind: 'key' as const, id: hex(appKey(secret).rawPublicKey()), weight: 1 }
const lets = wrap(letsIn({ ...during, at: 0 }))
const visit: Parts = { ...parts, middle: [lets], visit: app.id }
const visiting: AccountState = { ...open, sequence: 211n, signers: [...open.signers, app] }
const stays = { ...kept, stays: true }
test('an address opened for a site stays open until its time is over', () => {
  const at = { ...open, xlm: 45_000_000n }
  assert.equal(say(next(visit, at, stays)), 'middle')
  assert.deepEqual(next(visit, visiting, { ...stays, sent: new Set([lets.hash]) }), { do: 'wait' })
  assert.equal(say(next(visit, visiting, kept)), 'closing')
  assert.equal(say(next(visit, { ...closed }, kept)), 'over')
})
test('one that let nobody in closes at once, and doesn’t wait for nothing', () =>
  assert.equal(
    say(next(visit, { ...open, sequence: 111n }, { ...stays, sent: new Set([lets.hash]) })),
    'closing',
  ))
test('an open address that lost its next way in is never left waiting', () =>
  assert.equal(say(next(visit, visiting, { ...stays, stored: false })), 'store'))
test('the weak key needs room for itself before anything opens', () => {
  assert.equal(say(next(visit, locked, stays)), 'too-little')
  assert.equal(say(next(visit, { ...locked, xlm: 45_000_000n }, stays)), 'opening')
})
test('only a visit waits', () => assert.equal(say(next(removal, open, stays)), 'closing'))

const cases: [string, Parameters<typeof next>, string][] = [
  ['nothing opens before the next safe is stored', [removal, locked, bare], 'store'],
  ['then it opens', [removal, locked, kept], 'opening'],
  ['with no server the account has to open first', [removal, locked, { ...bare, alone: true }], 'opening'],
  ['a new coin needs half an XLM more', [parts, locked, kept], 'too-little'],
  ['and opens when it has it', [parts, { ...locked, xlm: 45_000_000n }, kept], 'opening'],
  ['what offers promise can’t be used', [removal, { ...locked, offered: 1n }, kept], 'too-little'],
  ['an open account does its steps', [parts, open, kept], 'middle'],
  ['each once, and then it closes', [parts, open, { ...kept, sent: new Set([id(step)]) }], 'closing'],
  [
    'nothing ever closes without its next safe',
    [parts, open, { ...bare, sent: new Set([id(step)]) }],
    'store',
  ],
  ['also with no server', [parts, open, { ...bare, alone: true }], 'store'],
  ['open through the spare is open too', [removal, { ...open, signers: [other] }, kept], 'closing'],
  ['nobody leaves while our guard can move a coin', [leaving, open, holds], 'middle'],
  ['once it can’t, they do', [leaving, open, kept], 'closing'],
  [
    'when both tries failed, only a new change can',
    [leaving, open, { ...holds, sent: new Set(back.map((m) => m.hash)) }],
    'dead',
  ],
  ['an end that was used up is dead', [parts, { ...open, sequence: BigInt(end.sequence) }, kept], 'dead'],
  ['the spare opens when the first was used up', [removal, half, kept], 'opening'],
  ['closed is closed', [parts, closed, kept], 'over'],
  ['not with the old key back on', [parts, { ...closed, oldKey: 1 }, kept], 'strangers'],
  ['not with other limits', [parts, { ...closed, thresholds: [1, 1, 255] }, kept], 'strangers'],
  [
    'not with a signer that isn’t ours',
    [parts, { ...closed, signers: [...closed.signers, { kind: 'hash', id: 'aa', weight: 1 }] }, kept],
    'strangers',
  ],
  [
    'someone else’s change came first',
    [parts, { ...closed, signers: [paper('ee'.repeat(32))] }, kept],
    'overtaken',
  ],
]
for (const [what, args, answer] of cases) test(what, () => assert.equal(say(next(...args)), answer))

test('the spare is what gets sent when the first is gone', () => {
  const n = next(removal, half, kept)
  assert.equal(n.do === 'send' && n.paper.hash, id(ways.spare))
})
test('a wallet from before the spare needs half an XLM for it', () =>
  assert.equal(
    lacks({ ...locked, signers: locked.signers.slice(1), things: 5, xlm: 35_000_000n }, 6, 0),
    5_000_000n,
  ))

const person = (n: number) => {
  const s = new Uint8Array(32).fill(n)
  return { signing: signingKey(s), sealing: sealingKey(s) }
}
test('a code whose way of reading secrets was swapped is refused, and its letters change', async () => {
  const guard = coinContract('native', passphrase)
  const code = deviceCode(person(1), guard)
  const swapped = { ...code, to: person(2).sealing.publicKey }
  assert.notEqual(letters(guard, code), letters(guard, swapped))
  assert.match(letters(guard, code), /^[0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{4}$/)
  const wallet = { network: 'testnet' as const, owner, guard }
  await assert.rejects(
    addKey({
      stellar: { network: NETWORKS.testnet } as never,
      server: {} as OurServer,
      keys: person(3),
      wallet,
      add: swapped,
    }),
    (e: { reason?: { detail?: string } }) => e.reason?.detail === 'no-proof',
  )
  assert.ok(factory)
})

/** Plays one approval: what our server says each time, and what Stellar's list says after it. */
async function plays(server: ('lost' | 'taken' | 'refused' | 'unknown')[], list: (boolean | undefined)[]) {
  const asked: string[] = []
  const say = (what: string) => async () => {
    asked.push(what)
    const now = server[Math.min(asked.length, server.length) - 1]
    if (now === 'lost') throw new Error('No answer')
    if (now === 'unknown') return undefined as never
    return now === 'refused'
      ? { type: 'refused' as const, public: false, reason: { code: 'limit' as const } }
      : { type: 'taken' as const }
  }
  let looks = 0
  const isIn = async () => list[Math.min(looks++, list.length - 1)]
  const end = await decided({ hand: say('hand'), ask: say('ask'), isIn, pace: 0 })
  return [typeof end === 'string' ? end : end.type, asked.join(' ')]
}
const ends: [string, Parameters<typeof plays>, string, string][] = [
  ['a lost answer isn’t a no', [['lost'], [undefined, true]], 'in', 'hand hand'],
  ['once it has it, it’s only asked', [['taken'], [undefined, undefined, true]], 'in', 'hand ask ask'],
  [
    'silence after that changes nothing',
    [
      ['taken', 'lost', 'unknown'],
      [undefined, undefined, true],
    ],
    'in',
    'hand ask ask',
  ],
  ['it’s over when its last block is', [['lost'], [undefined, undefined, false]], 'over', 'hand hand hand'],
  ['a no is a no', [['lost', 'refused'], [undefined]], 'refused', 'hand hand'],
]
for (const [what, args, end, asked] of ends)
  test(`a new key: ${what}`, async () => assert.deepEqual(await plays(...args), [end, asked]))

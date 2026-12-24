/** Our server pays the fees, so it may only carry what a wallet really asks for. One case per thing it refuses. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  Account,
  Address,
  Keypair,
  nativeToScVal,
  Operation,
  SorobanDataBuilder,
  Transaction,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import {
  type AccountState,
  accepts,
  appKey,
  approval,
  asOwner,
  asset,
  closing,
  codeKey,
  coinContract,
  entry,
  guardAddress,
  guardCalls,
  handOver,
  hex,
  hostFunction,
  leaseEnd,
  ledgerKey,
  lock,
  newNumber,
  openings,
  payment,
  strongKey,
  strongKeys,
  type Tree,
} from '@stillmine/core/chain'
import { MOST_COINS, NETWORKS, RENEWALS, USDC } from '@stillmine/core/config'
import type { Job } from '@stillmine/core/flow'
import type { ChangePapers } from '@stillmine/core/server'
import { agreedTo, costOf, known, NotAllowed, readChange, readLock } from './allowed.ts'

const net = NETWORKS.testnet
const NOW = 1_000
const at = (first: string) => guardAddress(net.factory, first.repeat(64), 0, net.passphrase)
const guard = at('a')
const stranger = at('b')
const owner = Keypair.random().publicKey()
const to = Keypair.random().publicKey()
const coin = coinContract('native', net.passphrase)

const job = (tree: Tree, by = guard, until = NOW + 24): Job => ({
  id: '0'.repeat(32),
  network: 'testnet',
  call: hostFunction(tree).toXdr('base64'),
  approvals: [entry(approval(by, tree, until)).toXdr('base64')],
  proof: { by: 'mark', guard, made: NOW, random: '', until },
})
const pays = (p = {}) => payment({ coin, guard, owner, to, amount: 1n, ...p })
const run = (...calls: Tree[]) => guardCalls(guard).run(newNumber(NOW), [], calls)
const read = (j: Job) => known(j, net, NOW, async (g) => (g === guard ? { owner } : undefined))

test('a payment from the wallet’s own address is known', async () => {
  const k = await read(job(run(pays())))
  assert.deepEqual([k.kind, k.owner, k.coins], ['send', owner, [coin]])
})

const refused: [string, () => Job][] = [
  ['a guard we didn’t make', () => job(guardCalls(stranger).run(newNumber(NOW), [], [pays()]), stranger)],
  ['someone else’s money', () => job(run(pays({ owner: to })))],
  ['another guard’s permission', () => job(run(pays({ guard: stranger })))],
  ['a call that isn’t a payment', () => job(run({ ...pays(), function: 'approve' }))],
  ['nothing at all', () => job(run(pays({ amount: 0n })))],
  ['an action without calls', () => job(run())],
  ['more payments than a wallet makes at once', () => job(run(...Array.from({ length: 5 }, () => pays())))],
  [
    'coins taken for something else',
    () => job(guardCalls(guard).run(newNumber(NOW), [{ coin, take: 1n, least: 0n }], [pays()])),
  ],
  ['new code for the guard', () => job(guardCalls(guard).upgrade('0'.repeat(64)))],
  ['an approval by someone else', () => job(run(pays()), stranger)],
  ['an approval that lasts too long', () => job(run(pays()), guard, NOW + 500)],
  [
    'an end that isn’t the approval’s',
    () => ({ ...job(run(pays())), proof: { by: 'mark', guard, made: NOW, random: '', until: NOW } }),
  ],
  ['bytes that mean nothing', () => ({ ...job(run(pays())), call: 'AAAA' })],
]
for (const [what, make] of refused) test(`refuses ${what}`, () => assert.rejects(read(make()), NotAllowed))

test('the old key can give a guard its permissions again, and nobody else can', async () => {
  const again = (o: string) => guardCalls(guard).renew(o, [{ coin }], leaseEnd(NOW))
  const k = await read(job(again(owner), owner))
  assert.deepEqual([k.kind, k.owner, k.gives], ['renew', owner, 1])
  await assert.rejects(read(job(again(owner))), NotAllowed)
  await assert.rejects(read(job(again(to), to)), NotAllowed)
})

/** A real last act of an old key, with nothing sent anywhere. */
const old = Keypair.random()
const me = old.publicKey()
const on: AccountState = {
  sequence: 7n,
  oldKey: 1,
  thresholds: [0, 0, 0],
  signers: [],
  xlm: 0n,
  offered: 0n,
  things: 0,
}
const APART = 1_000
const instance = (c: string) => ledgerKey(c, xdr.ScVal.scvLedgerKeyContractInstance(), 'persistent')
const waits = (
  i: number,
  from = me,
  by = guard,
  name: 'renew' | 'upgrade' = 'renew',
  {
    start = NOW + i * APART,
    more = [],
    coins = 1,
  }: { start?: number; more?: xdr.LedgerKey[]; coins?: number } = {},
) => {
  const calls = guardCalls(by)
  const call =
    name === 'renew' ? calls.renew(from, Array(coins).fill({ coin }), NOW + i) : calls.upgrade('0'.repeat(64))
  return new TransactionBuilder(new Account(from, String(8 + i)), {
    fee: '100',
    networkPassphrase: net.passphrase,
  })
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [asOwner(call)] }))
    .setSorobanData(new SorobanDataBuilder().setReadOnly([instance(by), instance(coin), ...more]).build())
    .setLedgerbounds(start, 0)
    .setTimeout(0)
    .build()
}
const four = Array.from({ length: RENEWALS }, (_, i) => waits(i))
const last = (renewals: Transaction[], sign: Keypair | undefined = old) => {
  const ways = openings(me, 8n, new Uint8Array(32), net.passphrase)
  const t = lock({ owner: me, number: 8n, renewals, ways, accept: [], passphrase: net.passphrase })
  if (sign) t.sign(sign)
  return t.toXdr()
}
const hands = (l: string, renewals: Transaction[], account = on, g = guard) =>
  readLock(
    { guard: g, owner: me, lock: l, renewals: renewals.map((r) => r.toXdr()) },
    account,
    net.passphrase,
    APART,
  )

test('the old key’s own last act is taken, with its four renewals', () =>
  assert.equal(hands(last(four), four).renewals.length, RENEWALS))

const unsigned = (() => {
  const t = TransactionBuilder.fromXDR(last(four), net.passphrase) as Transaction
  t.signatures.length = 0
  return t.toXdr()
})()
const others = Array.from({ length: RENEWALS }, (_, i) => waits(i + 10))
const upgrades = Array.from({ length: RENEWALS }, (_, i) => waits(i, me, guard, 'upgrade'))
const elsewhere = Array.from({ length: RENEWALS }, (_, i) => waits(i, me, stranger))
const each = (more: (i: number) => { start?: number; more?: xdr.LedgerKey[] }) =>
  Array.from({ length: RENEWALS }, (_, i) => waits(i, me, guard, 'renew', more(i)))
const wakes = each(() => ({ more: [instance(stranger)] }))
const wakesCode = each(() => ({ more: [codeKey('7'.repeat(64))] }))
const rushed = each((i) => ({ start: NOW + i }))
const dayless = each((i) => ({ start: i * APART }))
const crowded = Array.from({ length: RENEWALS }, (_, i) =>
  waits(i, me, guard, 'renew', { coins: MOST_COINS + 1 }),
)
const refusedLocks: [string, () => unknown][] = [
  ['nobody signed', () => hands(unsigned, four)],
  ['a stranger signed', () => hands(last(four, Keypair.random()), four)],
  ['comes after the key is already off', () => hands(last(four), four, { ...on, oldKey: 0 })],
  ['brings renewals it never agreed to', () => hands(last(four), others)],
  ['is missing a renewal', () => hands(last(four), four.slice(1))],
  ['repeats one renewal', () => hands(last(four), Array(RENEWALS).fill(four[0]))],
  ['agrees to something that isn’t a renewal', () => hands(last(upgrades), upgrades)],
  ['renews another guard', () => hands(last(elsewhere), elsewhere)],
]
for (const [what, make] of refusedLocks)
  test(`refuses a last act that ${what}`, () => assert.throws(make, NotAllowed))

for (const [what, list, why] of [
  ['has us wake a stranger’s contract', wakes, /something else/],
  ['has us wake a stranger’s code', wakesCode, /something else/],
  ['makes every renewal due at once', rushed, /too soon/],
  ['has a renewal with no day', dayless, /too soon/],
  ['names more coins than a wallet can hold', crowded, /Too many/],
] as const)
  test(`refuses a last act that ${what}`, () => assert.throws(() => hands(last(list), list), why))

/** A real change of a locked wallet: a coin added, with everything signed the way the app signs it. */
const secret = new Uint8Array(32).fill(3)
const ways = openings(me, 8n, secret, net.passphrase)
const locked: AccountState = {
  sequence: 8n,
  oldKey: 0,
  thresholds: [1, 1, 2],
  signers: [ways.first, ways.spare].map((t) => ({ kind: 'approved', id: hex(t.hash()), weight: 2 })),
  xlm: 100_000_000n,
  offered: 0n,
  things: 6,
}
const during = { owner: me, ways, secret, account: locked, passphrase: net.passphrase }
const next = openings(me, 1_200n, new Uint8Array(32).fill(4), net.passphrase)
const added = accepts({ ...during, at: 0, coin: asset(USDC.testnet) })
const whole = (p: Partial<ChangePapers> = {}): ChangePapers => ({
  guard,
  opening: ways.first.toXdr(),
  spare: ways.spare.toXdr(),
  middle: [added.toXdr()],
  closing: closing({ ...during, renewals: four, next }).toXdr(),
  renewals: four.map((r) => r.toXdr()),
  ...p,
})
const takes = (p?: Partial<ChangePapers>, account = locked) => {
  const r = readChange(whole(p), me, net.passphrase, APART)
  agreedTo(r, account)
  return r
}
/** Something the one-time key signed, that isn't what a change is made of. */
const signs = (build: (t: TransactionBuilder) => unknown, key: Keypair, number = 200n) => {
  const t = new TransactionBuilder(new Account(me, number.toString()), {
    fee: '100',
    networkPassphrase: net.passphrase,
  }).setTimeout(0)
  build(t)
  const built = t.build()
  built.sign(key)
  return built.toXdr()
}
const pay1 = Operation.payment({ destination: to, asset: asset('native'), amount: '1' })

test('a whole change is taken, and says what the account shows after it', () => {
  const r = takes()
  assert.deepEqual(
    r.strong,
    strongKeys(secret).map((k) => hex(k.rawPublicKey())),
  )
  assert.deepEqual(
    r.after,
    [...four, next.first, next.spare].map((t) => hex(t.hash())),
  )
})
test('an account left open can be closed without a way in', () => {
  for (const k of strongKeys(secret)) {
    const open = [{ kind: 'key' as const, id: hex(k.rawPublicKey()), weight: 2 }]
    takes({ opening: undefined, spare: undefined }, { ...locked, signers: open })
  }
})
test('a wallet whose old key somebody turned back on can still be closed', () =>
  assert.ok(takes({}, { ...locked, oldKey: 1 })))
test('someone leaving is let go, with one key and nothing left waiting', () => {
  const r = takes({ closing: handOver({ ...during, to }).toXdr(), renewals: [] })
  assert.equal(r.after.length, 1)
  assert.deepEqual(r.releases, [])
})

/** One call the address signed with both one-time keys. */
const called = (call: Tree, keys = strongKeys(secret), number = '200') => {
  const t = new TransactionBuilder(new Account(me, number), { fee: '100', networkPassphrase: net.passphrase })
    .addOperation(Operation.invokeHostFunction({ func: hostFunction(call), auth: [asOwner(call)] }))
    .setTimeout(0)
    .build()
  for (const k of keys) t.sign(k)
  return t.toXdr()
}
const calls = guardCalls(guard)
const allows = (spender: string, amount: bigint) => ({
  contract: coin,
  function: 'approve',
  args: [
    new Address(me).toScVal(),
    new Address(spender).toScVal(),
    nativeToScVal(amount, { type: 'i128' }),
    nativeToScVal(0, { type: 'u32' }),
  ],
  inside: [],
})
test('someone leaving takes back what our guard may move, and it says which coins', () => {
  const middle = [called(calls.release(me, [{ coin }]))]
  const r = takes({ closing: handOver({ ...during, to }).toXdr(), renewals: [], middle })
  assert.deepEqual(r.releases, [coin])
  assert.equal(r.middle[0]?.releases, true)
})
test('a stranger’s permission may be ended on the way', () =>
  assert.equal(takes({ middle: [called(allows(stranger, 0n))] }).middle.length, 1))
/** What a contract may use, as written inside. The fee beside it can say anything. */
const dear = (envelope: string, resourceFee: bigint, fee = '100') => {
  const t = new Transaction(envelope, net.passphrase)
  const { tx } = t.toEnvelope().value as { tx: xdr.Transaction }
  const data = new SorobanDataBuilder().setResourceFee(resourceFee).build()
  const again = new Transaction(
    xdr.TransactionEnvelope.envelopeTypeTx(
      new xdr.TransactionV1Envelope({
        tx: new xdr.Transaction({ ...tx, fee: Number(fee), ext: xdr.TransactionExt.sorobanData(data) }),
        signatures: [],
      }),
    ).toXdr('base64'),
    net.passphrase,
  )
  for (const k of strongKeys(secret)) again.sign(k)
  return again.toXdr()
}
test('what a step may cost is read inside it, not from the fee beside it', () => {
  const ends = (cost: bigint, fee?: string) => dear(called(allows(stranger, 0n)), cost, fee)
  assert.equal(takes({ middle: [ends(1_000_000n)] }).middle.length, 1)
  assert.throws(() => takes({ middle: [ends(10_000_000n)] }), NotAllowed)
  assert.throws(() => takes({ middle: [ends(-1n)] }), NotAllowed)
  assert.throws(() => takes({ middle: [ends(0n, '9000000')] }), NotAllowed)
  assert.throws(
    () => takes({ middle: [dear(called(calls.renew(me, [{ coin }], NOW)), 80_000_000n)] }),
    /much/,
  )
})
test('a change is priced with all its steps together', () => {
  const plain = costOf(takes())
  assert.ok(plain < 5_000_000n, `an everyday change is held at ${Number(plain) / 1e7} XLM`)
  const many = Array.from({ length: 23 }, (_, i) =>
    dear(called(allows(stranger, 0n), strongKeys(secret), String(200 + i)), 1_600_000n),
  )
  assert.ok(costOf(takes({ middle: many })) >= 23n * 1_600_000n)
})
test('a renewal somebody signed is kept without the signature', () => {
  const spoiled = four.map((r) => {
    const t = new Transaction(r.toXdr(), net.passphrase)
    t.sign(Keypair.random())
    return t.toXdr()
  })
  const { renewals } = takes({ renewals: spoiled })
  assert.deepEqual(
    renewals.map((r) => r.transaction.toXdr()),
    four.map((r) => r.toXdr()),
  )
})
test('giving permission once is what a change does', () =>
  assert.equal(takes({ middle: [called(calls.renew(me, [{ coin }], NOW))] }).middle.length, 1))

const stolen = new Uint8Array(32).fill(9)
const theirs = openings(me, 8n, stolen, net.passphrase)
const refusedChanges: [string, () => unknown][] = [
  [
    'opens with a key the account never agreed to',
    () =>
      takes({
        opening: theirs.first.toXdr(),
        spare: theirs.spare.toXdr(),
        middle: [],
        closing: closing({ ...during, ways: theirs, secret: stolen, renewals: four, next }).toXdr(),
      }),
  ],
  ['mixes two ways in', () => takes({ spare: theirs.spare.toXdr() })],
  [
    'has an end nobody signed',
    () => takes({ closing: closing({ ...during, secret: stolen, renewals: four, next }).toXdr() }),
  ],
  ['forgets a renewal', () => takes({ renewals: four.slice(1).map((r) => r.toXdr()) })],
  ['repeats a renewal', () => takes({ renewals: Array(RENEWALS).fill(four[0]?.toXdr()) })],
  ['renews another guard', () => takes({ renewals: elsewhere.map((r) => r.toXdr()) })],
  [
    'leaves one way back in',
    () =>
      takes({
        closing: closing({
          ...during,
          renewals: four,
          next: { first: next.first, spare: next.first },
        }).toXdr(),
      }),
  ],
  [
    'moves money in the middle',
    () => takes({ middle: [signs((t) => t.addOperation(pay1), appKey(secret))] }),
  ],
  [
    'has a step nobody signed',
    () =>
      takes({
        middle: [
          signs(
            (t) => t.addOperation(Operation.changeTrust({ asset: asset(USDC.testnet) })),
            Keypair.random(),
          ),
        ],
      }),
  ],
  [
    'moves money at the end',
    () => takes({ closing: signs((t) => t.addOperation(pay1), strongKey(secret, 'first'), 1_200n) }),
  ],
  [
    'would leave the old key on',
    () => {
      const t = new Transaction(whole().closing, net.passphrase)
      const kept = t.toEnvelope()
      const { tx } = kept.value as { tx: xdr.Transaction }
      const operations = tx.operations.filter((o) => {
        const b = o.body
        return b.type !== 'setOptions' || b.value.masterWeight === undefined || b.value.masterWeight === null
      })
      const cut = new xdr.Transaction({ ...tx, operations })
      const again = new Transaction(
        xdr.TransactionEnvelope.envelopeTypeTx(
          new xdr.TransactionV1Envelope({ tx: cut, signatures: [] }),
        ).toXdr('base64'),
        net.passphrase,
      )
      for (const k of strongKeys(secret)) again.sign(k)
      takes({ closing: again.toXdr() })
    },
  ],
  ['gives a stranger a permission', () => takes({ middle: [called(allows(stranger, 1n))] })],
  ['takes our permissions back and stays', () => takes({ middle: [called(calls.release(me, [{ coin }]))] })],
  [
    'has a step that only works through one of the two ways in',
    () => takes({ middle: [called(allows(stranger, 0n), strongKeys(secret).slice(0, 1))] }),
  ],
  ['is another address’s', () => readChange(whole(), to, net.passphrase, APART)],
  ['comes after the way in is used up', () => takes({}, { ...locked, signers: [] })],
  ['can’t be read', () => takes({ closing: 'AAAA' })],
]
for (const [what, make] of refusedChanges)
  test(`refuses a change that ${what}`, () => assert.throws(make, NotAllowed))
test('refuses a change that gives permission twice', () => {
  const give = (number: string) => called(calls.renew(me, [{ coin }], NOW), strongKeys(secret), number)
  assert.throws(() => takes({ middle: [give('200'), give('201')] }), /twice/)
})

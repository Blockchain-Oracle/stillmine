/** What another site asks somebody to sign. A wrong answer here gives money away, so every trick we know of is in here. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  Account,
  Address,
  Asset,
  Keypair,
  Memo,
  MuxedAccount,
  nativeToScVal,
  Operation,
  SorobanDataBuilder,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import { approval, asOwner, entry } from '../chain/approval.ts'
import { coinContract } from '../chain/coin.ts'
import type { Tree } from '../chain/guard.ts'
import { hostFunction } from '../chain/stellar.ts'
import { NETWORKS, SITES, USDC } from '../config/index.ts'
import { readAsk, type SiteNo, SiteStop } from './ask.ts'
import { moveIn, unused, weigh } from './dry.ts'
import { ready, signed } from './sign.ts'

const { passphrase } = NETWORKS.testnet
const key = Keypair.random()
const owner = key.publicKey()
const [ana, issuer] = [Keypair.random().publicKey(), Keypair.random().publicKey()]
const contract = (n: number) => Address.contract(new Uint8Array(32).fill(n)).toString()
const [guard, pool, site, strange] = [contract(1), contract(2), contract(3), contract(4)]
const xlm = coinContract('native', passphrase)
const usdc = coinContract(USDC.testnet, passphrase)
const dollar = new Asset(...(USDC.testnet.split(':') as [string, string]))

interface Shape {
  source?: string
  fee?: string
  memo?: Memo
  seconds?: number
  number?: string
  signed?: boolean
  more?: (t: TransactionBuilder) => unknown
}
const paper = (operations: xdr.Operation[], p: Shape = {}) => {
  const t = new TransactionBuilder(new Account(p.source ?? owner, p.number ?? '7'), {
    fee: p.fee ?? '1000',
    networkPassphrase: passphrase,
    ...(p.memo && { memo: p.memo }),
  }).setTimeout(p.seconds ?? 300)
  for (const o of operations) t.addOperation(o)
  p.more?.(t)
  const built = t.build()
  if (p.signed) built.sign(Keypair.random())
  return built.toXdr()
}
const read = (operations: xdr.Operation[], p?: Shape) =>
  readAsk(paper(operations, p), { owner, guard, passphrase })
const why = (make: () => unknown): SiteNo | undefined => {
  try {
    make()
  } catch (e) {
    if (e instanceof SiteStop) return e.why
    throw e
  }
  return undefined
}

const i128 = (n: bigint) => nativeToScVal(n, { type: 'i128' })
const at = (a: string) => new Address(a).toScVal()
const node = (contract: string, name: string, args: xdr.ScVal[] = [], inside: Tree[] = []): Tree => ({
  contract,
  function: name,
  args,
  inside,
})
const gives = (to = pool, units = 50_000_000n, coin = xlm, from = owner) =>
  node(coin, 'transfer', [at(from), at(to), i128(units)])
const calls = (call: Tree, auth = [asOwner(call)], source?: string) =>
  Operation.invokeHostFunction({ func: hostFunction(call), auth, ...(source && { source }) })

test('a payment says what leaves, to whom, and with which memo', () => {
  const p = read([Operation.payment({ destination: ana, asset: dollar, amount: '12.5' })], {
    memo: Memo.text('rent'),
  })
  assert.deepEqual(p.leaves, [{ coin: USDC.testnet, units: 125_000_000n, to: ana }])
  assert.deepEqual([p.memo, p.fee, p.fixed], ['rent', 1000n, false])
})
test('an exchange on Stellar’s own market says the most that leaves and the least that comes', () => {
  const swap = { sendAsset: Asset.native(), destAsset: dollar, path: [] }
  const strict = { sendAmount: '5', destMin: '1' }
  const p = read([Operation.pathPaymentStrictSend({ ...swap, ...strict, destination: owner })])
  assert.deepEqual(p.leaves, [{ coin: 'native', units: 50_000_000n }])
  assert.deepEqual(p.arrives, [{ coin: USDC.testnet, units: 10_000_000n }])
  // The same step, and what it brings goes to somebody else.
  const q = read([
    Operation.pathPaymentStrictReceive({ ...swap, sendMax: '5', destAmount: '1', destination: ana }),
  ])
  assert.deepEqual([q.leaves, q.arrives], [[{ coin: 'native', units: 50_000_000n, to: ana }], []])
})
test('a coin that’s added, one that’s dropped, and an offer that stays', () => {
  const p = read([
    Operation.changeTrust({ asset: dollar }),
    Operation.changeTrust({ asset: new Asset('OLD', issuer), limit: '0' }),
    Operation.manageSellOffer({ selling: Asset.native(), buying: dollar, amount: '100', price: '0.25' }),
    Operation.manageBuyOffer({ selling: Asset.native(), buying: dollar, buyAmount: '10', price: '4' }),
    Operation.manageSellOffer({
      selling: Asset.native(),
      buying: dollar,
      amount: '0',
      price: '1',
      offerId: '9',
    }),
  ])
  assert.deepEqual([p.adds, p.drops], [[USDC.testnet], [`OLD:${issuer}`]])
  const [first, second, last] = p.offers
  assert.deepEqual([first?.sells.units, first?.buys.units], [1_000_000_000n, 250_000_000n])
  assert.deepEqual([second?.sells.units, second?.buys.units], [400_000_000n, 100_000_000n])
  assert.equal(last?.over, true)
})
test('a faucet’s paper, signed by it already, says what arrives and can’t be changed', () => {
  const p = read(
    [
      Operation.changeTrust({ asset: dollar }),
      Operation.payment({ destination: owner, asset: dollar, amount: '3', source: issuer }),
    ],
    { signed: true },
  )
  assert.deepEqual(p.arrives, [{ coin: USDC.testnet, units: 30_000_000n }])
  assert.equal(p.fixed, true)
})
test('a contract’s call says what the address agrees to give, however deep', () => {
  const call = node(site, 'swap', [at(owner), i128(1n)], [node(pool, 'deposit', [], [gives()])])
  const p = read([calls(call)])
  assert.deepEqual(p.leaves, [{ coin: xlm, units: 50_000_000n, to: pool }])
  assert.deepEqual(p.calls, [
    { contract: site, name: 'swap' },
    { contract: pool, name: 'deposit' },
  ])
})
test('a call that needs nobody’s yes is still named', () =>
  assert.deepEqual(read([calls(node(site, 'poke'), [])]).calls, [{ contract: site, name: 'poke' }]))
test('one thing of a collection isn’t an amount', () => {
  const call = node(site, 'transfer', [at(owner), at(ana), nativeToScVal(7, { type: 'u32' })])
  assert.deepEqual(read([calls(call)]).leaves, [{ coin: site, units: 1n, item: '7', to: ana }])
})
test('two things of one collection are two things, and each says which one it is', () => {
  const u32 = (n: number) => nativeToScVal(n, { type: 'u32' })
  const one = (n: number) => node(site, 'transfer', [at(owner), at(ana), u32(n)])
  const does = weighed(node(pool, 'sell', [], [one(7), one(8)]), [
    log(site, 'transfer', [at(owner), at(ana)], u32(7)),
    log(site, 'transfer', [at(owner), at(ana)], u32(8)),
    log(site, 'transfer', [at(pool), at(owner)], u32(9)),
  ])
  assert.deepEqual(
    does.leaves.map((m) => m.item),
    ['7', '8'],
  )
  assert.deepEqual(does.arrives, [{ coin: site, units: 1n, item: '9' }])
})
test('whoever gets it is said as it’s written, also with a number behind it', () => {
  const many = new MuxedAccount(new Account(ana, '0'), '5').accountId()
  const pay = (destination: string) =>
    read([Operation.payment({ destination, asset: Asset.native(), amount: '1' })])
  assert.equal(pay(many).leaves[0]?.to, many)
  // Their own address with a number behind it is still theirs.
  assert.equal(pay(muxed('5')).arrives[0]?.units, 10_000_000n)
})

const pays = Operation.payment({ destination: ana, asset: Asset.native(), amount: '1' })
const muxed = (id: string) => new MuxedAccount(new Account(owner, '0'), id).accountId()
const refused: [string, SiteNo, () => unknown][] = [
  ['is nothing at all', 'unreadable', () => readAsk('', { owner, guard, passphrase })],
  ['is noise', 'unreadable', () => readAsk('AAAAAgAAAAA=', { owner, guard, passphrase })],
  [
    'changes who can sign',
    'protection',
    () => read([Operation.setOptions({ signer: { ed25519PublicKey: ana, weight: 1 } })]),
  ],
  ['turns the old key on', 'protection', () => read([Operation.setOptions({ masterWeight: 1 })])],
  [
    'hides that behind a payment',
    'protection',
    () => read([pays, Operation.setOptions({ highThreshold: 0 })]),
  ],
  ['gives the whole address away', 'protection', () => read([Operation.accountMerge({ destination: ana })])],
  ['jumps past the closing', 'protection', () => read([Operation.bumpSequence({ bumpTo: '99999999999' })])],
  ['may skip numbers', 'protection', () => read([pays], { more: (t) => t.setMinAccountSequence('1') })],
  ['calls our guard', 'protection', () => read([calls(node(guard, 'run'))])],
  [
    'calls our guard from inside',
    'protection',
    () => read([calls(node(site, 'go', [], [node(guard, 'renew')]))]),
  ],
  [
    'lets somebody take a coin later',
    'keeps',
    () =>
      read([calls(node(usdc, 'approve', [at(owner), at(ana), i128(1n), nativeToScVal(9, { type: 'u32' })]))]),
  ],
  [
    'lets somebody take a coin later, from inside',
    'keeps',
    () => read([calls(node(site, 'go', [], [node(usdc, 'approve', [at(owner), at(site)])]))]),
  ],
  ['lets somebody take a whole collection', 'keeps', () => read([calls(node(site, 'set_approval_for_all'))])],
  ['pays an amount that’s below nothing', 'unreadable', () => read([calls(gives(ana, -5n))])],
  [
    'needs a yes inside that we never give',
    'unreadable',
    () => {
      const call = node(site, 'go')
      return read([calls(call, [entry(approval(owner, call, 100))])])
    },
  ],
  [
    'puts a new contract on Stellar',
    'unreadable',
    () =>
      read([
        Operation.createCustomContract({
          address: new Address(owner),
          wasmHash: new Uint8Array(32) as never,
        }),
      ]),
  ],
  [
    'sets something aside for somebody',
    'unreadable',
    () => read([Operation.manageData({ name: 'a', value: 'b' })]),
  ],
  ['is somebody else’s', 'not-yours', () => read([pays], { source: ana })],
  [
    'pays with this address written another way',
    'unreadable',
    () =>
      read([Operation.payment({ destination: ana, asset: Asset.native(), amount: '1', source: muxed('5') })]),
  ],
  [
    'hides this address’s step in somebody else’s paper',
    'protection',
    () => read([Operation.accountMerge({ destination: ana, source: owner })], { source: ana }),
  ],
  [
    'is written the oldest way',
    'unreadable',
    () => {
      const { tx } = xdr.TransactionEnvelope.fromXdr(paper([pays]), 'base64').value as {
        tx: xdr.Transaction
      }
      const old = new xdr.TransactionV0({
        ...{ fee: tx.fee, seqNum: tx.seqNum, memo: tx.memo, operations: tx.operations },
        ...{ sourceAccountEd25519: Keypair.fromPublicKey(owner).rawPublicKey() as never, timeBounds: null },
        ext: xdr.TransactionV0Ext.v0(),
      })
      const envelope = xdr.TransactionEnvelope.envelopeTypeTxV0(
        new xdr.TransactionV0Envelope({ tx: old, signatures: [] }),
      )
      return readAsk(envelope.toXdr('base64'), { owner, guard, passphrase })
    },
  ],
  ['lets somebody sign for a wallet', 'keeps', () => read([calls(node(site, 'add_signer'))])],
  ['costs a fortune', 'too-dear', () => read([pays], { fee: String(SITES.dearest + 1n) })],
]
for (const [what, no, make] of refused)
  test(`refuses a paper that ${what}`, () => assert.equal(why(make), no))
test('a paper for the other network isn’t this address’s to sign, whatever it says', () => {
  const t = readAsk(paper([pays]), { owner, guard, passphrase: NETWORKS.mainnet.passphrase }).t
  // It reads the same, and its mark is another, so what we sign can never be used there.
  assert.notDeepEqual(t.hash(), readAsk(paper([pays]), { owner, guard, passphrase }).t.hash())
})

/* ---- What the dry run says ---- */

const log = (from: string, name: string, topics: xdr.ScVal[], data: xdr.ScVal) =>
  new xdr.DiagnosticEvent({
    inSuccessfulContractCall: true,
    event: new xdr.ContractEvent({
      ext: xdr.ExtensionPoint.v0(),
      contractId: xdr.ScAddress.fromXdr(new Address(from).toScAddress().toXdr()).value as never,
      type: xdr.ContractEventType.contract,
      body: xdr.ContractEventBody.v0(
        new xdr.ContractEventV0({ topics: [xdr.ScVal.scvSymbol(name), ...topics], data }),
      ),
    }),
  })
const text = (s: string) => xdr.ScVal.scvString(s)
const moved = (coin: string, called: string, from: string, to: string, units: bigint) =>
  log(coin, 'transfer', [at(from), at(to), text(called)], i128(units))
const weighed = (call: Tree, events: xdr.DiagnosticEvent[]) =>
  weigh(
    read([calls(call)]),
    events.flatMap((e) => moveIn(e, passphrase) ?? []),
    owner,
    passphrase,
  )

test('a coin goes by its name only when its own contract says so', () => {
  assert.equal(moveIn(moved(usdc, USDC.testnet, ana, owner, 5n), passphrase)?.coin, USDC.testnet)
  assert.equal(moveIn(moved(strange, USDC.testnet, ana, owner, 5n), passphrase)?.coin, strange)
  assert.equal(moveIn(moved(strange, 'nonsense', ana, owner, 5n), passphrase)?.coin, strange)
  assert.equal(
    moveIn(log(xlm, 'approve', [at(ana), at(owner), text('native')], i128(5n)), passphrase),
    undefined,
  )
})
test('a swap: what leaves, what comes, and no pool on the way called a stranger', () => {
  const swap = node(site, 'swap', [at(owner)], [gives()])
  const does = weighed(swap, [
    moved(xlm, 'native', owner, pool, 50_000_000n),
    moved(strange, 'x', pool, site, 7n),
    moved(usdc, USDC.testnet, site, owner, 9_000_000n),
  ])
  assert.deepEqual(does.leaves, [{ coin: 'native', units: 50_000_000n, to: pool }])
  assert.deepEqual(does.arrives, [{ coin: USDC.testnet, units: 9_000_000n }])
  assert.deepEqual(
    does.others.filter((o) => o.plain),
    [],
  )
})
test('money taken out of a pool for somebody else is seen, though nothing leaves this address', () => {
  const out = (to: string) =>
    weighed(node(pool, 'submit', [at(owner), at(owner), at(to)]), [
      moved(usdc, USDC.testnet, pool, to, 80_000_000n),
    ])
  assert.deepEqual(out(ana).others, [{ coin: USDC.testnet, units: 80_000_000n, to: ana, plain: true }])
  // A contract that gets it, and pays back a crumb to look like an exchange. The call names it, so it's still said.
  const crumb = weighed(node(pool, 'submit', [at(owner), at(owner), at(strange)]), [
    moved(usdc, USDC.testnet, pool, strange, 80_000_000n),
    moved(xlm, 'native', strange, owner, 1n),
  ])
  assert.equal(crumb.others.find((o) => o.to === strange)?.plain, true)
  assert.deepEqual(out(owner).others, [])
})
test('what the address says yes to counts, even if the dry run took less', () => {
  const does = weighed(node(site, 'go', [], [gives(pool, 90n)]), [moved(xlm, 'native', owner, pool, 10n)])
  assert.deepEqual(does.leaves, [{ coin: 'native', units: 90n, to: pool }])
})
test('what goes with a permission from before is counted, though nobody asks for a yes', () => {
  const does = weighed(node(site, 'go'), [moved(usdc, USDC.testnet, owner, strange, 30n)])
  assert.deepEqual(does.leaves, [{ coin: USDC.testnet, units: 30n, to: strange }])
})

test('a yes that the dry run doesn’t need is found, however deep and however it’s written', () => {
  const [pay, take] = [gives(), node(pool, 'withdraw', [at(owner)])]
  const go = (...inside: Tree[]) => node(site, 'go', [at(owner)], inside)
  assert.equal(unused([go(pay, take)], [go(pay, take)]), undefined)
  assert.equal(unused([go(pay, take)], [go(take, pay)]), undefined)
  assert.equal(unused([], [go(pay)]), undefined)
  assert.ok(unused([go(pay, take)], [go(pay)]))
  assert.ok(unused([go(gives(pool, 51_000_000n))], [go(pay)]))
  // The same one twice could be used twice.
  assert.ok(unused([go(pay), go(pay)], [go(pay)]))
})

/* ---- Signing it where the address stands now ---- */

const NOW = Math.floor(Date.now() / 1_000)
const stands = { owner, number: 212n, now: NOW }
test('a paper is moved to the address’s next number, and not one step in it changes', () => {
  const before = read([pays], { memo: Memo.text('rent'), fee: '700' })
  const t = ready(before, stands)
  assert.deepEqual([t.sequence, t.fee, t.memo], ['212', '700', before.t.memo])
  assert.deepEqual(t.operations, before.t.operations)
  assert.equal(t.timeBounds?.maxTime, before.t.timeBounds?.maxTime)
  const yes = signed(t, key)
  assert.ok(key.verify(yes.hash(), yes.signatures[0]?.signature.toBytes() as Uint8Array))
})
test('one that’s about to run out gets a minute, and one without an end keeps none', () => {
  assert.equal(ready(read([pays], { seconds: 20 }), stands).timeBounds?.maxTime, String(NOW + SITES.lands))
  assert.equal(ready(read([pays], { seconds: 0 }), stands).timeBounds?.maxTime, '0')
})
test('one that we send ourselves never has longer than a minute', () => {
  for (const seconds of [0, 20, 300, 31_536_000])
    assert.equal(
      ready(read([pays], { seconds }), { ...stands, soon: true }).timeBounds?.maxTime,
      String(NOW + SITES.lands),
    )
})
test('a contract’s call keeps what it may use when it’s moved', () => {
  const data = new SorobanDataBuilder().setResourceFee(4_321n).build()
  const p = read([calls(gives())], { more: (t) => t.setSorobanData(data) })
  const { ext } = (ready(p, stands).toEnvelope().value as { tx: xdr.Transaction }).tx
  assert.equal(ext.type === 'sorobanData' && ext.value.resourceFee, 4_321n)
})
test('one that somebody else signed too is never touched', () => {
  const p = read([pays], { signed: true })
  assert.equal(
    why(() => ready(p, stands)),
    'again',
  )
  const t = ready(p, { ...stands, number: 8n })
  assert.equal(signed(t, key).signatures.length, 2)
  assert.equal(
    why(() => ready(p, { ...stands, number: 8n, now: NOW + 299 })),
    'again',
  )
})

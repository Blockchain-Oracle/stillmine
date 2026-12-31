import assert from 'node:assert/strict'
import { after, mock, test } from 'node:test'
import {
  Account,
  Address,
  type FeeBumpTransaction,
  Keypair,
  nativeToScVal,
  rpc,
  SorobanDataBuilder,
  type Transaction,
  type xdr,
} from '@stellar/stellar-sdk'
import {
  approval,
  coinContract,
  connect,
  guardAddress,
  guardCalls,
  hostFunction,
  judge,
  payment,
  withQuantumKey,
} from '@stillmine/core/chain'
import { GUARD_CODES, NETWORKS, TIME } from '@stillmine/core/config'
import { type Action, begin, type Event, engine, type Job } from '@stillmine/core/flow'
import { nameOf } from '@stillmine/core/keys/derive'
import { sealingKey, signingKey } from '@stillmine/core/keys/sign'
import { bytes, choice, fromHex, hex, list } from '../../../packages/core/src/chain/value.ts'

process.env.DATA = ':memory:'
process.env.GATHER = 'off'
process.env.TESTNET_SECRET = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(8)).secret()
delete process.env.MAINNET_SECRET
delete process.env.WALLETCONNECT_PROJECT_ID
const NOW = Date.UTC(2026, 11, 28, 12)
mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: NOW })
mock.method(rpc.Server.prototype, 'getLatestLedger', async () => ({
  sequence: 100,
  id: '',
  protocolVersion: 30,
}))
mock.method(rpc.Server.prototype, 'getHealth', async () => ({
  status: 'healthy',
  oldestLedger: 100,
  latestLedger: 100,
  ledgerRetentionWindow: 1,
}))
mock.method(rpc.Server.prototype, 'getEvents', async () => ({
  events: [],
  latestLedger: 100,
  cursor: String(101n << 32n),
}))
mock.method(rpc.Server.prototype, 'getLedgerEntries', async (...keys: xdr.LedgerKey[]) => ({
  latestLedger: 100,
  entries: keys.flatMap((key) =>
    key.type === 'account'
      ? [{ val: { type: 'account', value: { accountId: key.value.accountId, seqNum: 1n } } }]
      : [],
  ),
}))
mock.method(rpc.Server.prototype, 'getAccount', async (address: string) => new Account(address, '1'))
mock.method(rpc.Server.prototype, 'getAccountEntry', async () => ({
  seqNum: 1n,
  balance: 1_000_000_000_000_000n,
  numSubEntries: 0,
  thresholds: { toBytes: () => Uint8Array.from([0, 1, 1, 2]) },
  signers: [],
  ext: { type: 'v0' },
}))
mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 404 }))

const { app } = await import('./app.ts')
const { close, jobs, papers, transfers } = await import('./store.ts')
const { closePhones } = await import('./phone/store.ts')
for (let i = 0; i < 50; i++) await Promise.resolve()
after(() => {
  close()
  closePhones()
  mock.timers.reset()
  mock.restoreAll()
})

const OWNER = 'GCVCY5KIXQ5DEZPWDNM3TJB3E46XVRXIFW5PBG7BJBGAKSY6ON7IJWQM'
const GUARD = guardAddress(NETWORKS.testnet.factory, 'ab'.repeat(32), 0, NETWORKS.testnet.passphrase)
const id = 'ab'.repeat(16)
const request = (path: string, value?: unknown, headers: Record<string, string> = {}) =>
  app.request(path, {
    method: value === undefined ? 'GET' : 'POST',
    ...(value !== undefined && { body: JSON.stringify(value) }),
    headers: { 'content-type': 'application/json', ...headers },
  })

test('the app starts with an in memory database and only serves the network which has a payer', async () => {
  const r = await request('/health')
  assert.equal(r.status, 200)
  assert.deepEqual((await r.json()).networks, { testnet: true })
  const no = await request('/mainnet/actions', {})
  assert.equal(no.status, 503)
  assert.deepEqual(await no.json(), { type: 'refused', public: false, reason: { code: 'busy' } })
})

test('a browser origin is allowed exactly and a lookalike gets no permission to read', async () => {
  for (const [origin, permitted] of [
    ['http://localhost:5180', true],
    ['https://localhost:5180', false],
    ['http://localhost:5180.example.com', false],
  ] as const) {
    const r = await request('/health', undefined, { origin })
    assert.equal(r.headers.get('access-control-allow-origin'), permitted ? origin : null)
    assert.match(r.headers.get('permissions-policy') ?? '', /publickey-credentials-get=\(\)/)
    assert.match(r.headers.get('content-security-policy') ?? '', /sandbox/)
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff')
  }
})

test('a cross origin preflight never reflects a stranger into its permission', async () => {
  const r = await app.request('/testnet/actions', {
    method: 'OPTIONS',
    headers: { origin: 'https://example.com', 'access-control-request-method': 'POST' },
  })
  assert.equal(r.headers.get('access-control-allow-origin'), null)
})

const shapes: [string, unknown, Record<string, string>?][] = [
  ['/testnet/actions', {}],
  ['/testnet/actions', { id, call: 'x', approvals: ['x', 'x', 'x'], proof: {} }],
  ['/testnet/actions', { id, call: 'x', approvals: [], proof: {}, onward: { helper: 'x' } }],
  ['/testnet/actions', { id, call: 'x', approvals: [], proof: {}, link: { helper: 'x' } }],
  ['/testnet/actions/a/way', { way: 'elsewhere', word: id }],
  ['/testnet/wallets', { owner: OWNER }],
  ['/testnet/allow', { guard: GUARD }],
  ['/testnet/lock', { guard: GUARD, lock: 'x', renewals: ['x'.repeat(20_001)] }],
  ['/testnet/changes', { guard: GUARD, closing: 'x', middle: [], renewals: 4 }],
  ['/testnet/pairs/not-a-place', { key: 'aa', to: 'aa', proof: 'aa', mark: 'aa' }],
  [`/testnet/pairs/${id}`, { key: 'aa', to: 'aa', proof: 'aa', mark: 'aa', on: '<b>Phone' }],
  ['/testnet/phone/switch', {}, { 'x-phone': id }],
  ['/testnet/phone/undo', {}, { 'x-phone': id }],
  ['/testnet/phone/bring', {}, { 'x-phone': id }],
  ['/testnet/site/answer', { ask: 1 }, { 'x-site': id }],
  ['/testnet/coins', { coin: 'native' }],
  ['/testnet/across/a', { hash: 'a'.repeat(89) }],
  ['/testnet/test-money', {}],
  ['/messages', { phone: {} }],
  ['/proof', { surface: 'web', did: 'made', passkey: id }],
]
for (const [i, [path, value, headers]] of shapes.entries())
  test(`a malformed request is refused before it can do anything at ${path} (${i + 1})`, async () => {
    const r = await request(path, value, headers)
    assert.equal(r.status, 400, await r.text())
  })

for (const body of ['{', 'null', 'true', '[]', '"text"'])
  test(`a broken or non object payment body cannot reach Stellar: ${body}`, async () => {
    const r = await app.request('/testnet/actions', {
      method: 'POST',
      body,
      headers: { 'content-type': 'application/json' },
    })
    assert.equal(r.status, 400)
    assert.deepEqual(await r.json(), { error: 'shape' })
  })

for (const [path, most] of [
  ['/testnet/actions', 200_000],
  ['/testnet/changes', 600_000],
  ['/proof', 1_024],
] as const)
  test(`a body over ${most} bytes is told it is too large, not that the server broke, at ${path}`, async () => {
    const of = (length: number) =>
      app.request(path, {
        method: 'POST',
        body: `"${'x'.repeat(length - 2)}"`,
        headers: { 'content-type': 'application/json' },
      })
    const over = await of(most + 1)
    assert.equal(over.status, 413)
    assert.deepEqual(await over.json(), { error: 'large' })
    // One byte less gets in, and is refused for what it says.
    assert.equal((await of(most)).status, 400)
  })

const invalid = [
  '/wrong/home/bad',
  '/testnet/home/bad',
  '/testnet/money/bad',
  '/testnet/history/bad',
  `/testnet/history/${OWNER}?before=one`,
  '/testnet/moves/bad',
  '/testnet/permissions/bad',
  '/testnet/renewals/bad',
  '/testnet/coming/bad',
  '/testnet/chart?coin=native&span=tomorrow',
  '/testnet/chart?coin=bad&span=1D',
  '/testnet/worth?coin=native&at=-1',
  '/testnet/worth?coin=native&at=9999999999999999',
  '/known/ABC',
  '/known/zz',
  '/testnet/collectibles/bad',
  `/testnet/collectibles/${OWNER}?guard=bad`,
  '/testnet/picture/bad/a',
  `/testnet/picture/${GUARD}/${'a'.repeat(65)}`,
  '/testnet/logo/bad',
]
for (const path of invalid)
  test(`an invalid public lookup is refused at ${path}`, async () => {
    assert.equal((await request(path)).status, 400)
  })

test('pairing details work once and a second device cannot replace the first one', async () => {
  const path = `/testnet/pairs/${id}`
  const code = { key: 'ab', to: 'cd', proof: 'ef', mark: '01', on: 'Chrome on Mac' }
  assert.equal((await request(path, code)).status, 200)
  const second = await request(path, { ...code, key: '11', mark: '02' })
  assert.equal(second.status, 409)
  assert.deepEqual(await (await request(path)).json(), code)
  mock.timers.setTime(NOW + 900_001)
  assert.equal((await request(path)).status, 404)
})

test('a pairing on Testnet is never returned on Mainnet', async () => {
  const place = 'cd'.repeat(16)
  await request(`/testnet/pairs/${place}`, { key: 'aa', to: 'bb', proof: 'cc', mark: 'dd' })
  assert.equal((await request(`/mainnet/pairs/${place}`)).status, 404)
})

test('only the device which has a connection number can ask about a phone or a site', async () => {
  for (const path of ['/testnet/phone', '/testnet/sites']) assert.equal((await request(path)).status, 400)
  assert.equal((await request('/testnet/site/end', {})).status, 400)
  assert.equal((await request('/testnet/phone/again', {})).status, 400)
  assert.equal((await request('/testnet/phones', {})).status, 503)
  assert.equal((await request('/testnet/sites', {})).status, 503)
})

test('unknown phone and site commands never turn into a different command', async () => {
  assert.equal((await request('/testnet/phone/wrong', {}, { 'x-phone': id })).status, 404)
  assert.equal((await request('/testnet/site/wrong', {}, { 'x-site': id })).status, 404)
  for (const what of ['yes', 'no'])
    assert.equal((await request(`/testnet/site/${what}`, {}, { 'x-site': id })).status, 404)
  assert.equal((await request('/testnet/site/answer', { ask: 1, no: 'cant' }, { 'x-site': id })).status, 404)
})

test('the action route returns what was saved before a restart rather than sending it again', async () => {
  jobs.save({
    network: 'testnet',
    id: 'saved',
    guard: GUARD,
    owner: OWNER,
    kind: 'send',
    call: 'original',
    approvals: [],
    until: 124,
    state: 'sent',
    public: true,
    hash: 'original-hash',
    made: NOW,
  })
  const r = await request('/testnet/actions', { id: 'saved', call: 'different', approvals: [], proof: {} })
  assert.equal(r.status, 200)
  assert.deepEqual(await r.json(), { type: 'sent', hash: 'original-hash' })
  assert.deepEqual(await (await request('/testnet/actions/saved')).json(), {
    type: 'sent',
    hash: 'original-hash',
  })
  assert.equal(jobs.get('testnet', 'saved')?.call, 'original')
})

test('a transfer already here is reported without asking the sending network again', async () => {
  transfers.save({
    network: 'testnet',
    id: 'landed',
    owner: OWNER,
    guard: GUARD,
    from: 'base',
    by: '0x1111111111111111111111111111111111111111',
    units: '2000000',
    quick: false,
    state: 'here',
    made: NOW,
    block: 100,
    next: NOW,
    here: 'stellar-hash',
  })
  assert.equal((await request('/testnet/across/landed')).status, 200)
  assert.equal((await (await request(`/testnet/coming/${OWNER}`)).json())[0].here, 'stellar-hash')
})

test('renewals can be downloaded with their exact envelope without any passkey', async () => {
  papers.offer([
    {
      network: 'testnet',
      owner: OWNER,
      hash: 'paper',
      number: '2',
      kind: 'renewal',
      starts: 100,
      until: 200,
      envelope: 'original-envelope',
    },
  ])
  papers.settle('testnet', OWNER, { agreed: ['paper'], at: 1n })
  assert.deepEqual(await (await request(`/testnet/renewals/${OWNER}`)).json(), [
    { hash: 'paper', starts: 100, envelope: 'original-envelope' },
  ])
})

test('a stranger cannot make the icon proxy fetch an arbitrary site', async () => {
  const fetches = mock.method(globalThis, 'fetch', async () => {
    throw new Error('Must not fetch')
  })
  try {
    assert.equal((await request('/site-logo/example.com')).status, 404)
    assert.equal((await request('/wallet-logo/unknown')).status, 404)
    assert.equal(fetches.mock.callCount(), 0)
  } finally {
    fetches.mock.restore()
  }
})

test('too many lookups from one visitor stop before another visitor is stopped', async () => {
  for (let i = 0; i < 120; i++)
    assert.equal(
      (await request('/testnet/renewals/bad', undefined, { 'x-real-ip': '192.0.2.1' })).status,
      400,
    )
  assert.equal((await request('/testnet/renewals/bad', undefined, { 'x-real-ip': '192.0.2.1' })).status, 429)
  assert.equal((await request('/testnet/renewals/bad', undefined, { 'x-real-ip': '192.0.2.2' })).status, 400)
})

for (const lost of [false, true])
  test(
    lost
      ? 'a payment whose API answer got lost is never paid twice'
      : 'an approved payment goes through the API and arrives only on Stellar’s word',
    async () => {
      const net = NETWORKS.testnet
      const keys = {
        signing: signingKey(new Uint8Array(32).fill(2)),
        sealing: sealingKey(new Uint8Array(32).fill(2)),
      }
      const random = new Uint8Array(16).fill(lost ? 6 : 5)
      const number = { made: 100, random }
      const coin = coinContract('native', net.passphrase)
      const to = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(3)).publicKey()
      const tree = guardCalls(GUARD).run(
        number,
        [],
        [payment({ guard: GUARD, owner: OWNER, to, coin, amount: 20_0000000n })],
      )
      const job: Job = {
        id: hex(random),
        network: 'testnet',
        call: hostFunction(tree).toXdr('base64'),
        approvals: [withQuantumKey(approval(GUARD, tree, 124), keys, net.passphrase).toXdr('base64')],
        proof: { by: 'mark', guard: GUARD, made: 100, random: hex(random), until: 124 },
      }
      const paid = new Set<string>()
      let hands = 0
      const ledger = mock.method(
        rpc.Server.prototype,
        'getLedgerEntries',
        async (...asked: xdr.LedgerKey[]) => ({
          latestLedger: 101,
          entries: asked.flatMap<unknown>((k) => {
            if (k.type !== 'contractData') return []
            const address = Address.fromScAddress(k.value.contract).toString()
            if (k.value.key.type === 'scvLedgerKeyContractInstance') {
              const value =
                address === GUARD
                  ? {
                      executable: {
                        type: 'contractExecutableWasm',
                        value: { toBytes: () => fromHex(GUARD_CODES[0] ?? '') },
                      },
                      storage: [
                        { key: choice('Owner'), val: new Address(OWNER).toScVal() },
                        { key: choice('Keys'), val: list([bytes(fromHex(nameOf(keys)))]) },
                      ],
                    }
                  : { executable: { type: 'contractExecutableStellarAsset' }, storage: [] }
              return [
                { val: { type: 'contractData', value: { val: { type: 'scvContractInstance', value } } } },
              ]
            }
            if (paid.size && (!lost || hands > 1) && k.value.key.type === 'scvVec')
              return [
                {
                  val: {
                    type: 'contractData',
                    value: { val: nativeToScVal({ block: 101 }, { type: { block: ['symbol', 'u32'] } }) },
                  },
                },
              ]
            return []
          }),
        }),
      )
      const simulate = mock.method(rpc.Server.prototype, 'simulateTransaction', async () => ({
        latestLedger: 100,
        minResourceFee: '100',
        transactionData: new SorobanDataBuilder(),
        result: { auth: [], retval: nativeToScVal(null) },
      }))
      const send = mock.method(
        rpc.Server.prototype,
        'sendTransaction',
        async (t: Transaction | FeeBumpTransaction) => {
          const hash = hex(t.hash())
          paid.add(hash)
          return { status: 'PENDING', hash }
        },
      )
      const seen = mock.method(rpc.Server.prototype, 'getTransaction', async () => ({
        status: 'SUCCESS',
        ledger: 101,
        resultXdr: { feeCharged: 100n },
        resultMetaXdr: { type: 'v0' },
      }))
      let saved: Action[] = []
      let now = NOW
      const e = engine({
        server: {
          hand: async (value) => {
            hands++
            const answer = (await (await request('/testnet/actions', value)).json()) as Event
            if (lost && hands === 1) throw new Error('Answer lost')
            return answer
          },
          ask: async (_network, id) => (await (await request(`/testnet/actions/${id}`)).json()) as Event,
          choose: async () => {},
        },
        judge: (_network, proof, until, how) => judge(connect(net), proof, until, how),
        goOn: async () => undefined,
        store: {
          all: async () => saved,
          save: async (a) => {
            saved = [a]
          },
        },
        now: () => now,
        sleep: async () => {
          now += TIME.judge
          await new Promise<void>((done) => setImmediate(done))
        },
      })
      try {
        await e.start(
          begin(
            {
              network: 'testnet',
              owner: OWNER,
              job,
              what: { kind: 'send', coin: { id: 'native', code: 'XLM' }, amount: '200000000', to },
            },
            now,
          ),
        )
        for (
          let i = 0;
          i < 100 && (e.list()[0]?.state !== 'done' || jobs.get('testnet', job.id)?.state !== 'happened');
          i++
        ) {
          mock.timers.tick(450)
          await new Promise<void>((done) => setImmediate(done))
        }
        assert.equal(e.list()[0]?.state, 'done', JSON.stringify(e.list()[0]?.no))
        assert.equal(jobs.get('testnet', job.id)?.state, 'happened')
        assert.equal(paid.size, 1)
        assert.equal(send.mock.callCount(), 1)
        if (lost) assert.ok(hands >= 2)
        assert.equal(saved[0]?.state, 'done')
      } finally {
        e.stop()
        mock.timers.tick(450)
        await new Promise<void>((done) => setImmediate(done))
        for (const method of [ledger, simulate, send, seen]) method.mock.restore()
      }
    },
  )

test("a coin's trades aren't taken for somebody's long or short on a network called market", async () => {
  const coin = await (await app.request('/market/trades/native')).json()
  assert.notDeepEqual(coin, { error: 'shape' })
  for (const network of ['testnet', 'mainnet'])
    assert.equal((await app.request(`/${network}/trades/native`)).status, 400)
})

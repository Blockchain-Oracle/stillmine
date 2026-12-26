/** Asking a wallet on another network for dollars: what it's asked, in which order, and every way it can go wrong. */
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import type { Answer } from '../server/index.ts'
import { addressIn, type Bringing, bringHere, OtherError, type OtherWallet } from './bring.ts'
import type { Announced } from './coming.ts'

const OWNER = 'GCSSSSENYB5B25I3SFRXRNFCSF3QR4WIT6WOX5HFWY5LKDXFM5SG2LQS'
const BY = '0x40FA4BcD07e1FB3E9E112B04E4677390c97ac410'
const ARC = 5_042_002
const HASH = `0x${'ab'.repeat(32)}`

const { fetch } = globalThis
afterEach(() => {
  globalThis.fetch = fetch
})
/** What the bridge may already take, as every node there says. */
const lets = (how: () => bigint) => {
  globalThis.fetch = (async (_, p) => {
    const { method, params } = JSON.parse(String(p?.body)) as { method: string; params: [{ data?: string }] }
    const allowance = method === 'eth_call' && params[0].data?.startsWith('0xdd62ed3e')
    return new Response(JSON.stringify({ result: `0x${(allowance ? how() : 9n).toString(16)}` }))
  }) as typeof globalThis.fetch
}

interface Acts {
  on?: number
  shows?: string
  stays?: boolean
  send?: () => Promise<unknown>
}
/** A wallet, and everything it was asked. */
function theirs({ on = ARC, shows = BY, stays, send = async () => HASH }: Acts = {}) {
  const asked: string[] = []
  const wallet: OtherWallet = {
    async request({ method, params = [] }) {
      if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [shows.toLowerCase()]
      if (method === 'eth_chainId') return `0x${on.toString(16)}`
      const [p] = params as [{ chainId?: string; data?: string }]
      asked.push(method === 'eth_sendTransaction' ? (p.data ?? '').slice(0, 10) : method)
      if (method !== 'eth_sendTransaction') {
        if (!stays) on = Number(p.chainId)
        return null
      }
      return send()
    },
  }
  return { wallet, asked }
}
const [ALLOW, SEND] = ['0x095ea7b3', '0x779b432d']

const said: Announced[] = []
const brings = (wallet: OtherWallet, more: { answer?: Answer; signal?: AbortSignal } = {}) => {
  const steps: Bringing[] = []
  said.length = 0
  const end = bringHere({
    ...{ network: 'testnet', wallet, from: 'arc', way: { quick: false, most: 0n }, signal: more.signal },
    say: { id: '0'.repeat(32), owner: OWNER, guard: 'C1', from: 'arc', by: BY, units: '2000000' },
    announce: async (p) => {
      said.push(p)
      return more.answer ?? { ok: true }
    },
    on: (s) => void steps.push(s),
  })
  return { steps, end }
}
const why = (is: OtherError['why']) => (e: unknown) => e instanceof OtherError && e.why === is

test('it’s asked to allow it, then to send it, and our server knows before the second one', async () => {
  let may = 0n
  lets(() => may)
  const { wallet, asked } = theirs({
    send: async () => {
      // Nothing was announced for the first yes: that one moves nothing.
      assert.equal(said.length, asked.length - 1)
      may = 2_000_000n
      return HASH.toUpperCase().replace('0X', '0x')
    },
  })
  const { steps, end } = brings(wallet)
  assert.equal(await end, HASH)
  assert.deepEqual(asked, [ALLOW, SEND])
  assert.deepEqual(steps, ['moving', 'allowing', 'allowed', 'sending'])
})
test('what was allowed before isn’t asked for again', async () => {
  lets(() => 2_000_000n)
  const { wallet, asked } = theirs()
  await brings(wallet).end
  assert.deepEqual(asked, [SEND])
})
test('it’s put on the right network first, and nothing is asked while it stays on another', async () => {
  lets(() => 2_000_000n)
  const good = theirs({ on: 1 })
  await brings(good.wallet).end
  assert.deepEqual(good.asked, ['wallet_switchEthereumChain', SEND])
  const bad = theirs({ on: 1, stays: true })
  await assert.rejects(brings(bad.wallet).end, why('elsewhere'))
  assert.ok(!bad.asked.includes(SEND))
})
test('another address than the one on our page is never asked', async () => {
  lets(() => 2_000_000n)
  const { wallet, asked } = theirs({ shows: '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359' })
  await assert.rejects(brings(wallet).end, why('changed'))
  assert.deepEqual(asked, [])
})
test('without our server’s word that it will look after it, the money isn’t asked for', async () => {
  lets(() => 2_000_000n)
  const { wallet, asked } = theirs()
  const answer: Answer = { ok: false, reason: { code: 'limit' } }
  await assert.rejects(brings(wallet, { answer }).end, why('limit'))
  await assert.rejects(brings(wallet, { answer: { ok: false, reason: { code: 'busy' } } }).end, why('server'))
  assert.deepEqual(asked, [])
})
test('a no is a no, wherever a wallet puts its number', async () => {
  lets(() => 2_000_000n)
  for (const no of [{ code: 4001 }, { code: -32603, data: { originalError: { code: 4001 } } }]) {
    const { wallet } = theirs({ send: () => Promise.reject(no) })
    await assert.rejects(brings(wallet).end, why('no'))
  }
  const open = theirs({ send: () => Promise.reject({ code: -32002 }) })
  await assert.rejects(brings(open.wallet).end, why('asking'))
})
test('what isn’t a record is never taken for one', async () => {
  lets(() => 2_000_000n)
  for (const bad of [undefined, '0x', `${HASH}00`, { hash: HASH }]) {
    const { wallet } = theirs({ send: async () => bad })
    // It was asked to send. Whether it did, only its network knows.
    await assert.rejects(brings(wallet).end, why('unsure'))
  }
})
test('too little for that network’s own fee is said as that', async () => {
  lets(() => 2_000_000n)
  const poor = { code: -32603, data: { code: -32000, message: 'insufficient funds for gas * price + value' } }
  await assert.rejects(brings(theirs({ send: () => Promise.reject(poor) }).wallet).end, why('fuel'))
})
test('switched to another network while it waited, it’s put back before the money is asked for', async () => {
  let may = 0n
  lets(() => may)
  const it = theirs({
    send: async () => {
      if (may) return HASH
      may = 2_000_000n
      await it.wallet.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x1' }] })
      return HASH
    },
  })
  assert.equal(await brings(it.wallet).end, HASH)
  assert.deepEqual(it.asked, [ALLOW, 'wallet_switchEthereumChain', 'wallet_switchEthereumChain', SEND])
})
test('stopped in between, the second yes is never asked for', async () => {
  let may = 0n
  lets(() => may)
  const stop = new AbortController()
  const { wallet, asked } = theirs({
    send: async () => {
      stop.abort()
      may = 2_000_000n
      return HASH
    },
  })
  await assert.rejects(brings(wallet, { signal: stop.signal }).end)
  assert.deepEqual(asked, [ALLOW])
})
test('an address that isn’t one is no address', async () => {
  assert.equal(await addressIn(theirs().wallet), BY)
  await assert.rejects(addressIn(theirs({ shows: OWNER }).wallet), why('other'))
})

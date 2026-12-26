/** What sites can ask, and who hears what. Chrome is a small stand-in here. The rest is what ships. */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { AtOnce, ToBackground, ToPage } from './talk.ts'

type Told = [tab: number, m: ToPage]
/** The pages that are still open, and what they were told. */
let pages: Set<string>
let told: Told[]
let opened: object[]
let raised: number
/** What Chrome says when it's asked for a window. */
let refuses: (at: { left?: number }) => boolean
let windowOpen: boolean
/** Pages the browser has put away: they say nothing, and don't fail either. */
let frozen: Set<string>

const listeners = new Set<(c: object) => void>()
const area = () => {
  let all: Record<string, unknown> = {}
  return {
    get: async (k: string) => structuredClone(k in all ? { [k]: all[k] } : {}),
    set: async (x: object) => {
      all = { ...all, ...structuredClone(x) }
      if ('raised' in x) raised++
      for (const f of listeners) f(x)
    },
    clear: () => {
      all = {}
    },
    onChanged: { addListener: () => undefined, removeListener: () => undefined },
  }
}
const [local, session] = [area(), area()]
Object.assign(globalThis, {
  chrome: {
    storage: {
      ...{ local, session },
      onChanged: {
        addListener: (f: (c: object) => void) => listeners.add(f),
        removeListener: (f: (c: object) => void) => listeners.delete(f),
      },
    },
    runtime: { getURL: (at: string) => `chrome-extension://us${at}` },
    tabs: {
      sendMessage: async (tab: number, m: ToPage, { documentId = 'now' } = {}) => {
        if (frozen.has(documentId)) return new Promise(() => undefined)
        if (!pages.has(documentId)) throw new Error('Receiving end does not exist.')
        if (m.kind === 'answer') told.push([tab, m])
        return true
      },
    },
    windows: {
      get: async () => ({ left: 0, top: 900, width: 1200 }),
      create: async (at: { left?: number }) => {
        if (refuses(at)) throw new Error('Invalid value for bounds.')
        opened.push(at)
        windowOpen = true
        return { id: 7 }
      },
      update: async () => {
        if (!windowOpen) throw new Error('No window with id')
        return {}
      },
    },
  },
})
const { closed, hear } = await import('./hear.ts')
const { ALL, change, isOpen, leaves, MOST, now, tidy } = await import('./kept.ts')
const { sitesHere } = await import('./near.ts')

/** What the wallets of this browser have signed. Missing: it can't be read. */
let given: { site: string; ask: number }[] | undefined
/** How long it takes to read that. */
let reads = 0
const signed = async () => {
  const is = given && [...given]
  if (reads) await new Promise((r) => setTimeout(r, reads))
  return is
}
const near = sitesHere(signed)

const SHOP = 'https://shop.example'
const TESTNET = 'Test SDF Network ; September 2015'
let count = 0
const asks = (more: Partial<ToBackground> = {}, origin = SHOP): Promise<AtOnce> => {
  const from = { origin, frameId: 0, documentId: 'page', tab: { id: 1, windowId: 2 } }
  const m = { kind: 'ask', id: `q${++count}`, call: 'signTransaction', text: 'AAAA', touched: true, ...more }
  return hear(m as ToBackground, from as unknown as chrome.runtime.MessageSender)
}
const codeOf = (a: AtOnce) => ('is' in a && typeof a.is.error === 'object' ? a.is.error.code : undefined)
const heard = () => told.map(([, m]) => m.kind === 'answer' && m.is)
const codes = () => heard().map((is) => is && typeof is.error === 'object' && is.error.code)
/** They've said yes to seeing this address. */
const connect = async () => {
  await asks({ call: 'getAddress' })
  const [w] = (await now()).waiting
  await near.meet('testnet', w?.site ?? '', 'GA')
  assert.equal(await near.decide('testnet', w?.site ?? '', true), true)
  told = []
  return w?.site ?? ''
}

beforeEach(() => {
  ;[pages, told, opened, raised, windowOpen] = [new Set(['page']), [], [], 0, false]
  refuses = () => false
  ;[frozen, given, reads] = [new Set(), [], 0]
  local.clear()
  session.clear()
})

test('a site that nobody connected learns nothing about the wallet, and opens nothing by itself', async () => {
  assert.equal(codeOf(await asks({ call: 'getNetwork' })), -3)
  assert.equal(codeOf(await asks({ call: 'getAddress', touched: false })), -3)
  assert.equal(opened.length, 0)
  await connect()
  assert.deepEqual(await asks({ call: 'getNetwork' }), {
    is: { network: 'TESTNET', networkPassphrase: TESTNET },
  })
  assert.deepEqual(await asks({ call: 'getAddress' }), { is: { address: 'GA' } })
})

test('what doesn’t have the right shape is never written down', async () => {
  const big = 'A'.repeat(200_001)
  const bad: unknown[] = [
    ...[{ text: big }, { text: { a: big } }, { text: ['AAAA'] }, { text: '"\u2028' }, { text: '' }],
    ...[{ id: big }, { id: 5 }, { options: { address: big } }, { options: { address: { big } } }],
    ...[{ options: 'x' }, { options: { networkPassphrase: 5 } }, { call: 'constructor' }, { touched: 'yes' }],
  ]
  for (const m of bad) assert.equal(codeOf(await asks(m as ToBackground)), -3, JSON.stringify(m).slice(0, 60))
  assert.deepEqual((await now()).waiting, [])
})

test('one site can’t use up the room of the others, and all of them together have an end', async () => {
  for (let i = 0; i < MOST; i++) assert.ok('waits' in (await asks()))
  assert.equal(codeOf(await asks()), -3)
  assert.ok('waits' in (await asks({}, 'https://other.example')))
  for (let i = 0; (await now()).waiting.length < ALL; i++) await asks({}, `https://s${i}.example`)
  assert.equal(codeOf(await asks({}, 'https://last.example')), -3)
})

test('a place that’s off the screen is tried again without one, and a window that never came leaves nothing behind', async () => {
  refuses = (at) => at.left !== undefined
  assert.ok('waits' in (await asks()))
  assert.equal(opened.length, 1)
  session.clear()
  windowOpen = false
  refuses = () => true
  await assert.rejects(asks())
  assert.deepEqual((await now()).waiting, [])
})

test('a site that brings the window to the front says so first', async () => {
  await asks()
  assert.equal(raised, 0)
  await asks()
  assert.equal(raised, 1)
  assert.equal(opened.length, 1)
})

test('closing the window is a no to everything that isn’t signed', async () => {
  const site = await connect()
  await asks()
  await asks()
  const [one, two] = (await now()).waiting
  given = [{ site, ask: one?.ask ?? 0 }]
  await closed(7, signed)
  assert.equal(heard().length, 1)
  assert.deepEqual(
    (await now()).waiting.map((w) => w.ask),
    [one?.ask],
  )
  // Whoever signed the first one may send it. For the second, somebody has said no.
  assert.equal(await near.waits(site, one?.ask ?? 0), true)
  assert.equal(await near.waits(site, two?.ask ?? 0), false)
})

test('signing at the same moment as a no, however it’s given, never ends in a no and a payment', async () => {
  const sends = { options: { submit: true } }
  const noes = {
    closed: () => closed(7, signed),
    refused: (site: string, ask: number) => near.answer('testnet', site, ask, { no: 'refused' }),
    disconnected: (site: string) => near.end('testnet', site),
  }
  reads = 2
  for (const [how, no] of Object.entries(noes))
    for (const pause of [0, 1, 2, 3, 5]) {
      const site = await connect()
      windowOpen = false
      await asks(sends)
      const ask = (await now()).waiting[0]?.ask ?? 0
      const signs = async () => {
        await new Promise((r) => setTimeout(r, pause))
        given?.push({ site, ask })
        return near.waits(site, ask)
      }
      const [sent] = await Promise.all([signs(), no(site, ask)])
      if (sent) assert.ok(!codes().includes(-4), `${how}, signed after ${pause} ms`)
      else assert.equal(codes().length, 1, `${how}, signed after ${pause} ms`)
      session.clear()
      local.clear()
    }
})

test('a site that’s disconnected while its payment is on its way hears that it has to look', async () => {
  const site = await connect()
  await asks({ options: { submit: true } })
  await asks({ options: { submit: true } })
  given = [{ site, ask: (await now()).waiting[0]?.ask ?? 0 }]
  await near.end('testnet', site)
  assert.deepEqual(codes(), [-1, -4])
  assert.deepEqual((await now()).waiting, [])
})

test('what can’t be looked up is never called a no, if it could cost money', async () => {
  await connect()
  await asks({ options: { submit: true } })
  await asks()
  given = undefined
  await closed(7, signed)
  assert.deepEqual(codes(), [-1, -4])
})

test('nothing is sent for a page that’s gone or put away', async () => {
  const site = await connect()
  await asks({ options: { submit: true } })
  const ask = (await now()).waiting[0]?.ask ?? 0
  assert.equal(await near.waits(site, ask), true)
  frozen = new Set(['page'])
  assert.equal(await near.waits(site, ask), false)
  ;[frozen, pages] = [new Set(), new Set()]
  assert.equal(await near.waits(site, ask), false)
})

test('a yes that was given just in time still gets there', async () => {
  const site = await connect()
  await asks()
  const [w] = (await now()).waiting
  await change((n) => ({ ...n, waiting: n.waiting.map((x) => ({ ...x, until: Date.now() - 30_000 })) }))
  assert.ok((await now()).waiting.every((x) => !isOpen(x)))
  assert.equal(await near.answer('testnet', site, w?.ask ?? 0, { landed: true, envelope: 'BBBB' }), true)
  assert.deepEqual(heard(), [{ signedTxXdr: 'BBBB', signerAddress: 'GA' }])
  await asks()
  await change((n) => ({ ...n, waiting: n.waiting.map((x) => ({ ...x, until: Date.now() - 70_000 })) }))
  assert.deepEqual((await now()).waiting, [])
})

test('the window only closes itself while nobody asks, and the next one gets a new window', async () => {
  await asks()
  assert.equal(await leaves(), false)
  pages.clear()
  await tidy()
  assert.equal(await leaves(), true)
  // Asked while the old window was still closing: that isn't a no to this one.
  pages.add('page')
  await asks()
  await closed(6, signed)
  assert.equal(opened.length, 2)
  assert.equal((await now()).waiting.length, 1)
  assert.deepEqual(told, [])
})

test('a page that the browser froze is gone, and one that’s only busy isn’t', async () => {
  await asks()
  // Busy: whatever is asked in that tab, nothing answers.
  frozen = new Set(['page', 'now'])
  await tidy()
  assert.equal((await now()).waiting.length, 1)
  // Frozen: there's another page in its tab, and none of our scripts in it.
  frozen = new Set(['page'])
  await tidy()
  assert.equal((await now()).waiting.length, 0)
})

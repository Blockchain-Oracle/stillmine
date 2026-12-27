/** Sites in the same browser, next to the ones our server holds the line to. Nothing here asks Stellar. */
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import type { NetworkId } from '../config/index.ts'
import type { Passkeys } from '../keys/passkey.ts'
import type { AtSite, Nearby, OurServer, SiteAsk } from '../server/index.ts'
import { createWallet, type Kept, type Saved, walletId } from './index.ts'

const saved = (owner: string): Saved => ({
  ...{ network: 'testnet', owner, guard: `C${owner}`, name: owner, passkey: owner, key: owner },
})
const [A, B] = [saved('A'), saved('B')]
const SHOP = 'near-shop'
const who = { name: '', says: 'shop.example', real: 'shop.example' }
const wants = (id: number): SiteAsk => ({ id, envelope: '', sends: false, until: 0 })
after(() => setTimeout(() => process.exit(), 50))

/** Our server never answers, or says what it's told. The browser answers like ours does: at once with news, or not at all. */
async function device(first: Kept, far?: AtSite<SiteAsk>) {
  let on = first
  const nobody = new Proxy({}, { get: () => async () => undefined })
  const at = new Map<string, { seen: number; is: AtSite<SiteAsk> }>()
  const met: [NetworkId, string, string][] = []
  const asked: string[] = []
  const wake = new Set<() => void>()
  const nearby: Nearby = {
    async meet(network, site, owner) {
      met.push([network, site, owner])
    },
    async look(_, ids) {
      asked.push(...ids.map((i) => i.id))
      for (;;) {
        const all = ids.map(({ id }) => ({ id, ...(at.get(id) ?? { seen: 0, is: { at: 'gone' } as const }) }))
        if (all.some((s, i) => s.seen !== ids[i]?.seen))
          return all.map(({ id, seen, is }) => ({ ...is, id, seen }))
        await new Promise<void>((r) => wake.add(r))
      }
    },
    decide: async () => true,
    answer: async () => true,
    end: async () => undefined,
  }
  const sites = {
    look: async (_: NetworkId, ids: { id: string }[]) => {
      if (!far) throw new Error('silent')
      if (ids.some((i) => i.id.startsWith('near-'))) throw new Error('our server heard of a near site')
      await new Promise((r) => setTimeout(r, 5))
      return ids.map(({ id }) => ({ ...far, id, seen: 1 }))
    },
  }
  const w = createWallet({
    keep: {
      read: async () => structuredClone(on),
      write: async (k) => {
        on = structuredClone(k)
      },
    },
    store: { all: async () => [], save: async () => undefined },
    ...{ passkeys: nobody as Passkeys, base: 'http://localhost:1', nearby },
    server: new Proxy({ sites } as object, {
      get: (o, k) => (k === 'sites' ? sites : ((o as never)[k] ?? (async () => undefined))),
    }) as OurServer,
  })
  await w.start()
  return {
    ...{ w, met, asked, kept: () => on },
    says(id: string, is: AtSite<SiteAsk>) {
      at.set(id, { is, seen: (at.get(id)?.seen ?? 0) + 1 })
      for (const f of wake) f()
      wake.clear()
    },
  }
}
const until = async (yes: () => unknown) => {
  for (let i = 0; i < 200; i++) {
    if (yes()) return
    await new Promise((r) => setTimeout(r, 5))
  }
  assert.fail(`Never: ${yes}`)
}
const open = (sites?: Record<string, string[]>): Kept => ({
  ...{ wallets: [A, B], current: walletId(A), used: Date.now() },
  ...(sites && { sites }),
})

test('a site that’s connected already and asks again is seen, though nothing about it is new', async () => {
  const d = await device(open({ [walletId(A)]: [SHOP] }))
  d.says(SHOP, { at: 'here', who, owner: 'A', asks: [wants(1)] })
  const here = () => d.w.get().sites?.all?.find((s) => s.id === SHOP)?.at === 'here'
  await until(here)
  await d.w.meetSite(SHOP)
  await until(here)
  assert.deepEqual(d.met, [['testnet', SHOP, 'A']])
})

test('a site in the browser is heard while our server says nothing', async () => {
  const d = await device(open({ [walletId(A)]: ['far', SHOP] }))
  d.says(SHOP, { at: 'here', who, owner: 'A', asks: [] })
  await until(() => d.w.get().sites?.all?.some((s) => s.id === SHOP) && d.w.get().sites?.silent)
  // Nobody knows about the other one yet, and that isn't the same as gone.
  assert.deepEqual(d.w.get().sites?.unheard, ['far'])
  assert.deepEqual(d.kept().sites?.[walletId(A)], ['far', SHOP])
})

test('our server is never told about a site in the browser, and each side keeps what the other said', async () => {
  const d = await device(open({ [walletId(A)]: ['far', SHOP] }), { at: 'here', who, owner: 'A', asks: [] })
  d.says(SHOP, { at: 'here', who, owner: 'A', asks: [] })
  await until(() => d.w.get().sites?.all?.length === 2)
  d.says(SHOP, { at: 'here', who, owner: 'A', asks: [wants(7)] })
  await until(() => d.w.get().sites?.all?.some((s) => s.at === 'here' && s.asks.length))
  assert.equal(d.w.get().sites?.all?.length, 2)
  assert.equal(d.w.get().sites?.silent, undefined)
  assert.ok(!d.asked.includes('far'))
})

test('a site that’s shown another wallet instead belongs to that one only', async () => {
  const d = await device(open())
  d.says(SHOP, { at: 'asks', who })
  await d.w.meetSite(SHOP)
  await d.w.pick(B)
  await d.w.meetSite(SHOP)
  assert.deepEqual(
    d.met.map(([, , owner]) => owner),
    ['A', 'B'],
  )
  assert.deepEqual(d.kept().sites?.[walletId(B)], [SHOP])
  assert.ok(!d.kept().sites?.[walletId(A)]?.length)
})

test('a wallet that a site asked for is only shown in this window', async () => {
  const d = await device(open())
  await d.w.pick(B, { once: true })
  assert.equal(d.w.get().wallet?.owner, 'B')
  assert.equal(d.kept().current, walletId(A))
  await d.w.pick(B)
  assert.equal(d.kept().current, walletId(B))
})

test('a site that ends its connection to one wallet isn’t listed under another', async () => {
  const d = await device(open({ [walletId(A)]: [SHOP] }))
  d.says(SHOP, { at: 'here', who, owner: 'A', asks: [] })
  await until(() => d.w.get().sites?.all?.some((s) => s.at === 'here'))
  d.says(SHOP, { at: 'gone', who })
  await until(() => d.w.get().sites?.all?.some((s) => s.at === 'gone') && !d.kept().sites?.[walletId(A)])
  await d.w.pick(B)
  await until(() => d.w.get().sites?.all)
  assert.deepEqual(d.w.get().sites?.all, [])
  await d.w.pick(A)
  await until(() => d.w.get().sites?.all?.some((s) => s.id === SHOP))
})

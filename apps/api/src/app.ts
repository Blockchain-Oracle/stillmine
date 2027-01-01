import { createHash } from 'node:crypto'
import { upgradeWebSocket } from '@hono/node-server'
import type { Announced } from '@stillmine/core/across/coming'
import { accountOf, isAddress, isContract } from '@stillmine/core/address'
import type { PairedCode } from '@stillmine/core/change'
import { API, NETWORKS, type NetworkId, TIME } from '@stillmine/core/config'
import { WALLET } from '@stillmine/core/config/links'
import type { ByLink, Job, Onward, Way } from '@stillmine/core/flow'
import { COIN_LINK } from '@stillmine/core/market'
import { STEPS, type Step } from '@stillmine/core/market/facts'
import { readAccount } from '@stillmine/core/read'
import { type History, type Home, readHistory, readHome, readMoney } from '@stillmine/core/read/home'
import { readMoves } from '@stillmine/core/read/moves'
import { readWorth, realCoin, remembered, SPANS, type Span } from '@stillmine/core/read/price'
import { ROUND_LINK } from '@stillmine/core/rounds/check'
import type { ChangePapers } from '@stillmine/core/server'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { routePath } from 'hono/route'
import { bountyOf } from './bounty.ts'
import { MOST_MIDDLE, safeIn } from './carry/allowed.ts'
import { reportOf } from './carry/jobs.ts'
import { leftovers } from './carry/leftover.ts'
import { often, placesOf, shares } from './limits.ts'
import { sharedLinks, sharedRounds } from './links/index.ts'
import { live } from './live.ts'
import { glance } from './market/glance.ts'
import {
  candlesOf,
  factsOf,
  isLive,
  listAge,
  listed,
  listedAt,
  listedLine,
  listedLogo,
  oursAge,
  roundsAge,
  theList,
  theWays,
  tradesAge,
  tradesOf,
} from './market/read.ts'
import { Messages, phoneFrom, waitsFrom } from './messages/index.ts'
import { bells } from './messages/store.ts'
import { publicKey } from './messages/web.ts'
import { type Served, serveNetwork } from './network.ts'
import { Pairs } from './pairs.ts'
import { peopleDoors } from './people/doors.ts'
import { keepPeople } from './people/index.ts'
import { letIn, recordPermissions } from './permissions.ts'
import { bringFrom, Phones, taskFrom } from './phone/index.ts'
import { keepPrices, lineOf, pricesOf, quotes } from './prices.ts'
import {
  gather,
  isListed,
  knownAddress,
  knownNear,
  listedApps,
  listedCoins,
  logo,
  pictures,
  rates,
  trouble,
  WARM,
  walletLogo,
} from './public.ts'
import { roundDoors } from './rounds/doors.ts'
import { type RoomLine, roundRooms } from './rounds/rooms.ts'
import { PHONES, phonesOn, settings } from './settings.ts'
import { answerFrom, Sites, wanted } from './sites/index.ts'
import { siteLogo } from './sites/logo.ts'
import { jobs, papers, perVisitor, wallets } from './store.ts'
import { tradeDoors } from './trades/doors.ts'
import { tradeNews } from './trades/news.ts'
import { keepTraded, traded } from './trading.ts'

/** The website and the extension. A phone app sends no origin, so it isn't affected. */
const LOCAL = 'http://localhost:5180,chrome-extension://nbkeldmmoioljpbelimaohigkcebomcb'
/** The wallet's own address is always one of them, so nobody can forget it in a setting. */
const ORIGINS = [...(process.env.ORIGINS ?? LOCAL).split(','), WALLET]

const pairs = new Pairs()
export const app = new Hono()

app.use(cors({ origin: ORIGINS, maxAge: 86_400 }))
app.use(async (c, next) => {
  await next()
  // This address shares its parent with the wallet, so a browser would let it ask for the wallet's passkey. It never may.
  c.header('Permissions-Policy', 'publickey-credentials-get=(), publickey-credentials-create=()')
  // Nothing here is a page. A stranger's drawing opened by itself would be one, under our name.
  c.header(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; sandbox",
  )
  c.header('X-Content-Type-Options', 'nosniff')
})
app.onError((e, c) => {
  // Which question, never whose: a path holds somebody's address.
  console.error(JSON.stringify({ at: 'error', path: routePath(c, -1), message: e.message }))
  return c.json({ error: 'server' }, 500)
})

// Both networks, open or not: a permission can live for half a year, so the sooner this starts the better.
for (const network of Object.values(NETWORKS)) void recordPermissions(network)

gather(() => {
  for (const coin of WARM) void lineOf('mainnet', coin, '1Y').catch(() => undefined)
  keepPrices()
  keepTraded()
})

const messages = new Messages()
live.each((m) => messages.hear(m))
roundRooms.each((network, h, who) => messages.paid(network, h, who))
tradeNews.each((m) => messages.trade(m))
const served = new Map<NetworkId, Served>(settings.map((s) => [s.network, serveNetwork(s, messages)]))

const phones = new Phones(served)
const sites = new Sites((s, name, left) =>
  messages.asks({ network: s.network, owner: s.owner, site: s.id, name, left }),
)
phones.resume()
sites.resume()

/** Which networks we can carry actions on right now. The wallet says so before anyone presses anything. */
app.get('/health', (c) =>
  c.json({
    ok: true,
    commit: process.env.SOURCE_COMMIT ?? 'local',
    networks: Object.fromEntries([...served].map(([id, s]) => [id, s.ready])),
    // Networks where our own XLM is running out.
    low: [...served].flatMap(([id, s]) => (s.keeper.short ? [id] : [])),
    messages: messages.kinds,
    // Seconds since the list of prices was made. Every minute, when all is well.
    market: listAge(),
    // The same for our own market on Testnet, where we look after one.
    pools: oursAge(),
    // And for our part in Up or Down: the same money on both sides, and everybody's paid.
    rounds: roundsAge(),
    // And for how trades end, and what has to be pressed.
    trades: tradesAge(),
  }),
)

/** Said here, because what the middleware throws would be answered as a fault of ours. */
const upTo = (maxSize: number) => bodyLimit({ maxSize, onError: (c) => c.json({ error: 'large' }, 413) })
/** The largest thing we take: a new wallet's protection, with a safe for each of its keys. */
const body = upTo(200_000)
const json = async <T>(c: Context): Promise<Partial<T>> => (await c.req.json().catch(() => null)) ?? {}
const text = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max
const texts = (v: unknown, count: number, max: number): v is string[] =>
  Array.isArray(v) && v.length <= count && v.every((x) => text(x, max))
const on = (c: Context) => served.get(c.req.param('network') as NetworkId)
/** Whatever stands in front of a live server says where someone is. If it doesn't, they all share one place. */
const cameFrom = (c: Context): string[] => {
  const ip = c.req.header('x-real-ip')
  return ip ? placesOf(ip) : process.env.NODE_ENV === 'production' ? ['nowhere'] : []
}
/** Enough to count someone's new wallets, never enough to say who they are. */
const visitor = (c: Context) => {
  const places = cameFrom(c)
  return (places.length ? places : ['local']).map((place) =>
    createHash('sha256').update(`${settings[0]?.secret} ${place}`).digest('hex').slice(0, 16),
  )
}
/** What costs us a question to Stellar or to somebody else, for every one we're asked. */
app.use('/:network/actions', often(120, cameFrom))
app.use('/:network/actions/*', often(600, cameFrom))
app.use('/:network/wallets', often(20, cameFrom))
app.use('/:network/coins', often(30, cameFrom))
app.use('/:network/permissions/*', often(60, cameFrom))
app.use('/:network/pairs/*', often(300, cameFrom))
app.use('/:network/safes/*', often(120, cameFrom))
app.use('/:network/renewals/*', often(120, cameFrom))
app.use('/proof', often(20, cameFrom))
app.use('/:network/home/*', often(240, cameFrom))
app.use('/:network/money/*', often(240, cameFrom))
app.use('/:network/history/*', often(240, cameFrom))
app.use('/:network/moves/*', often(60, cameFrom))
app.use('/:network/collectibles/*', often(300, cameFrom))
app.use('/:network/picture/*', often(600, cameFrom))
app.use('/:network/logo/*', often(600, cameFrom))
app.use('/market/*', often(600, cameFrom))
app.use('/ways', often(60, cameFrom))
app.use('/wallet-logo/*', often(120, cameFrom))
app.use('/site-logo/*', often(300, cameFrom))
app.use('/:network/chart', often(300, cameFrom))
app.use('/:network/worth', often(300, cameFrom))
app.use('/:network/changes', often(60, cameFrom))
app.use('/:network/lock', often(60, cameFrom))
app.use('/:network/allow', often(60, cameFrom))
app.use('/:network/test-money', often(60, cameFrom))
app.use('/:network/across', often(30, cameFrom))
app.use('/:network/across/*', often(240, cameFrom))
app.use('/:network/coming/*', often(240, cameFrom))
app.use('/:network/phones', often(20, cameFrom))
app.use('/:network/phone', often(240, cameFrom))
app.use('/:network/phone/*', often(60, cameFrom))
app.use('/:network/sites', often(120, cameFrom))
app.use('/:network/site/*', often(60, cameFrom))
app.use('/trip/*', often(60, cameFrom))
app.use('/messages', often(30, cameFrom))
/** Every one asks Stellar about up to fifty things. */
const finds = often(20, cameFrom)
const NOT_HERE = { type: 'refused', public: false, reason: { code: 'busy' } } as const

app.post('/:network/actions', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json(NOT_HERE, 503)
  const j = await json<Job>(c)
  if (!text(j.id, 32) || !text(j.call, 100_000) || !texts(j.approvals, 2, 30_000) || !j.proof)
    return c.json({ error: 'shape' }, 400)
  if ((j.onward && !isOnward(j.onward)) || (j.link && !isLink(j.link))) return c.json({ error: 'shape' }, 400)
  return c.json(await s.jobs.take({ ...(j as Job), network: c.req.param('network') as NetworkId }))
})
const isOnward = (o: Partial<Onward>): o is Onward =>
  text(o.helper, 56) &&
  text(o.coin, 70) &&
  text(o.amount, 20) &&
  text(o.to, 69) &&
  text(o.word, 32) &&
  o.word.length === 32 &&
  Number.isSafeInteger(o.from) &&
  !!o.papers &&
  Object.values(o.papers).length <= 4 &&
  Object.values(o.papers).every((p) => texts(p, 60, 90)) &&
  (o.memo === undefined || (['id', 'text', 'hash'].includes(o.memo.kind) && text(o.memo.value, 64)))
const isLink = (l: Partial<ByLink>): l is ByLink =>
  text(l.helper, 56) &&
  text(l.coin, 70) &&
  text(l.amount, 20) &&
  Number.isSafeInteger(l.until) &&
  Number.isSafeInteger(l.from) &&
  !!l.papers &&
  Object.values(l.papers).length <= 2 &&
  Object.values(l.papers).every((p) => texts(p, 10, 90))
/** For money an exchange wouldn't take: try once more, or give it back. */
app.post('/:network/actions/:id/way', body, async (c) => {
  const { way, word } = await json<{ way: Way; word: string }>(c)
  if ((way !== 'finish' && way !== 'back') || !text(word, 32)) return c.json({ error: 'shape' }, 400)
  const chosen = on(c)?.jobs.choose(c.req.param('id'), word, way)
  return chosen ? c.json({ ok: true }) : c.json({ error: 'unknown' }, 404)
})
app.get('/:network/actions/:id', (c) => {
  const r = jobs.get(c.req.param('network') as NetworkId, c.req.param('id'))
  return r ? c.json(reportOf(r)) : c.json({ error: 'unknown' }, 404)
})
app.post('/:network/wallets', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json({ ok: false, reason: { code: 'busy' } }, 503)
  const { owner, first } = await json<{ owner: string; first: string }>(c)
  if (!text(owner, 56) || !text(first, 64)) return c.json({ error: 'shape' }, 400)
  return c.json(await s.wallets.open({ owner, first, visitor: visitor(c) }))
})
app.get('/:network/permissions/:address', (c) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  const address = c.req.param('address')
  if (!network || !isAddress(address)) return c.json({ error: 'address' }, 400)
  return c.json(letIn(network.id, address))
})
app.post('/:network/allow', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json({ ok: false, reason: { code: 'busy' } }, 503)
  const { guard, allow } = await json<{ guard: string; allow: string }>(c)
  if (!text(guard, 56) || !text(allow, 60_000)) return c.json({ error: 'shape' }, 400)
  return c.json(await s.wallets.allow({ guard, allow }))
})
app.post('/:network/tidy', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json({ ok: false, reason: { code: 'busy' } }, 503)
  const { guard, tidy } = await json<{ guard: string; tidy: string }>(c)
  if (!text(guard, 56) || !text(tidy, 60_000)) return c.json({ error: 'shape' }, 400)
  return c.json(await s.wallets.tidy({ guard, tidy }))
})
app.post('/:network/lock', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json({ ok: false, reason: { code: 'busy' } }, 503)
  const { guard, lock, renewals } = await json<{ guard: string; lock: string; renewals: string[] }>(c)
  if (!text(guard, 56) || !text(lock, 20_000) || !texts(renewals, 4, 20_000))
    return c.json({ error: 'shape' }, 400)
  return c.json(await s.wallets.lock({ guard, lock, renewals }))
})
/** The most papers a change can have: a way in, its spare, its steps, an end and four renewals. */
app.post('/:network/changes', upTo(600_000), async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json({ ok: false, reason: { code: 'busy' } }, 503)
  const p = await json<ChangePapers>(c)
  const maybe = (v: unknown) => v === undefined || text(v, 20_000)
  if (
    !text(p.guard, 56) ||
    !text(p.closing, 20_000) ||
    !maybe(p.opening) ||
    !maybe(p.spare) ||
    !texts(p.middle, MOST_MIDDLE, 20_000) ||
    !texts(p.renewals, 4, 20_000)
  )
    return c.json({ error: 'shape' }, 400)
  const { guard, opening, spare, middle, closing, renewals } = p
  return c.json(await s.changes.take({ guard, opening, spare, middle, closing, renewals }))
})
app.get('/:network/changes/:id', (c) => {
  const told = on(c)?.changes.told(c.req.param('id'))
  return told ? c.json(told) : c.json({ error: 'unknown' }, 404)
})
/** Only the device that made a change knows its number. */
app.post('/:network/changes/:id/off', (c) => {
  on(c)?.changes.callOff(c.req.param('id'))
  return c.json({ ok: true })
})
app.post('/:network/pairs/:place', body, async (c) => {
  if (!on(c)?.ready) return c.json({ error: 'closed' }, 503)
  const place = c.req.param('place')
  const { key, to, proof, mark, on: device } = await json<PairedCode>(c)
  const fits = [key, to, proof, mark].every((v) => text(v, 8_000) && /^[0-9a-f]+$/.test(v))
  const named = device === undefined || (text(device, 24) && /^[A-Za-z0-9 ]+$/.test(device))
  if (!/^[0-9a-f]{32}$/.test(place) || !fits || !named) return c.json({ error: 'shape' }, 400)
  const code = { key, to, proof, mark, ...(device && { on: device }) } as PairedCode
  const left = pairs.leave(`${c.req.param('network')} ${place}`, code, visitor(c))
  return left === 'full' ? c.json({ error: 'full' }, 429) : c.json({ ok: left }, left ? 200 : 409)
})
app.get('/:network/pairs/:place', (c) => {
  const code = pairs.at(`${c.req.param('network')} ${c.req.param('place')}`)
  return code ? c.json(code) : c.json({ error: 'unknown' }, 404)
})
/** Wallets on phones. The number of a connection is as good as a key to it, so it's never in an address. */
app.get('/:network/phone-apps', (c) => {
  c.header('Cache-Control', 'public, max-age=3600')
  const what = c.req.query('for') === 'other' ? 'other' : 'switch'
  const network = c.req.param('network') as NetworkId
  return c.json(phonesOn(network) && on(c) ? listedApps(network, what) : [])
})
app.post('/:network/phones', body, async (c) => {
  const network = c.req.param('network') as NetworkId
  if (!on(c)?.ready || !phonesOn(network)) return c.json({ error: 'closed' }, 503)
  const what = (await json<{ for: string }>(c)).for === 'other' ? 'other' : 'switch'
  const phone = await phones.start(network, visitor(c), what).catch(() => undefined)
  if (phone === 'full') return c.json({ error: 'full' }, 429)
  return phone ? c.json(phone) : c.json({ error: 'busy' }, 502)
})
const numberOf = (c: Context) => {
  const n = c.req.header('x-phone') ?? ''
  return /^[0-9a-f]{32}$/.test(n) ? n : undefined
}
app.get('/:network/phone', async (c) => {
  const n = numberOf(c)
  if (!on(c) || !n) return c.json({ error: 'shape' }, 400)
  return c.json(await phones.at(c.req.param('network') as NetworkId, n))
})
app.post('/:network/phone/:what', body, async (c) => {
  const n = numberOf(c)
  const what = c.req.param('what')
  if (!on(c)?.ready) return c.json({ error: 'closed' }, 503)
  if (!n) return c.json({ error: 'shape' }, 400)
  if (what === 'switch' || what === 'undo') {
    const task = taskFrom(what, await json(c))
    const took = task ? phones.take(c.req.param('network') as NetworkId, n, task) : 'shape'
    return took === 'ok' ? c.json({ ok: true }) : c.json({ error: took }, took === 'gone' ? 404 : 400)
  }
  if (what === 'bring') {
    const asked = bringFrom(await json(c))
    const took = asked ? phones.bring(c.req.param('network') as NetworkId, n, asked) : 'shape'
    return took === 'ok' ? c.json({ ok: true }) : c.json({ error: took }, took === 'gone' ? 404 : 400)
  }
  if (what === 'again') phones.again(n)
  else if (what === 'stop') phones.stop(n)
  else if (what === 'end') await phones.forget(n)
  else return c.json({ error: 'unknown' }, 404)
  return c.json({ ok: true })
})
/** Other people's sites. The number of one is as good as a key to it too. */
app.post('/:network/sites', body, async (c) => {
  if (!on(c) || !PHONES.project) return c.json({ error: 'closed' }, 503)
  const { owner = '', link = '' } = await json<{ owner: string; link: string }>(c)
  if (!text(owner, 56) || !text(link, 1_000)) return c.json({ error: 'shape' }, 400)
  const network = c.req.param('network') as NetworkId
  const site = await sites.start({ network, visitor: visitor(c), owner, link }).catch(() => undefined)
  if (site === 'full') return c.json({ error: 'full' }, 429)
  if (site === 'old') return c.json({ error: 'old' }, 410)
  if (site === 'shape') return c.json({ error: 'shape' }, 400)
  return site ? c.json(site) : c.json({ error: 'busy' }, 502)
})
app.get('/:network/sites', async (c) => {
  const which = wanted(c.req.header('x-sites'))
  if (!on(c) || !which) return c.json({ error: 'shape' }, 400)
  c.header('Cache-Control', 'no-store')
  return c.json(await sites.look(c.req.param('network') as NetworkId, which, c.req.raw.signal))
})
app.post('/:network/site/:what', body, async (c) => {
  const [id, what] = [c.req.header('x-site') ?? '', c.req.param('what')]
  if (!on(c) || !/^[0-9a-f]{32}$/.test(id)) return c.json({ error: 'shape' }, 400)
  const network = c.req.param('network') as NetworkId
  const told = (r: 'ok' | 'gone') => (r === 'ok' ? c.json({ ok: true }) : c.json({ error: r }, 404))
  if (what === 'yes' || what === 'no') return told(await sites.decide(network, id, what === 'yes'))
  if (what === 'answer') {
    const said = answerFrom(await json(c))
    return said
      ? told(await sites.answer(network, id, said.ask, said.answer))
      : c.json({ error: 'shape' }, 400)
  }
  if (what !== 'end') return c.json({ error: 'unknown' }, 404)
  await sites.end(network, id)
  return c.json({ ok: true })
})
/** Makes sure a coin has a contract, and that it's awake. */
app.post('/:network/coins', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json({ ok: false, reason: { code: 'busy' } }, 503)
  const { coin } = await json<{ coin: string }>(c)
  const [code = '', issuer = ''] = text(coin, 70) ? coin.split(':') : []
  if (!/^[a-zA-Z0-9]{1,12}$/.test(code) || !isAddress(issuer)) return c.json({ error: 'shape' }, 400)
  return c.json(await s.keeper.ready(`${code}:${issuer}`, visitor(c)))
})
/** Every safe we've seen a guard take. A stolen device can push the live one out of the guard, and it's public anyway. */
app.get('/:network/safes/:guard', (c) => {
  const seen = jobs.storing(c.req.param('network') as NetworkId, c.req.param('guard'))
  return c.json(seen.flatMap((j) => safeIn(j.kind, j.call)?.toXdr('base64') ?? []))
})
/** The renewals waiting for an address, for anyone who wants to keep or send them without us. */
app.get('/:network/renewals/:address', (c) => {
  const address = c.req.param('address')
  if (!on(c) || !isAddress(address)) return c.json({ error: 'address' }, 400)
  const list = papers.waiting(c.req.param('network') as NetworkId, address)
  return c.json(list.map(({ hash, starts, envelope }) => ({ hash, starts, envelope })))
})
/** Dollars from another network. Said before the other wallet is asked, so closing the page loses nothing. */
app.post('/:network/across', body, async (c) => {
  const s = on(c)
  if (!s?.ready) return c.json({ ok: false, reason: { code: 'busy' } }, 503)
  return c.json(await s.across.note(await json<Announced>(c), visitor(c)))
})
app.post('/:network/across/:id', body, async (c) => {
  const { hash } = await json<{ hash: string }>(c)
  // Solana's are the longest: 64 bytes, in up to 88 letters.
  if (!text(hash, 88)) return c.json({ error: 'shape' }, 400)
  const s = on(c)
  return c.json(s ? await s.across.left(c.req.param('id'), hash) : { ok: false, reason: { code: 'busy' } })
})
app.get('/:network/across/:id', (c) => {
  const coming = on(c)?.across.at(c.req.param('id'))
  return coming ? c.json(coming) : c.json({ error: 'unknown' }, 404)
})
app.get('/:network/coming/:address', (c) => {
  const address = c.req.param('address')
  return isAddress(address) ? c.json(on(c)?.across.to(address) ?? []) : c.json({ error: 'address' }, 400)
})
app.post('/:network/test-money', body, async (c) => {
  const s = on(c)
  if (!s?.money || !s.ready) return c.json({ ok: false, reason: { code: 'not-allowed' } }, 404)
  const { address } = await json<{ address: string }>(c)
  return text(address, 56) ? c.json(await s.money.give(address, visitor(c))) : c.json({ error: 'shape' }, 400)
})

const asks = { mainnet: shares(600, 90, 60), testnet: shares(600, 300, 120) }
const mayAsk = (network: NetworkId, address: string) =>
  asks[network](
    wallets.guardsOf(network, address).some((g) => wallets.isOurs(network, g)),
    address,
  )

/** One answer per address at a time, shared by everyone who asks within a block. The money is there before the rest. */
interface Kept {
  at: number
  money: Promise<Home>
  whole: Promise<Home>
}
const homes = new Map<string, Kept>()
/** Everyone in it that the public lists know. */
const named = (h: History): History => {
  const names = h.rows.flatMap(({ who }) => {
    const known = who && knownAddress(accountOf(who))
    return known ? [[who, known] as const] : []
  })
  return names.length ? { ...h, names: Object.fromEntries(names) } : h
}
const told = (network: NetworkId, h: History, owner: string, before?: string) =>
  named(served.get(network)?.collected.history(h, owner, before) ?? h)
const homeOf = (part: 'money' | 'whole') => async (c: Context) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  const address = c.req.param('address') ?? ''
  if (!network || !isAddress(address)) return c.json({ error: 'address' }, 400)
  const name = `${network.id} ${address}`
  // Someone whose own payment just landed asks for at least that block. Anyone can say so, so it only gets them
  // another look twice a second.
  const least = Number(c.req.query('from') ?? 0)
  for (let kept = homes.get(name); kept && Date.now() - kept.at < 1_500; kept = homes.get(name)) {
    const h = await kept[part].catch(() => undefined)
    if (h && h.block >= least) return c.json(h)
    if (homes.get(name) !== kept) continue
    if (Date.now() - kept.at >= 500) break
    await new Promise((done) => setTimeout(done, 500 - (Date.now() - kept.at)))
  }
  if (!mayAsk(network.id, address)) return c.json({ error: 'limit' }, 429)
  const line = on(c)?.stellar
  const money = readMoney(network, address, undefined, (coin) => isListed(network.id, coin), pricesOf)
  const whole = Promise.all([
    readHome(network, address, undefined, money),
    line ? leftovers(line, network.id, address).catch(() => []) : [],
  ]).then(([h, left]) => {
    const says = trouble(network.id)
    return {
      ...h,
      ...(h.history && { history: told(network.id, h.history, address) }),
      ...(says && { trouble: says }),
      ...(left.length && { leftovers: left }),
    }
  })
  const now = { at: Date.now(), money, whole }
  homes.set(name, now)
  if (homes.size > 2_000) homes.delete(homes.keys().next().value as string)
  whole.catch(() => homes.delete(name))
  return c.json(await now[part])
}
app.get('/:network/home/:address', homeOf('whole'))
app.get('/:network/money/:address', homeOf('money'))
app.get('/:network/history/:address', async (c) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  const before = c.req.query('before')
  if (!network || !isAddress(c.req.param('address')) || (before && !/^\d{1,20}$/.test(before)))
    return c.json({ error: 'address' }, 400)
  const address = c.req.param('address')
  if (!mayAsk(network.id, address)) return c.json({ error: 'limit' }, 429)
  return c.json(told(network.id, await readHistory(network, address, before), address, before))
})

/** What moved here and when, for the line of the whole balance. */
app.get('/:network/moves/:address', async (c) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  const address = c.req.param('address')
  if (!network || !isAddress(address)) return c.json({ error: 'address' }, 400)
  if (!mayAsk(network.id, address)) return c.json({ error: 'limit' }, 429)
  // It only changes when something lands, and then the wallet names that as the last thing it knows.
  const name = `moves ${network.id} ${address} ${(c.req.query('last') ?? '').slice(0, 40)}`
  return c.json(await remembered(name, 300_000, () => readMoves(network, address)))
})

/** A coin as Stellar writes it: "native", or "CODE:ISSUER". */
const isCoin = (v: unknown): v is string =>
  v === 'native' ||
  (text(v, 70) && /^[a-zA-Z0-9]{1,12}$/.test(v.split(':')[0] ?? '') && isAddress(v.split(':')[1] ?? ''))
const minutes = (n: number) => `public, max-age=${n * 60}`

app.route('/', roundDoors(on, cameFrom))
app.route('/', tradeDoors(cameFrom))
app.route('/', peopleDoors({ on, cameFrom, mayAsk }))
keepPeople(new Map([...served].map(([id, s]) => [id, s.stellar])))
app.get('/:network/chart', async (c) => {
  const [coin, span] = [c.req.query('coin'), c.req.query('span') as Span]
  if (!isCoin(coin) || !SPANS.includes(span)) return c.json({ error: 'shape' }, 400)
  const network = c.req.param('network') as NetworkId
  const real = realCoin(network, coin)
  c.header('Cache-Control', minutes(span === '1D' ? 2 : 15))
  return c.json(
    real && (real === 'native' || isListed(network, coin)) ? await lineOf(network, coin, span) : [],
  )
})
app.get('/:network/worth', async (c) => {
  const [coin, at] = [c.req.query('coin'), Number(c.req.query('at'))]
  if (!isCoin(coin) || !(at > 0 && at <= Date.now())) return c.json({ error: 'shape' }, 400)
  const network = c.req.param('network') as NetworkId
  const real = realCoin(network, coin)
  c.header('Cache-Control', minutes(60))
  return c.json({
    usd: real && (real === 'native' || isListed(network, coin)) && (await readWorth(real, at)),
  })
})
/** Known addresses whose fingerprint starts with these two letters. The wallet finds the one it means by itself. */
app.get('/known/:two', (c) => {
  const two = c.req.param('two')
  if (!/^[0-9a-f]{2}$/.test(two)) return c.json({ error: 'shape' }, 400)
  const list = knownNear(two)
  if (!list) return c.json({ error: 'busy' }, 503)
  c.header('Cache-Control', minutes(360))
  return c.json(list)
})
const bounty = bountyOf(process.env.BOUNTY, async (address) => {
  const { opened, oldKey } = await readAccount(NETWORKS.mainnet, address, AbortSignal.timeout(8000))
  return opened && !oldKey
})
app.get('/bounty', async (c) => {
  c.header('Cache-Control', 'no-store')
  return c.json(await bounty(Date.now()))
})
app.get('/coins', (c) => {
  c.header('Cache-Control', minutes(60))
  return c.json(listedCoins())
})
/** What can be swapped for something else right now, the deepest first. */
app.get('/:network/traded', (c) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  if (!network) return c.json({ error: 'network' }, 404)
  const list = traded(network.id)
  if (!list) return c.json({ error: 'busy' }, 503)
  c.header('Cache-Control', minutes(10))
  return c.json(list)
})
/** What they cost, with a small line of the week. One nobody trades isn't in it. */
app.get('/quotes', (c) => {
  c.header('Cache-Control', minutes(5))
  return c.json(quotes())
})
/** What the collector made, sent as it stands. */
const ready = (c: Context, made: typeof theList, keep: string) => {
  const squeezed = /\bgzip\b/.test(c.req.header('accept-encoding') ?? '')
  const said = made(squeezed)
  if (!said) return c.json({ error: 'busy' }, 503)
  c.header('Cache-Control', keep)
  c.header('Vary', 'Accept-Encoding')
  c.header('Content-Type', 'application/json')
  if (squeezed) c.header('Content-Encoding', 'gzip')
  return c.body(said)
}
/** The one list: every coin, stock and rate with its price, made once a minute and the same for everybody. */
app.get('/market', (c) => ready(c, theList, 'public, max-age=20'))
/** What each place brings that money can lie at, day by day. Written down here, because none of them keeps its past. */
app.get('/ways', (c) => ready(c, theWays, minutes(5)))
app.get('/market/line/:id', (c) => {
  const span = c.req.query('span') as Span
  if (!SPANS.includes(span)) return c.json({ error: 'shape' }, 400)
  const line = listedLine(c.req.param('id'), span)
  c.header('Cache-Control', minutes(span === '1D' ? 1 : 10))
  return c.json(line ?? [])
})
app.get('/market/candles/:id', async (c) => {
  const step = Number(c.req.query('step')) as Step
  const to = c.req.query('to')
  if (!STEPS.includes(step) || (to !== undefined && !/^\d{9,10}$/.test(to)))
    return c.json({ error: 'shape' }, 400)
  const said = await candlesOf(c.req.param('id'), step, to === undefined ? undefined : Number(to))
  if (!said) return c.json({ error: 'none' }, 404)
  c.header('Cache-Control', to ? minutes(60) : isLive(step) ? 'public, max-age=15' : minutes(1))
  return c.json(said)
})
app.get('/market/coin/:id', async (c) => {
  const said = await factsOf(c.req.param('id'))
  if (!said) return c.json({ error: 'none' }, 404)
  c.header('Cache-Control', minutes(5))
  return c.json(said)
})
app.get('/market/trades/:id', async (c) => {
  const said = await tradesOf(c.req.param('id'))
  if (!said) return c.json({ error: 'none' }, 404)
  c.header('Cache-Control', 'public, max-age=20')
  return c.json(said)
})
app.get('/market/logo/:id', (c) => {
  const body = listedLogo(c.req.param('id'))
  return body ? picture(c, { type: 'image/png', body }) : c.json({ error: 'none' }, 404)
})
/** A few of them, ready to be drawn by the widget on somebody's home screen. It says which coins, and nothing about whose. */
app.get('/market/glance', (c) => {
  const said = glance({ ...c.req.query(), coins: c.req.query('coins') ?? '' }, rates())
  if (!said) return c.json({ error: 'busy' }, 503)
  c.header('Cache-Control', minutes(1))
  return c.json(said)
})
/** Links people share, with their own title and picture. The website's address leads here for them. */
const HERE = process.env.ORIGINS ? API : `http://localhost:${process.env.PORT ?? 8787}`
app.route(COIN_LINK, sharedLinks(ORIGINS[0] as string, HERE))
app.route(ROUND_LINK, sharedRounds(ORIGINS[0] as string, HERE))
app.get('/rates', (c) => {
  const r = rates()
  if (!r) return c.json({ error: 'none' }, 404)
  c.header('Cache-Control', minutes(60))
  return c.json(r)
})
/** Only for wallets we carry. Reading a week of Stellar's log and keeping it for just any address would never end. */
app.get('/:network/collectibles/:address', async (c) => {
  const address = c.req.param('address')
  const guard = c.req.query('guard')
  const s = served.get(c.req.param('network') as NetworkId)
  if (!s || !isAddress(address) || (guard && !isContract(guard))) return c.json({ error: 'address' }, 400)
  return c.json((await s.collected.meet(address, guard)) ? await s.collected.list(address) : { items: [] })
})
/** One that came before we were watching, or that they want to keep. */
app.post('/:network/collectibles/:address', finds, body, async (c) => {
  const address = c.req.param('address')
  const s = served.get(c.req.param('network') as NetworkId)
  const { collection, number, guard, look } = await json<{
    collection: string
    number?: string
    guard: string
    /** Only shows them. Nothing is added yet. */
    look?: boolean
  }>(c)
  if (!s || !isAddress(address) || !text(collection, 56) || !isContract(collection))
    return c.json({ error: 'address' }, 400)
  if (guard !== undefined && !(text(guard, 56) && isContract(guard))) return c.json({ error: 'address' }, 400)
  if (number !== undefined && !/^\d{1,39}$/.test(number)) return c.json({ error: 'shape' }, 400)
  if (!(await s.collected.meet(address, guard))) return c.json({ found: 0 })
  return c.json(await s.collected.find(address, collection, { number, look: look === true }))
})
/** `id`: its number in Stellar's own bytes, in the letters a link can have. */
app.get('/:network/picture/:collection/:id', async (c) => {
  const s = served.get(c.req.param('network') as NetworkId)
  const { collection, id: letters } = c.req.param()
  // The longest number there is takes 48 letters.
  if (!isContract(collection) || letters.length > 64) return c.json({ error: 'shape' }, 400)
  const id = Buffer.from(letters, 'base64url').toString('base64')
  const p = await s?.collected.picture(collection, id).catch(() => undefined)
  return p ? picture(c, p) : c.json({ error: 'none' }, 404)
})
app.get('/:network/logo/:coin', async (c) => {
  const coin = c.req.param('coin')
  if (!isCoin(coin)) return c.json({ error: 'shape' }, 400)
  const own = listedLogo(realCoin(c.req.param('network') as NetworkId, coin) ?? '')
  if (own) return picture(c, { type: 'image/png', body: own })
  const p = await logo(c.req.param('network') as NetworkId, coin).catch(() => undefined)
  return p ? picture(c, p) : c.json({ error: 'none' }, 404)
})
app.get('/wallet-logo/:id', async (c) => {
  const p = await walletLogo(c.req.param('id')).catch(() => undefined)
  return p ? picture(c, p) : c.json({ error: 'none' }, 404)
})
/** Only for sites that somebody is connected to, or about to be. Anything else would make us fetch for strangers. */
app.get('/site-logo/:host', async (c) => {
  const host = c.req.param('host')
  const p = sites.knows(host) ? await siteLogo(host).catch(() => undefined) : undefined
  return p ? picture(c, p) : c.json({ error: 'none' }, 404)
})
/** Who makes a way to earn, by the picture they use themselves. Only these, so nobody can make us fetch anything else. */
const MAKERS = new Map([
  ['gami', 'https://icons.llamao.fi/icons/protocols/gami-labs?w=96&h=96'],
  ['zenex', 'https://docs.zenex.trade/img/favicon.svg'],
])
app.get('/way-logo/:by', async (c) => {
  const [by, at] = [c.req.param('by'), MAKERS.get(c.req.param('by'))]
  const p = at ? await pictures.get(`way ${by}`, async () => at).catch(() => undefined) : undefined
  return p ? picture(c, p) : c.json({ error: 'none' }, 404)
})
/** Drawn inside a page, never run and never a page: a drawing can hold a script, or words that look like ours. */
const picture = (c: Context, { type, body }: { type: string; body: Buffer }) => {
  c.header('Cache-Control', 'public, max-age=604800')
  c.header('Cross-Origin-Resource-Policy', 'cross-origin')
  c.header('Content-Disposition', 'attachment')
  c.header('Content-Type', type)
  c.header('Content-Length', String(body.length))
  // The one we remember, handed on as it is. Hono copies a plain body once for every answer, and somebody who reads
  // slowly on a hundred lines would keep a hundred copies here.
  return c.body(
    new ReadableStream({
      start(to) {
        to.enqueue(body)
        to.close()
      },
    }),
  )
}

/** Lines one place may hold open, and all of them together. */
const LINES = { each: 60, all: 20_000 }
const held = new Map<string, number>()
let lines = 0
/** What a wallet says when it opens, when it changes, and to keep the line awake, is a few a minute. */
const SAYS = 60
app.get(
  '/live',
  often(120, cameFrom),
  upgradeWebSocket((c) => {
    const [place = ''] = cameFrom(c)
    let here = false
    let said = 0
    const since = Date.now()
    const leave = () => {
      if (!here) return
      here = false
      lines--
      const left = (held.get(place) ?? 1) - 1
      if (left) held.set(place, left)
      else held.delete(place)
    }
    return {
      onOpen(_, ws) {
        const mine = held.get(place) ?? 0
        if (lines >= LINES.all || (place && mine >= LINES.each)) return ws.close(1013)
        here = true
        lines++
        held.set(place, mine + 1)
      },
      onMessage(e, ws) {
        if (typeof e.data !== 'string' || !here) return
        if (++said > SAYS * (1 + (Date.now() - since) / 60_000)) return ws.close(1008)
        try {
          const m = JSON.parse(e.data) as { watch?: unknown; rooms?: unknown }
          if (m.watch) for (const n of live.watch(ws, m.watch)) served.get(n)?.blocks.wake()
          if (m.rooms) roundRooms.set(ws as RoomLine, m.rooms)
          // Said back to anything, so a phone notices a dead line and a browser keeps its background awake.
          ws.send('{"type":"here"}')
        } catch {
          ws.close(1003)
        }
      },
      onClose: (_, ws) => [leave(), live.leave(ws), roundRooms.leave(ws as RoomLine)],
      onError: (_, ws) => [leave(), live.leave(ws), roundRooms.leave(ws as RoomLine)],
    }
  }),
)

/** Phones that want messages for the first time, in a day. A whole phone network can share one place. */
const NEW_PHONES = { each: 60, all: 5_000 }
/** What a phone wants to hear about while its app is closed. It says all of it each time, and nothing means nothing. */
app.post('/messages', body, async (c) => {
  const from = phoneFrom(await json(c))
  if (!from) return c.json({ error: 'shape' }, 400)
  const { phone, wants } = from
  if (!messages.kinds.includes(phone.kind)) return c.json({ ok: false }, 503)
  // One that's here already may always say it again. New ones are counted, or a stranger could take up all the room.
  if (wants.length && !messages.knows(phone.token)) {
    const [network, who] = [settings[0]?.network ?? 'testnet', visitor(c)]
    if (!perVisitor.may(network, 'phone', who, NEW_PHONES)) return c.json({ ok: false }, 429)
    perVisitor.add(network, 'phone', who)
  }
  if (!messages.want(phone, wants)) return c.json({ ok: false }, 503)
  for (const { network } of wants) served.get(network)?.blocks.wake()
  return c.json({ ok: true })
})

/** What a browser wants to have before it takes messages from us. */
app.get('/messages/key', (c) => {
  c.header('Cache-Control', 'public, max-age=300')
  return c.json({ key: publicKey() })
})

/** Devices that set their first price, in a day. */
const NEW_BELLS = { each: 60, all: 20_000 }
/** The prices a device waits for. It says all of them each time, and hears which have gone off. */
app.post('/alerts', body, async (c) => {
  const waits = waitsFrom(await json(c))
  if (!waits) return c.json({ error: 'shape' }, 400)
  if (waits.all.length && !bells.knows(waits.device)) {
    const [network, who] = [settings[0]?.network ?? 'testnet', visitor(c)]
    if (!perVisitor.may(network, 'bell', who, NEW_BELLS)) return c.json({ error: 'many' }, 429)
    perVisitor.add(network, 'bell', who)
  }
  const went = bells.save(waits)
  return went ? c.json({ went }) : c.json({ error: 'full' }, 503)
})
/** The list is new every minute. Looking for one costs nothing. */
let heldAgainst = 0
setInterval(() => {
  const at = listedAt()
  if (!at || at === heldAgainst) return
  heldAgainst = at
  messages.prices((coin) => listed(coin)?.usd, rates)
}, 5_000).unref()

/** How long our server waits for Stellar. The app times the whole trip and compares. */
app.get('/trip/:network', async (c) => {
  const network = NETWORKS[c.req.param('network') as NetworkId]
  if (!network) return c.json({ error: 'network' }, 404)
  const start = performance.now()
  const r = await fetch(network.rpc[0] as string, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getLatestLedger' }),
    signal: AbortSignal.timeout(TIME.request),
  })
  const { result } = (await r.json()) as { result?: { sequence: number } }
  return c.json({ block: result?.sequence, ms: Math.round(performance.now() - start) })
})

interface Proof {
  surface: string
  did: string
  passkey: string
  signing: string
  sealing: string
  ms: number
}
const isProof = (v: Partial<Proof> | null): v is Proof =>
  !!v &&
  text(v.surface, 60) &&
  (v.did === 'made' || v.did === 'read') &&
  text(v.passkey, 8) &&
  /^[0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{4}$/.test(v.signing ?? '') &&
  /^[0-9a-f]{4} [0-9a-f]{4} [0-9a-f]{4}$/.test(v.sealing ?? '') &&
  typeof v.ms === 'number'

/** The last results of the passkey check from every device. Public letters only, kept until the next restart. */
const proofs: (Proof & { at: string })[] = []

// Only while there's no Mainnet here.
if (!served.has('mainnet')) app.get('/proof', (c) => c.json(proofs))
if (!served.has('mainnet'))
  app.post('/proof', upTo(1_024), async (c) => {
    const v = (await c.req.json().catch(() => null)) as Partial<Proof> | null
    if (!isProof(v)) return c.json({ error: 'shape' }, 400)
    const { surface, did, passkey, signing, sealing, ms } = v
    const row = { at: new Date().toISOString(), surface, did, passkey, signing, sealing, ms }
    proofs.unshift(row)
    proofs.length = Math.min(proofs.length, 100)
    console.log(JSON.stringify({ ...row, at: 'proof', time: row.at }))
    return c.json({ ok: true })
  })

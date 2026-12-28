/**
 * What everybody may know, gathered once and shared: who an address belongs to, which are thieves, which coins the big
 * wallets list, and their logos. Kept on disk, so a restart or a silent source changes nothing.
 */
import { DatabaseSync } from 'node:sqlite'
import { Readable } from 'node:stream'
import type { ReadableStream } from 'node:stream/web'
import { createGunzip } from 'node:zlib'
import { isAddress, isContract } from '@stillmine/core/address'
import { MARKET, NETWORKS, type NetworkId, USDC } from '@stillmine/core/config'
import { CURRENCIES, type Currency, type Rates } from '@stillmine/core/prefs'
import { type KnownAddress, type ListedCoin, meaning, nearby } from '@stillmine/core/read/known'
import { OUR_LOGOS } from '@stillmine/core/read/logos'
import { realCoin } from '@stillmine/core/read/price'
import type { PhoneApp, PhoneFor } from '@stillmine/core/server'
import { gate, gates } from './limits.ts'
import { log } from './log.ts'
import { type Fetched, fromAnywhere, pictureType } from './outside.ts'
import { CHAINS, FILE, PHONES } from './settings.ts'

const HOUR = 3_600_000
const db = new DatabaseSync(FILE)
db.exec(`
  pragma busy_timeout = 5000;
  create table if not exists who (address text primary key, near text not null, name text not null, tags text not null);
  create index if not exists who_near on who (near);
  create table if not exists listed (id text primary key, coin text not null, icon text, place integer not null);
  create table if not exists gathered (what text primary key, at integer not null);
  create table if not exists rates (said text not null);
  create table if not exists apps (
    id text primary key, name text not null, link text not null, logo text, chains text not null, place integer not null
  );
`)

// Files made before this was kept. The lists are read again at once, as we can't say who chose what.
if (!db.prepare("select 1 from pragma_table_info('listed') where name = 'chosen'").get())
  db.exec(
    `alter table listed add column chosen integer not null default 0; delete from gathered where what = 'lists'`,
  )

/** The public list of who's who, kept by the people behind it and free to use (MIT). One file, so one request a day. */
const DIRECTORY = 'https://codeload.github.com/stellar-expert/public-directory/tar.gz/refs/heads/master'
/** Tags worth knowing. Everything else in there only names contracts and markets. */
const TAGS = new Set(['memo-required', 'exchange', 'custodian', 'anchor', 'wallet', 'malicious', 'unsafe'])

const ask = async <T>(url: string): Promise<T> => {
  const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json' } })
  if (!r.ok) throw new Error(`${new URL(url).hostname} said ${r.status}`)
  return r.json() as Promise<T>
}

interface Entry {
  address: string
  name: string
  tags: string[]
}

const BLOCK = 512
/** Every small file in an archive, one at a time, so the whole of it is never held at once. */
async function* filesIn(stream: AsyncIterable<Uint8Array>): AsyncGenerator<{ name: string; body: Buffer }> {
  let have = Buffer.alloc(0)
  let skip = 0
  for await (const piece of stream) {
    have = have.length ? Buffer.concat([have, piece]) : Buffer.from(piece)
    let at = 0
    for (;;) {
      if (skip) {
        const now = Math.min(skip, have.length - at)
        at += now
        skip -= now
      }
      if (skip || have.length - at < BLOCK) break
      const head = have.subarray(at, at + BLOCK)
      const size = Number.parseInt(head.toString('latin1', 124, 136), 8) || 0
      const room = Math.ceil(size / BLOCK) * BLOCK
      const name = head.toString('utf8', 0, 100).replace(/\0.*$/s, '')
      // "0" is an ordinary file. Nobody's entry is this large.
      if (head[156] !== 0x30 || size > 20_000) {
        at += BLOCK
        skip = room
        continue
      }
      if (have.length - at < BLOCK + room) break
      yield { name, body: have.subarray(at + BLOCK, at + BLOCK + size) }
      at += BLOCK + room
    }
    have = have.subarray(at)
  }
}

async function directory() {
  const r = await fetch(DIRECTORY, { signal: AbortSignal.timeout(120_000) })
  if (!r.ok || !r.body) throw new Error(`The directory said ${r.status}`)
  const found = new Map<string, Entry>()
  for await (const { name, body } of filesIn(
    Readable.fromWeb(r.body as ReadableStream).pipe(createGunzip()),
  )) {
    if (!/\/accounts\/[A-Z0-9]{56}\.json$/.test(name)) continue
    try {
      const e = JSON.parse(body.toString()) as Entry
      if ((isAddress(e.address) || isContract(e.address)) && e.tags?.some((t) => TAGS.has(t)))
        found.set(e.address, e)
    } catch {
      // One broken entry doesn't cost us the others.
    }
  }
  // An empty answer is a broken source, not a world without thieves.
  if (found.size < 1_000) throw new Error('Too short to be true')
  db.exec('begin')
  try {
    db.exec('delete from who')
    const put = db.prepare('insert into who (address, near, name, tags) values (?, ?, ?, ?)')
    for (const e of found.values())
      put.run(e.address, nearby(e.address), String(e.name).trim().slice(0, 60), e.tags.join())
    db.exec('commit')
  } catch (e) {
    db.exec('rollback')
    throw e
  }
  return found.size
}

/**
 * The first one names a coin. The others add what it leaves out. Two of them say they check coins. The other two say
 * they don't: the first is no recommendation, and the last only counts what's traded most.
 */
const LISTS = [
  { url: 'https://assets.stellar.org/assetlist.json' },
  { url: 'https://lobstr.co/api/v1/sep/assets/curated.json', checks: true },
  { url: 'https://raw.githubusercontent.com/soroswap/token-list/main/tokenList.json', checks: true },
  { url: 'https://api.stellar.expert/explorer/public/asset-list/top50', counts: true },
]
interface InList {
  code?: string
  issuer?: string
  name?: string
  org?: string
  domain?: string
  icon?: string
}

async function lists() {
  const all = await Promise.all(
    LISTS.map(async ({ url, checks, counts }) => ({
      ...{ checks, counts },
      list: await ask<{ assets: InList[] }>(url).then(
        (l) => l.assets,
        () => [] as InList[],
      ),
    })),
  )
  const coins = new Map<string, ListedCoin & { icon?: string; lists: number; chosen: boolean }>()
  for (const { checks, counts, list } of all)
    for (const a of list) {
      if (!a.code || !a.issuer || !/^[a-zA-Z0-9]{1,12}$/.test(a.code) || !isAddress(a.issuer)) continue
      const id = `${a.code}:${a.issuer}`
      const had = coins.get(id)
      const text = (v?: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : undefined)
      coins.set(id, {
        id,
        code: a.code,
        name: had?.name ?? text(a.name),
        by: had?.by ?? text(a.domain) ?? text(a.org),
        icon: had?.icon ?? (a.icon && a.icon.length < 500 ? a.icon : undefined),
        ...((checks || had?.checked) && { checked: true }),
        lists: (had?.lists ?? 0) + 1,
        chosen: had?.chosen || !counts,
      })
    }
  if (coins.size < 20) throw new Error('Too short to be true')
  const order = [...coins.values()].sort(
    (a, b) => Number(b.id === USDC.mainnet) - Number(a.id === USDC.mainnet) || b.lists - a.lists,
  )
  db.exec('begin')
  try {
    db.exec('delete from listed')
    const put = db.prepare('insert into listed (id, coin, icon, place, chosen) values (?, ?, ?, ?, ?)')
    order.forEach(({ icon, lists: _, chosen, ...coin }, i) => {
      put.run(
        coin.id,
        JSON.stringify({ ...coin, ...(icon && { logo: true }) }),
        icon ?? null,
        i,
        Number(chosen),
      )
    })
    db.exec('commit')
  } catch (e) {
    db.exec('rollback')
    throw e
  }
  return order.length
}

const when = db.prepare('select at from gathered where what = ?')
const done = db.prepare('insert or replace into gathered (what, at) values (?, ?)')
/** Again once a day. A source that fails is asked again in an hour, and until then the old answer stands. */
function daily(what: string, gather: () => Promise<number>) {
  const turn = async () => {
    const at = Number(when.get(what)?.at ?? 0)
    const left = at + 24 * HOUR - Date.now()
    if (left > 0) return void setTimeout(turn, left).unref()
    try {
      const count = await gather()
      done.run(what, Date.now())
      log('gathered', { what, count })
    } catch (e) {
      log('not-gathered', { what, why: String(e) })
    }
    setTimeout(turn, HOUR).unref()
  }
  void turn()
}

const one = db.prepare('select name, tags from who where address = ?')
const near = db.prepare('select address, name, tags from who where near = ?')
const read = (r: Record<string, unknown>) => meaning(String(r.name), new Set(String(r.tags).split(',')))
/** Nothing for one nobody wrote about. */
export function knownAddress(address: string): KnownAddress | undefined {
  const r = one.get(address)
  return r && read(r)
}
/** Everyone whose fingerprint starts like this. Nothing while we have no list, which isn't the same as nobody. */
export function knownNear(two: string): Record<string, KnownAddress> | undefined {
  if (!when.get('who')) return undefined
  return Object.fromEntries(
    near.all(two).flatMap((r) => {
      const m = read(r)
      return m ? [[String(r.address), m]] : []
    }),
  )
}

const listedAs = db.prepare('select 1 from listed where id = ? and chosen = 1')
/**
 * Whether somebody chose to list it. Anyone can trade a coin with themselves until it has a price, and until it's among
 * the busiest too, so being on that list alone isn't enough.
 */
export const isListed = (network: NetworkId, coin: string) => {
  const real = realCoin(network, coin)
  return !!real && !!listedAs.get(real)
}
/** Only those. Whatever is in it gets a name and a logo in the wallet, and loses the words "Nobody we know". */
export const listedCoins = (): ListedCoin[] =>
  db
    .prepare('select coin from listed where chosen = 1 order by place')
    .all()
    .map((r) => JSON.parse(String(r.coin)))

/**
 * What a dollar buys elsewhere. Central banks' own daily numbers first. The second source won't say where its numbers
 * come from, so it only counts while it's close to what we had. After that, the last good answer with its day on it.
 */
const FIRST_RATES = `https://api.frankfurter.dev/v2/rates?base=USD&quotes=${CURRENCIES.slice(1).join()}`
const SECOND_RATES = 'https://latest.currency-api.pages.dev/v1/currencies/usd.min.json'
const FAR = 0.15
const all = (of: Rates['of']) => CURRENCIES.slice(1).every((c) => Number(of[c]) > 0)
async function firstRates(): Promise<Rates> {
  const list = await ask<{ date: string; quote: Currency; rate: number }[]>(FIRST_RATES)
  const of = Object.fromEntries(list.map((r) => [r.quote, r.rate]))
  if (!all(of)) throw new Error('A currency is missing')
  return { day: String(list[0]?.date), by: 'Frankfurter', of }
}
async function secondRates(): Promise<Rates> {
  const { date, usd } = await ask<{ date: string; usd: Record<string, number> }>(SECOND_RATES)
  const of = Object.fromEntries(CURRENCIES.slice(1).map((c) => [c, usd[c.toLowerCase()]])) as Rates['of']
  if (!all(of)) throw new Error('A currency is missing')
  const before = rates()?.of
  const far = CURRENCIES.slice(1).find((c) => {
    const [was, is] = [before?.[c], of[c]]
    return was && is && Math.abs(is / was - 1) > FAR
  })
  if (far) throw new Error(`${far} jumped`)
  return { day: String(date), by: 'Currency API', of }
}
let known: Rates | undefined
export const rates = (): Rates | undefined => {
  known ??= JSON.parse(String(db.prepare('select said from rates').get()?.said ?? 'null')) ?? undefined
  return known
}
async function gatherRates() {
  const now = await firstRates().catch((e) => {
    log('first-rates-failed', { why: String(e) })
    return secondRates()
  })
  db.exec('delete from rates')
  db.prepare('insert into rates (said) values (?)').run(JSON.stringify(now))
  known = now
  return CURRENCIES.length - 1
}

/** Pictures on their way at once. Each can be 6 MB, and slow on purpose. Logos come from lists we know, and never wait. */
const few = gate(24)
const logos = gate(8)
/** Of one collection. Slow ones only hold up their own. */
const ofOne = gates(2)

/** One we remember. It weighs nothing until it's here, or when it couldn't be had. */
interface Kept {
  answer: Promise<Fetched>
  size: number
}
/** Pictures in memory, newest kept. A browser keeps its own for a week, so this only has to catch bursts. */
export class Pictures {
  private readonly kept = new Map<string, Kept>()
  private size = 0
  private readonly room = 96_000_000
  private readonly largest = 6_000_000
  /** `link`: where it is. With several, the first one that really is a picture. `of`: the collection or the site it's from. */
  get(name: string, link: () => Promise<string | string[] | undefined>, of?: string): Promise<Fetched> {
    const before = this.kept.get(name)
    if (before) return before.answer
    const answer = (async () => {
      let last: unknown = new Error('No picture')
      for (const at of [(await link()) ?? []].flat()) {
        try {
          const fetched = () => fromAnywhere(at, this.largest)
          const got = await (of ? ofOne(of, () => few(fetched)) : logos(fetched))
          const type = pictureType(got.body)
          if (type) return { type, body: got.body }
          last = new Error('Not a picture')
        } catch (e) {
          last = e
        }
      }
      throw last
    })()
    const own: Kept = { answer, size: 0 }
    this.kept.set(name, own)
    answer.then(
      (p) => {
        own.size = p.body.length
        this.size += own.size
        for (const [old, k] of this.kept) {
          if (this.size <= this.room) break
          if (k === own || !k.size) continue
          this.kept.delete(old)
          this.size -= k.size
        }
      },
      // Asked again after a while: the place it lives may only be slow today.
      () => setTimeout(() => this.kept.delete(name), 5 * 60_000).unref(),
    )
    return answer
  }
  /** How many are remembered, and what they weigh. */
  get holds() {
    return { count: this.kept.size, bytes: this.size }
  }
}
export const pictures = new Pictures()

const iconOf = db.prepare('select icon from listed where id = ?')
export const logo = (network: NetworkId, coin: string) => {
  const ours = OUR_LOGOS[coin]
  if (ours) return Promise.resolve({ type: 'image/png', body: Buffer.from(ours, 'base64') })
  const real = realCoin(network, coin) ?? ''
  return pictures.get(`logo ${real}`, async () => (iconOf.get(real)?.icon as string | null) ?? undefined)
}

/** WalletConnect's own list of wallets, with what opens each one on a phone. */
const APPS = 'https://explorer-api.walletconnect.com/v3/wallets'
/** What most people have, for Stellar and for Ethereum's family. The others keep the order that list has them in. */
const KNOWN: Record<PhoneFor, string[]> = {
  switch: ['Varial', 'LOBSTR'],
  other: ['MetaMask', 'Trust Wallet', 'Uniswap Wallet', 'Rabby', 'Zerion'],
}
/** One that's on the big network can be put on its test network too, and hardly any of them says so. */
const MAIN = 'eip155:1'
interface InApps {
  id: string
  name: string
  chains?: string[]
  image_url?: { md?: string }
  app?: { ios?: string | null; android?: string | null }
  mobile?: { native?: string | null; universal?: string | null }
}
async function phoneApps() {
  const on = async (chain: string) =>
    Object.values(
      (
        await ask<{ listings: Record<string, InApps> }>(
          `${APPS}?projectId=${PHONES.project}&entries=100&page=1&chains=${chain}`,
        )
      ).listings,
    )
  const [stellar, others] = await Promise.all([on(CHAINS.mainnet), on(MAIN)])
  const first = [...KNOWN.switch, ...KNOWN.other]
  const both = new Map([...stellar, ...others].map((a) => [a.id, a]))
  const all = [...both.values()].flatMap((a) => {
    // A web address says nothing about whether an app opens there. Many only lead to the maker's front page.
    const link = a.mobile?.native && opens(a.mobile.native) ? a.mobile.native : undefined
    const full = String(a.name).trim().slice(0, 40)
    const name = first.includes(full) ? full : full.replace(/ Wallet$/, '')
    return link && /^[0-9a-f]{64}$/.test(a.id) && (a.app?.ios || a.app?.android)
      ? [{ id: a.id, name, link, logo: a.image_url?.md ?? null, on: (a.chains ?? []).join(' ') }]
      : []
  })
  if (all.length < 2) throw new Error('Too short to be true')
  const place = (name: string) => (first.indexOf(name) + 1 || first.length + 1) - 1
  all.sort((a, b) => place(a.name) - place(b.name))
  db.exec('begin')
  try {
    db.exec('delete from apps')
    const put = db.prepare('insert into apps (id, name, link, logo, chains, place) values (?, ?, ?, ?, ?, ?)')
    all.forEach((a, i) => void put.run(a.id, a.name, a.link, a.logo, a.on, i))
    db.exec('commit')
  } catch (e) {
    db.exec('rollback')
    throw e
  }
  return all.length
}
/** An app's own scheme, or a page of its own that opens it. Anything else in there could be made to run on our page. */
const opens = (link: string) =>
  /^(?!(javascript|data|vbscript|blob|file|https?|about):)[a-z][a-z0-9+.-]*:\/\/[a-z0-9./-]*$/i.test(link) ||
  /^https:\/\/[a-z0-9.-]+(\/[a-z0-9./-]*)?$/i.test(link)
const appLogo = db.prepare('select logo from apps where id = ?')
const appsOn = db.prepare('select id, name, link, chains from apps order by place')
export const listedApps = (network: NetworkId, what: PhoneFor): PhoneApp[] =>
  appsOn
    .all()
    .filter((a) =>
      String(a.chains)
        .split(' ')
        .includes(what === 'other' ? MAIN : CHAINS[network]),
    )
    .map((a) => {
      const [id, name, link] = [String(a.id), String(a.name), String(a.link)]
      return { id, name, link, ...(KNOWN[what].includes(name) && { known: true }) }
    })

/**
 * The app on that list a connected wallet says it is, by what opens it. Its word for it is only worth its own link: one
 * with somebody else's name still opens itself.
 */
export const appBehind = (
  network: NetworkId,
  what: PhoneFor,
  name: string,
  links: (string | undefined)[],
) => {
  const place = (l: string) => {
    const [scheme = '', rest = ''] = l.toLowerCase().split('://')
    return scheme === 'https' ? rest.split('/')[0] : scheme
  }
  const own = links.find((l): l is string => !!l && opens(l))
  const all = listedApps(network, what)
  const app = own ? all.find((a) => place(a.link) === place(own)) : all.find((a) => a.name === name)
  return { app: app?.id, link: app?.link ?? own }
}

/** The wallets our page can connect, and where each one's logo is. Nothing else is fetched by this name. */
const WALLETS: Record<string, string> = {
  ...Object.fromEntries(
    ['varial', 'rabet', 'hana', 'klever', 'bitget'].map((id) => [
      id,
      `https://stellar.creit.tech/wallet-icons/${id}.png`,
    ]),
  ),
  onekey: 'https://uni.onekey-asset.com/static/logo/onekey.png',
}
export const walletLogo = (id: string) => {
  const at = Object.hasOwn(WALLETS, id) ? WALLETS[id] : (appLogo.get(id)?.logo as string | undefined)
  return pictures.get(`wallet ${at ? id : ''}`, async () => at)
}

/**
 * Said when Stellar itself is slow or down, so nobody thinks it's them or us. It goes between "Stellar has a problem
 * right now" and "Your money is safe". `NOTICE` is a sentence of our own.
 */
const troubles = new Map<NetworkId, string>()
/** Blocks come every five or six seconds. */
const STUCK = 45_000
export const trouble = (network: NetworkId) => process.env.NOTICE || troubles.get(network)

async function look(network: NetworkId) {
  const ages = await Promise.all([
    ask<{ history_latest_ledger_closed_at: string }>(`${NETWORKS[network].horizon}/`).then(
      (h) => Date.now() - Date.parse(h.history_latest_ledger_closed_at),
      () => undefined,
    ),
    fetch(NETWORKS[network].rpc[0] as string, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"jsonrpc":"2.0","id":1,"method":"getHealth"}',
      signal: AbortSignal.timeout(10_000),
    })
      .then((r) => r.json() as Promise<{ result?: { latestLedgerCloseTime?: string; status: string } }>)
      .then(({ result }) => (result?.status === 'healthy' ? 0 : STUCK + 1))
      .catch(() => undefined),
  ])
  const [history, sending] = ages
  const stuck = (age?: number) => age === undefined || age > STUCK
  // One look can be bad luck. Both sides saying so isn't, and neither is the same side twice.
  const says =
    stuck(history) && stuck(sending)
      ? 'Payments may not go through until it’s back.'
      : stuck(sending)
        ? 'Payments are slower than usual.'
        : stuck(history)
          ? 'New payments may show late.'
          : undefined
  const before = suspected.get(network)
  suspected.set(network, says)
  if (!says) troubles.delete(network)
  else if (says === before) {
    if (troubles.get(network) !== says) log('trouble', { network, says })
    troubles.set(network, says)
  }
}
const suspected = new Map<NetworkId, string | undefined>()

export function gather(also: () => void) {
  if (process.env.GATHER === 'off') return
  also()
  daily('who', directory)
  daily('lists', lists)
  daily('rates', gatherRates)
  if (PHONES.project) daily('wallet-apps', phoneApps)
  for (const network of Object.keys(NETWORKS) as NetworkId[]) {
    const turn = () => void look(network).catch(() => undefined)
    turn()
    setInterval(turn, 30_000).unref()
  }
}

/** The coins with a year's line kept warm: Stellar takes nine seconds to add one up. */
export const WARM = ['native', MARKET.same[USDC.testnet], ...Object.values(MARKET.same)].filter(
  (c, i, all): c is string => !!c && all.indexOf(c) === i,
)

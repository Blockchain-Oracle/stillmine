/** Everything the wallet asks our own server. If it doesn't answer, the wallet asks Stellar itself. */
import type { Announced, Coming } from '../across/coming.ts'
import type { Waits, Went } from '../alerts/index.ts'
import type { Known } from '../bring/look.ts'
import type { PairedCode } from '../change/pair.ts'
import { type NetworkId, type RoundCoin, TIME } from '../config/index.ts'
import type { WaysNow } from '../earn/ways.ts'
import type { Item, Job, Reason } from '../flow/action.ts'
import type { Report, Server } from '../flow/engine.ts'
import type { Candles, Facts, Step, Trades } from '../market/facts.ts'
import type { MarketList } from '../market/index.ts'
import type { Rates } from '../prefs/index.ts'
import type { Collectibles, Seen } from '../read/collectibles.ts'
import type { History, Home } from '../read/home.ts'
import { type KnownAddress, type ListedCoin, nearby } from '../read/known.ts'
import type { Moves } from '../read/moves.ts'
import type { Point, Quote, Span } from '../read/price.ts'
import type { Traded } from '../read/trading.ts'
import { type Round, roundName } from '../rounds/check.ts'
import type { EarlierRound, InRound, RoundsNow } from '../rounds/live.ts'
import type { Language } from '../say.ts'
import type { AtPerson, Board, BoardDays, Did, LiveNow, NameWhy, Own, Stranger } from '../social/index.ts'
import type { Spoken } from '../social/say.ts'
import type { Ended } from '../trade/ended.ts'
import type { Hears, OnPhone, PhoneApp, PhoneKind, Phones } from './phone.ts'

export * from './live.ts'
export * from './phone.ts'

export type Answer = { ok: true } | { ok: false; reason: Reason }

/** Everything one change still needs once the guard has its next safe. Stellar's own bytes in base64. */
export interface ChangePapers {
  guard: string
  /** Missing when the account was left open. */
  opening?: string
  /** For when the first way in was used up without working. */
  spare?: string
  middle: string[]
  closing: string
  renewals: string[]
}

export interface Changed {
  state: 'running' | 'closed' | 'stopped'
  reason?: Reason
  /** Opened for another site: milliseconds until our server closes it. A time would need two clocks to agree. */
  left?: number
}

/** Who runs a site, as far as anybody can say. */
export interface SiteWho {
  /** What it calls itself. Empty if it says nothing. */
  name: string
  /** Where it says it is. */
  says: string
  /** Where the browser that showed it says it is. Missing if nobody checked. */
  real?: string
  /** It's on a list of sites that steal. */
  scam?: true
  /** Its logo, inside the link itself. Only for a site in this same browser: our server fetches the others. */
  logo?: string
}
/** Something another site wants signed. */
export interface SiteAsk {
  id: number
  envelope: string
  /** We send it to Stellar ourselves, and the site only hears how it went. */
  sends: boolean
  /** When it stops waiting, by this device's clock. */
  until: number
}
/** Somebody else's site, from a pasted code to connected. */
export type AtSite<Ask = Omit<SiteAsk, 'until'> & { left: number }> =
  /** Our server has the code, and the site hasn't said who it is yet. */
  | { at: 'waiting' }
  | { at: 'asks'; who: SiteWho }
  /** `silent`: nobody answers to that code. `network`: it wants the other network. `needs`: more than we do. */
  | { at: 'no'; why: 'silent' | 'network' | 'needs' | 'scam'; who?: SiteWho }
  | { at: 'here'; who: SiteWho; owner: string; asks: Ask[] }
  /** It let go, or a week is over. */
  | { at: 'gone' }
/** `envelope` with `landed`: for a site that wants its paper back after we've sent it. */
export type SiteAnswer =
  | { envelope: string }
  | { landed: boolean; envelope?: string }
  | { no: 'refused' | 'cant' }

export interface Sites {
  /** `link`: the code a site shows. `old`: it was used before, or waited too long. */
  start(network: NetworkId, p: { owner: string; link: string }): Promise<{ site: string } | 'old' | 'full'>
  /**
   * How each stands. `seen`: what this page knows already. Then the answer waits until something changes, half a minute
   * at most.
   */
  look(
    network: NetworkId,
    ids: { id: string; seen: number }[],
    signal?: AbortSignal,
  ): Promise<(AtSite<SiteAsk> & { id: string; seen: number })[]>
  /** `false`: it isn't there anymore. */
  decide(network: NetworkId, site: string, yes: boolean): Promise<boolean>
  answer(network: NetworkId, site: string, ask: number, a: SiteAnswer): Promise<boolean>
  end(network: NetworkId, site: string): Promise<void>
}
/** Sites in this same browser. They ask the wallet directly, so our server never hears of them. */
export interface Nearby extends Omit<Sites, 'start'> {
  /** This is the address it's about to be shown. */
  meet(network: NetworkId, site: string, owner: string): Promise<void>
  /** Whether it has had no answer yet. Asked right before sending something for it. */
  waits(site: string, ask: number): Promise<boolean>
}

export interface OurServer extends Server {
  /** Opens a new address and makes its guard. Safe to repeat. */
  open(network: NetworkId, p: { owner: string; first: string }): Promise<Answer>
  /** Pays for putting an address in order before its old key goes off. Answers when Stellar has decided. */
  tidy(network: NetworkId, p: { guard: string; tidy: string }): Promise<Answer>
  /** Pays for the yes an address gave in its own wallet: our guard's permissions. Answers when Stellar has decided. */
  allow(network: NetworkId, p: { guard: string; allow: string }): Promise<Answer>
  /** Switches the old key off. Answers when Stellar has decided, so it can take a few blocks. */
  lock(network: NetworkId, p: { guard: string; lock: string; renewals: string[] }): Promise<Answer>
  /** Takes a change on. Once it says yes, it finishes it whatever happens to this device. Safe to repeat. */
  change(network: NetworkId, p: ChangePapers): Promise<Answer>
  /** Gives a coin its contract if it has none, and wakes it if it's asleep. */
  coin(network: NetworkId, coin: string): Promise<Answer>
  /** Renewals it holds for an address. Anyone can send one once its block has come. */
  renewals(network: NetworkId, address: string): Promise<{ hash: string; starts: number; envelope: string }[]>
  /** Every safe it has seen this guard take, newest first, as Stellar's own bytes. All of it is public. */
  safes(network: NetworkId, guard: string): Promise<string[]>
  /** Where a new device leaves its code for the one that lets it in. `false`: somebody else already did. */
  leaveCode(network: NetworkId, place: string, code: PairedCode): Promise<boolean>
  codeAt(network: NetworkId, place: string): Promise<PairedCode | undefined>
  /** `id`: the closing's hash, in hex. */
  changed(network: NetworkId, id: string): Promise<Changed | undefined>
  /** Don't start it anymore, if it hasn't. One that's open for another site is closed now. */
  callOff(network: NetworkId, id: string): Promise<void>
  /** Who it has seen this address give permissions to, and the guards it has made for it. */
  permissions(network: NetworkId, owner: string): Promise<Known>
  /** Dollars from another network: said before the other wallet is asked, so it's found even if this page closes. */
  announce(network: NetworkId, p: Announced): Promise<Answer>
  /** The other wallet says it's sent. */
  sent(network: NetworkId, id: string, hash: string): Promise<Answer>
  /** `id`: the one this page made. Nothing if our server doesn't know it. */
  comingAt(network: NetworkId, id: string, signal?: AbortSignal): Promise<Coming | undefined>
  /** Everything seen on its way to an address, and what just came. */
  coming(network: NetworkId, address: string, signal?: AbortSignal): Promise<Coming[]>
  testMoney(network: NetworkId, address: string): Promise<Answer>
  /** `from`: the oldest block that's still news to this wallet. */
  home(network: NetworkId, address: string, from?: number, signal?: AbortSignal): Promise<Home>
  /** The same answer without its history, which takes Stellar longer. */
  money(network: NetworkId, address: string, from?: number, signal?: AbortSignal): Promise<Home>
  history(network: NetworkId, address: string, before?: string, signal?: AbortSignal): Promise<History>
  /** Who an address is, if the public lists say. Fails if they can't be asked, which isn't the same as nobody. */
  known(address: string): Promise<KnownAddress | undefined>
  /** The coins wallets put on their lists, with whose they are. */
  coins(): Promise<ListedCoin[]>
  /** What can be swapped on the exchange right now, the deepest first. */
  traded(network: NetworkId, signal?: AbortSignal): Promise<Traded[]>
  /** What those cost today, by coin as mainnet names it. One that hardly anybody trades isn't in it. */
  quotes(): Promise<Record<string, Quote>>
  /** What a dollar buys in other money. */
  rates(): Promise<Rates>
  /** Every coin, stock and rate there is to look at, the same list for everybody. */
  market(signal?: AbortSignal): Promise<MarketList>
  /** What each place brings that money can lie at, and has brought. */
  ways(signal?: AbortSignal): Promise<WaysNow>
  /** What one of them cost over that time. Empty when nobody knows. */
  marketLine(thing: string, span: Span, signal?: AbortSignal): Promise<Point[]>
  /** The same in steps of so many minutes, the oldest first. `to`: only those from before that second. */
  candles(thing: string, step: Step, to?: number, signal?: AbortSignal): Promise<Candles>
  /** How much of it there is, who has it, and how far it went. */
  coinFacts(thing: string, signal?: AbortSignal): Promise<Facts>
  /** The last times somebody bought or sold it on Stellar. */
  coinTrades(thing: string, signal?: AbortSignal): Promise<Trades>
  /** Its logo. */
  marketLogo(thing: string): string
  chart(network: NetworkId, coin: string, span: Span, signal?: AbortSignal): Promise<Point[]>
  /** What moved at an address, and when. `last`: the newest thing they know of, so the answer has it too. */
  moves(network: NetworkId, address: string, last?: string, signal?: AbortSignal): Promise<Moves>
  /** In dollars, at a moment. */
  worth(network: NetworkId, coin: string, at: number): Promise<number | undefined>
  /** `guard`: whose wallet this is, for a server that has never met it. Stellar says if it's true. */
  collectibles(
    network: NetworkId,
    w: { owner: string; guard: string },
    signal?: AbortSignal,
  ): Promise<Collectibles>
  /** One from before our server was watching, or one they decided to keep. Says how many of theirs it found. */
  findCollectible(
    network: NetworkId,
    w: { owner: string; guard: string },
    p: { collection: string; number?: string },
  ): Promise<number>
  /** The same question, and nothing is added: what it would find, with their names and pictures. */
  seeCollectible(
    network: NetworkId,
    w: { owner: string; guard: string },
    p: { collection: string; number?: string },
    signal?: AbortSignal,
  ): Promise<Seen>
  /** Links to pictures it fetches for us, so whoever hosts them never learns who looked. */
  logo(network: NetworkId, coin: string): string
  /** The logo of a wallet somebody can connect. */
  walletLogo(id: string): string
  /** The icon that a connected site has at its own web address. */
  siteLogo(host: string): string
  /** Of whoever makes a way to earn. */
  wayLogo(by: string): string
  /** Wallets on phones. */
  phones: Phones
  /** Other people's sites. */
  sites: Sites
  picture(network: NetworkId, item: Pick<Item, 'collection' | 'id'>): string
  /** Every round that can be bet on now, and what each coin costs. */
  rounds(network: NetworkId, minutes?: number, signal?: AbortSignal): Promise<RoundsNow>
  inRound(network: NetworkId, round: Round, signal?: AbortSignal): Promise<InRound>
  /** The newest first, bet on or not. The public price is the same on both networks. */
  earlierRounds(coin: RoundCoin, minutes: number, signal?: AbortSignal): Promise<EarlierRound[]>
  /** Pays this guard's money out of a round that's over, for when our own part is late. Safe to repeat. */
  payRound(network: NetworkId, round: Round, guard: string): Promise<boolean>
  /** How somebody's trades ended, the newest first. No market keeps that. */
  ended(network: NetworkId, guard: string, signal?: AbortSignal): Promise<Ended[]>
  /** Everybody who trades: what they did, and what somebody chose to show about themselves. */
  people: People
  /** Sends an address what it couldn't take before. */
  collectRounds(network: NetworkId, owner: string): Promise<boolean>
  /** Which phones it can tell something while their app is closed. */
  reaches(): Promise<PhoneKind[]>
  /** `token`: the phone's number for that, from Apple or Google. Nothing to hear about: it forgets the phone. */
  tellPhone(p: Hears & { token: string; kind: PhoneKind; language: Language }): Promise<boolean>
  /** Every price this device waits for, all of it each time. Says which have gone off, by their names. */
  waits(p: Waits): Promise<Record<string, Went>>
  /** The public half of the key our messages to a browser are signed with. A browser wants it before it takes any. */
  messageKey(): Promise<string>
  /** The networks it can carry actions on right now. */
  ready(): Promise<Partial<Record<NetworkId, boolean>>>
}

/** `pass`: what this device got when its owner signed. It does only small things, and none with money. */
export interface People {
  live(signal?: AbortSignal): Promise<LiveNow>
  /** An address that isn't on Stillmine, or whose page is off. */
  stranger(address: string, signal?: AbortSignal): Promise<Stranger>
  board(network: NetworkId, days: BoardDays, signal?: AbortSignal): Promise<Board>
  /** What everybody with a page did this week. The device picks out whom they follow, so we're never asked about one. */
  lately(network: NetworkId, signal?: AbortSignal): Promise<Did[]>
  at(network: NetworkId, address: string, signal?: AbortSignal): Promise<AtPerson>
  own(network: NetworkId, w: { owner: string; guard: string }, signal?: AbortSignal): Promise<Own>
  /** Why a name can't be theirs. Nothing: it can. */
  name(network: NetworkId, owner: string, name: string, signal?: AbortSignal): Promise<NameWhy | undefined>
  say(network: NetworkId, said: Spoken): Promise<{ ok?: true; why?: NameWhy }>
  /** `false`: this device's pass is over, so it has to be signed. */
  off(network: NetworkId, pass: string): Promise<boolean>
  follow(network: NetworkId, pass: string, person: string, on: boolean): Promise<void>
  copied(network: NetworkId, c: { person: string; trade: string; hash: string }): Promise<void>
}

/** Long enough for a few of Stellar's blocks. */
const SLOW = 60_000

export function ourServer(base: string): OurServer {
  const ask = async (
    path: string,
    p: {
      body?: unknown
      ms?: number
      signal?: AbortSignal
      headers?: Record<string, string>
      /** It still arrives when this page is left right after. */
      keepalive?: boolean
    } = {},
  ) => {
    const limit = AbortSignal.timeout(p.ms ?? TIME.request)
    const body = p.body === undefined ? undefined : JSON.stringify(p.body)
    return fetch(`${base}${path}`, {
      signal: p.signal ? AbortSignal.any([p.signal, limit]) : limit,
      headers: p.headers,
      // What a header picks out is about one phone or one site, and our server may hold its answer back until there's
      // news. A browser lets the second window wait for the first one's answer, unless it's told not to keep any.
      ...(p.headers && { cache: 'no-store' as const }),
      // A browser refuses to send more than 64 kB that way.
      keepalive: p.keepalive && (body?.length ?? 0) < 60_000,
      ...(body !== undefined && {
        method: 'POST',
        headers: { ...p.headers, 'content-type': 'application/json' },
        body,
      }),
    })
  }
  /** 503 is an honest "not now" with its reason inside. Anything else that isn't fine is no answer. */
  const told = async <T>(r: Response): Promise<T> => {
    if (!r.ok && r.status !== 503) throw new Error(`Our server said ${r.status}`)
    return r.json() as Promise<T>
  }
  const good = async <T>(r: Response): Promise<T> => {
    if (!r.ok) throw new Error(`Our server said ${r.status}`)
    return r.json() as Promise<T>
  }
  /** Its number is never in an address, as those are written down along the way. */
  const phone = (network: NetworkId, number: string, what = '', p: Parameters<typeof ask>[1] = {}) =>
    ask(`/${network}/phone${what}`, { ...p, headers: { 'x-phone': number } })
  const tell = (what: string) => async (network: NetworkId, number: string) =>
    void (await good(await phone(network, number, what, { body: {}, keepalive: true })))
  const atSite = (network: NetworkId, site: string, what: string, body: object) =>
    ask(`/${network}/site${what}`, { body, ms: SLOW, keepalive: true, headers: { 'x-site': site } })
  /** `false`: it isn't there anymore. */
  const still = async (r: Promise<Response>) => {
    const answer = await r
    return answer.status === 404 ? false : good<{ ok: true }>(answer).then(() => true)
  }
  const give = (what: string) => async (network: NetworkId, number: string, body: unknown) => {
    const r = await phone(network, number, what, { body })
    return r.status !== 404 && !!(await good(r))
  }
  return {
    hand: async (job: Job) => told<Report>(await ask(`/${job.network}/actions`, { body: job })),
    ask: async (network, id) => {
      const r = await ask(`/${network}/actions/${id}`)
      return r.status === 404 ? undefined : good<Report>(r)
    },
    choose: async (network, id, body) => {
      const r = await ask(`/${network}/actions/${id}/way`, { body })
      if (!r.ok) throw new Error(`Our server said ${r.status}`)
    },
    open: async (network, body) => told(await ask(`/${network}/wallets`, { body })),
    tidy: async (network, body) => told(await ask(`/${network}/tidy`, { body, ms: SLOW })),
    allow: async (network, body) => told(await ask(`/${network}/allow`, { body, ms: SLOW })),
    lock: async (network, body) => told(await ask(`/${network}/lock`, { body, ms: SLOW })),
    change: async (network, body) => told(await ask(`/${network}/changes`, { body, ms: SLOW })),
    coin: async (network, coin) => told(await ask(`/${network}/coins`, { body: { coin }, ms: SLOW })),
    renewals: async (network, address) => good(await ask(`/${network}/renewals/${address}`)),
    safes: async (network, guard) => good(await ask(`/${network}/safes/${guard}`)),
    leaveCode: async (network, place, code) => {
      const r = await ask(`/${network}/pairs/${place}`, { body: code })
      return r.status === 409 ? false : good<{ ok: true }>(r).then(() => true)
    },
    codeAt: async (network, place) => {
      const r = await ask(`/${network}/pairs/${place}`)
      return r.status === 404 ? undefined : good<PairedCode>(r)
    },
    changed: async (network, id) => {
      const r = await ask(`/${network}/changes/${id}`)
      return r.status === 404 ? undefined : good<Changed>(r)
    },
    callOff: async (network, id) => void (await ask(`/${network}/changes/${id}/off`, { body: {} })),
    permissions: async (network, owner) => good<Known>(await ask(`/${network}/permissions/${owner}`)),
    announce: async (network, body) => told(await ask(`/${network}/across`, { body, keepalive: true })),
    sent: async (network, id, hash) =>
      told(await ask(`/${network}/across/${id}`, { body: { hash }, keepalive: true })),
    comingAt: async (network, id, signal) => {
      const r = await ask(`/${network}/across/${id}`, { signal })
      return r.status === 404 ? undefined : good<Coming>(r)
    },
    coming: async (network, address, signal) => good(await ask(`/${network}/coming/${address}`, { signal })),
    testMoney: async (network, address) =>
      told(await ask(`/${network}/test-money`, { body: { address }, ms: SLOW })),
    home: async (network, address, from = 0, signal) =>
      good(await ask(`/${network}/home/${address}?from=${from}`, { signal })),
    money: async (network, address, from = 0, signal) =>
      good(await ask(`/${network}/money/${address}?from=${from}`, { signal })),
    history: async (network, address, before, signal) =>
      good(await ask(`/${network}/history/${address}${before ? `?before=${before}` : ''}`, { signal })),
    known: async (address) =>
      (await good<Record<string, KnownAddress>>(await ask(`/known/${nearby(address)}`)))[address],
    coins: async () => good(await ask('/coins')),
    traded: async (network, signal) => good(await ask(`/${network}/traded`, { signal })),
    quotes: async () => good(await ask('/quotes')),
    moves: async (network, address, last, signal) =>
      good(await ask(`/${network}/moves/${address}${last ? `?last=${last}` : ''}`, { ms: SLOW, signal })),
    rates: async () => good(await ask('/rates')),
    market: async (signal) => good(await ask('/market', { signal })),
    ways: async (signal) => good(await ask('/ways', { signal })),
    marketLine: async (thing, span, signal) =>
      good(await ask(`/market/line/${encodeURIComponent(thing)}?span=${span}`, { signal })),
    candles: async (thing, step, to, signal) =>
      good(
        await ask(`/market/candles/${encodeURIComponent(thing)}?step=${step}${to ? `&to=${to}` : ''}`, {
          signal,
        }),
      ),
    coinFacts: async (thing, signal) =>
      good(await ask(`/market/coin/${encodeURIComponent(thing)}`, { signal })),
    coinTrades: async (thing, signal) =>
      good(await ask(`/market/trades/${encodeURIComponent(thing)}`, { signal })),
    marketLogo: (thing) => `${base}/market/logo/${encodeURIComponent(thing)}`,
    chart: async (network, coin, span, signal) =>
      good(await ask(`/${network}/chart?coin=${coin}&span=${span}`, { ms: SLOW, signal })),
    worth: async (network, coin, at) =>
      (await good<{ usd?: number }>(await ask(`/${network}/worth?coin=${coin}&at=${at}`))).usd,
    collectibles: async (network, w, signal) =>
      good(await ask(`/${network}/collectibles/${w.owner}?guard=${w.guard}`, { ms: SLOW, signal })),
    findCollectible: async (network, { owner, guard }, body) =>
      (
        await good<{ found: number }>(
          await ask(`/${network}/collectibles/${owner}`, { body: { ...body, guard }, ms: SLOW }),
        )
      ).found,
    seeCollectible: async (network, { owner, guard }, p, signal) =>
      good(
        await ask(`/${network}/collectibles/${owner}`, {
          ...{ body: { ...p, guard, look: true }, ms: SLOW },
          ...(signal && { signal }),
        }),
      ),
    logo: (network, coin) => `${base}/${network}/logo/${coin}`,
    walletLogo: (id) => `${base}/wallet-logo/${id}`,
    siteLogo: (host) => `${base}/site-logo/${encodeURIComponent(host)}`,
    wayLogo: (by) => `${base}/way-logo/${by}`,
    phones: {
      apps: async (network, what = 'switch') =>
        good<PhoneApp[]>(await ask(`/${network}/phone-apps?for=${what}`)),
      start: async (network, what = 'switch') =>
        good(await ask(`/${network}/phones`, { body: { for: what } })),
      at: async (network, number, signal) => good<OnPhone>(await phone(network, number, '', { signal })),
      switch: give('/switch'),
      undo: give('/undo'),
      bring: give('/bring'),
      again: tell('/again'),
      stop: tell('/stop'),
      end: tell('/end'),
    },
    sites: {
      start: async (network, body) => {
        const r = await ask(`/${network}/sites`, { body, ms: SLOW })
        return r.status === 410 ? 'old' : r.status === 429 ? 'full' : good<{ site: string }>(r)
      },
      look: async (network, ids, signal) => {
        const which = ids.map(({ id, seen }) => `${id}:${seen}`).join()
        const r = await ask(`/${network}/sites`, { signal, ms: SLOW, headers: { 'x-sites': which } })
        const all = await good<(AtSite & { id: string; seen: number })[]>(r)
        const at = Date.now()
        return all.map((s) =>
          s.at === 'here' ? { ...s, asks: s.asks.map(({ left, ...a }) => ({ ...a, until: at + left })) } : s,
        )
      },
      decide: (network, site, yes) => still(atSite(network, site, yes ? '/yes' : '/no', {})),
      answer: (network, site, id, a) => still(atSite(network, site, '/answer', { ask: id, ...a })),
      end: async (network, site) => void (await still(atSite(network, site, '/end', {}))),
    },
    picture: (network, { collection, id }) =>
      `${base}/${network}/picture/${collection}/${id.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`,
    rounds: async (network, minutes, signal) =>
      good(await ask(`/${network}/rounds${minutes ? `?minutes=${minutes}` : ''}`, { signal })),
    inRound: async (network, round, signal) =>
      good(await ask(`/${network}/rounds/${roundName(round)}/who`, { signal })),
    earlierRounds: async (coin, minutes, signal) =>
      good(await ask(`/rounds/${coin}/${minutes}/earlier`, { signal })),
    payRound: async (network, round, guard) =>
      (await ask(`/${network}/rounds/${roundName(round)}/pay/${guard}`, { body: {}, ms: SLOW })).ok,
    ended: async (network, guard, signal) =>
      (await good<{ ended: Ended[] }>(await ask(`/${network}/trades/${guard}`, { signal }))).ended,
    people: {
      live: async (signal) => good(await ask('/social/live', { signal })),
      stranger: async (address, signal) => good(await ask(`/social/person/${address}`, { signal })),
      board: async (network, days, signal) =>
        good(await ask(`/${network}/people/board?days=${days}`, { signal })),
      lately: async (network, signal) =>
        (await good<{ list: Did[] }>(await ask(`/${network}/people/lately`, { signal }))).list,
      at: async (network, address, signal) => {
        const r = await ask(`/${network}/people/${address}`, { signal, ms: SLOW })
        return r.status === 404 ? 'gone' : good(r)
      },
      own: async (network, { owner, guard }, signal) =>
        good(await ask(`/${network}/people/own/${owner}?guard=${guard}`, { signal, ms: SLOW })),
      name: async (network, owner, name, signal) =>
        (
          await good<{ why?: NameWhy }>(
            await ask(`/${network}/people/name?of=${owner}&is=${encodeURIComponent(name)}`, { signal }),
          )
        ).why,
      say: async (network, body) => good(await ask(`/${network}/people/say`, { body, ms: SLOW })),
      off: async (network, pass) => {
        const r = await ask(`/${network}/people/off`, { body: {}, headers: { 'x-pass': pass } })
        return r.status === 403 ? false : good<{ ok: true }>(r).then(() => true)
      },
      follow: async (network, pass, person, on) =>
        void (await ask(`/${network}/people/follow`, {
          ...{ body: { person, on }, headers: { 'x-pass': pass }, keepalive: true },
        })),
      copied: async (network, body) =>
        void (await ask(`/${network}/people/copied`, { body, keepalive: true })),
    },
    collectRounds: async (network, owner) =>
      (await ask(`/${network}/rounds/collect/${owner}`, { body: {}, ms: SLOW })).ok,
    reaches: async () => (await good<{ messages?: PhoneKind[] }>(await ask('/health'))).messages ?? [],
    tellPhone: async (body) =>
      (await told<{ ok: boolean }>(await ask('/messages', { body, keepalive: true }))).ok,
    waits: async (body) =>
      (await good<{ went: Record<string, Went> }>(await ask('/alerts', { body, keepalive: true }))).went,
    messageKey: async () => (await good<{ key: string }>(await ask('/messages/key'))).key,
    ready: async () =>
      (await good<{ networks: Partial<Record<NetworkId, boolean>> }>(await ask('/health'))).networks,
  }
}

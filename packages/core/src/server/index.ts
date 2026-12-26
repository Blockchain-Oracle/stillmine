/** Everything the wallet asks our own server. If it doesn't answer, the wallet asks Stellar itself. */
import type { Announced, Coming } from '../across/coming.ts'
import type { Known } from '../bring/look.ts'
import type { PairedCode } from '../change/pair.ts'
import { type NetworkId, TIME } from '../config/index.ts'
import type { Item, Job, Reason } from '../flow/action.ts'
import type { Report, Server } from '../flow/engine.ts'
import type { Rates } from '../prefs/index.ts'
import type { Collectibles } from '../read/collectibles.ts'
import type { History, Home } from '../read/home.ts'
import { type KnownAddress, type ListedCoin, nearby } from '../read/known.ts'
import type { Point, Span } from '../read/price.ts'
import type { OnPhone, PhoneApp, Phones } from './phone.ts'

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
}

export interface OurServer extends Server {
  /** Opens a new address and makes its guard. Safe to repeat. */
  open(network: NetworkId, p: { owner: string; first: string }): Promise<Answer>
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
  /** Don't start it anymore, if it hasn't. */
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
  /** What a dollar buys in other money. */
  rates(): Promise<Rates>
  chart(network: NetworkId, coin: string, span: Span, signal?: AbortSignal): Promise<Point[]>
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
  /** Links to pictures it fetches for us, so whoever hosts them never learns who looked. */
  logo(network: NetworkId, coin: string): string
  /** The logo of a wallet somebody can connect. */
  walletLogo(id: string): string
  /** Wallets on phones. */
  phones: Phones
  picture(network: NetworkId, item: Pick<Item, 'collection' | 'id'>): string
  /** The networks it can carry actions on right now. */
  ready(): Promise<Partial<Record<NetworkId, boolean>>>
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
    return fetch(`${base}${path}`, {
      signal: p.signal ? AbortSignal.any([p.signal, limit]) : limit,
      headers: p.headers,
      keepalive: p.keepalive,
      ...(p.body !== undefined && {
        method: 'POST',
        headers: { ...p.headers, 'content-type': 'application/json' },
        body: JSON.stringify(p.body),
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
    rates: async () => good(await ask('/rates')),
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
    logo: (network, coin) => `${base}/${network}/logo/${coin}`,
    walletLogo: (id) => `${base}/wallet-logo/${id}`,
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
    picture: (network, { collection, id }) =>
      `${base}/${network}/picture/${collection}/${id.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`,
    ready: async () =>
      (await good<{ networks: Partial<Record<NetworkId, boolean>> }>(await ask('/health'))).networks,
  }
}

/** Everything the wallet asks our own server. If it doesn't answer, the wallet asks Stellar itself. */
import type { Known } from '../bring/look.ts'
import type { PairedCode } from '../change/pair.ts'
import { type NetworkId, TIME } from '../config/index.ts'
import type { Job, Reason } from '../flow/action.ts'
import type { Report, Server } from '../flow/engine.ts'
import type { History, Home } from '../read/home.ts'

export * from './live.ts'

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
  testMoney(network: NetworkId, address: string): Promise<Answer>
  /** `from`: the oldest block that's still news to this wallet. */
  home(network: NetworkId, address: string, from?: number, signal?: AbortSignal): Promise<Home>
  history(network: NetworkId, address: string, before?: string, signal?: AbortSignal): Promise<History>
  /** The networks it can carry actions on right now. */
  ready(): Promise<Partial<Record<NetworkId, boolean>>>
}

/** Long enough for a few of Stellar's blocks. */
const SLOW = 60_000

export function ourServer(base: string): OurServer {
  const ask = async (path: string, p: { body?: unknown; ms?: number; signal?: AbortSignal } = {}) => {
    const limit = AbortSignal.timeout(p.ms ?? TIME.request)
    return fetch(`${base}${path}`, {
      signal: p.signal ? AbortSignal.any([p.signal, limit]) : limit,
      ...(p.body !== undefined && {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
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
  return {
    hand: async (job: Job) => told<Report>(await ask(`/${job.network}/actions`, { body: job })),
    ask: async (network, id) => {
      const r = await ask(`/${network}/actions/${id}`)
      return r.status === 404 ? undefined : good<Report>(r)
    },
    open: async (network, body) => told(await ask(`/${network}/wallets`, { body })),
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
    testMoney: async (network, address) =>
      told(await ask(`/${network}/test-money`, { body: { address }, ms: SLOW })),
    home: async (network, address, from = 0, signal) =>
      good(await ask(`/${network}/home/${address}?from=${from}`, { signal })),
    history: async (network, address, before, signal) =>
      good(await ask(`/${network}/history/${address}${before ? `?before=${before}` : ''}`, { signal })),
    ready: async () =>
      (await good<{ networks: Partial<Record<NetworkId, boolean>> }>(await ask('/health'))).networks,
  }
}

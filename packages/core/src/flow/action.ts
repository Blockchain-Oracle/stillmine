/**
 * The life of anything the wallet does with money, from the moment it's approved until Stellar has decided. One set
 * of rules for every action on every surface. No network, no clock and no screen in here: only what may follow what.
 *
 *   handing → waiting → checking → done
 *                                → failed
 *
 * Two rules carry the weight. "It happened" beats everything, even an earlier "failed". "It didn't happen" is only
 * believed from Stellar itself, after every approval given for the action has ended.
 */
import { type NetworkId, TIME } from '../config/index.ts'

/** How anyone can find out whether it happened, asking only Stellar. */
export type Proof =
  /** The guard writes down each action number it has carried out. */
  | { by: 'mark'; guard: string; made: number; random: string; until: number }
  /** Stellar writes down each approval it has accepted. For the few calls that carry no number. */
  | { by: 'approval'; who: string; nonce: string; until: number }

/** What our server is asked to carry. It holds a finished approval, so carrying it twice changes nothing. */
export interface Job {
  id: string
  network: NetworkId
  /** The call, then the approvals for it, as Stellar's own bytes in base64. */
  call: string
  approvals: string[]
  proof: Proof
}

/** What the person asked for, in the words a row and a receipt need. Amounts are in the coin's smallest unit. */
export interface Send {
  kind: 'send'
  coin: { id: string; code: string }
  amount: string
  to: string
  /** The address is new, and this payment opens it. */
  opens?: boolean
}
export type What = Send

/** Why it was refused. `code` picks the words, `detail` keeps Stellar's own for "See details". */
export interface Reason {
  code: ReasonCode
  detail?: string
}
export type ReasonCode =
  | 'too-little'
  | 'opens-with-more'
  | 'not-accepted'
  | 'blocked'
  | 'too-old'
  | 'not-allowed'
  | 'key-removed'
  | 'renew'
  | 'busy'
  | 'limit'
  | 'other'

export interface Balance {
  /** "native", or "CODE:ISSUER". */
  id: string
  /** Smallest units. */
  units: string
}

export interface Ending {
  block: number
  /** Its public record. */
  hash?: string
  /** What the address held right after, read from that same block. */
  balances?: Balance[]
}

export interface Action {
  /** The action's own number. The same on every try, and the guard accepts it once. */
  id: string
  network: NetworkId
  owner: string
  what: What
  /** The latest try. */
  job: Job
  /** The last block in which any approval ever given for this action could be used. */
  until: number
  /** When it was first approved, and when the present step began. */
  at: number
  since: number
  state: 'handing' | 'waiting' | 'checking' | 'done' | 'failed'
  /** Our server has passed it to Stellar. */
  sent?: string
  /** Somebody said no. Not final until the state says failed. */
  no?: Reason
  /** Refused by our server's last check, so it never reached Stellar. */
  early?: boolean
  /** Someone said it was already carried out. It's never called failed after that, only looked up. */
  already?: boolean
  /** Failed, and every approval has ended too: nothing can change it anymore. */
  final?: boolean
  end?: Ending
}

export type Event =
  /** Our server has written it down. Closing the wallet changes nothing from here. */
  | { type: 'taken' }
  | { type: 'sent'; hash: string }
  | ({ type: 'happened' } & Ending)
  /** `public`: it was in a block, so anyone could send the same approval again until it ends. */
  | { type: 'refused'; reason: Reason; public: boolean }
  /** The guard says this number was already carried out: it paid. The wallet goes to look it up. */
  | { type: 'already' }
  /** Stellar itself: not carried out so far. `over`: every approval has ended, so it never will be. */
  | { type: 'not-seen'; over: boolean }

export function begin(p: Pick<Action, 'network' | 'owner' | 'what' | 'job'>, now: number): Action {
  const { network, owner, what, job } = p
  return {
    id: job.id,
    network,
    owner,
    what,
    job,
    until: job.proof.until,
    at: now,
    since: now,
    state: 'handing',
  }
}

/** Another try of the same action. The same number, so the first try and this one can't both pay. */
export function again(a: Action, job: Job, now: number): Action {
  if (job.id !== a.id) throw new Error('Another try must keep the action’s number')
  if (a.state !== 'failed') throw new Error('Only something that failed can be tried again')
  return { ...begin({ ...a, job }, now), at: a.at, until: Math.max(a.until, job.proof.until) }
}

export const isRunning = (a: Action) => a.state !== 'done' && a.state !== 'failed'

/** Our server said it never sent this. Believed, but looked at once more when the approval has ended. */
export const needsLastLook = (a: Action) => a.state === 'failed' && !a.final

export function after(a: Action, e: Event, now: number): Action {
  if (e.type === 'happened') {
    const { type: _, ...found } = e
    // Stellar's mark gives the block, our server the balances and the record. Whichever comes second fills in.
    const end = { ...a.end, ...definite(found) } as Ending
    const { no: _no, early: _early, final: _final, ...rest } = a
    return a.state === 'done' ? { ...a, end } : { ...rest, state: 'done', since: now, end }
  }
  if (needsLastLook(a) && e.type === 'not-seen' && e.over) return { ...a, final: true }
  if (!isRunning(a)) return a
  const checking = { state: 'checking', since: a.state === 'checking' ? a.since : now } as const
  switch (e.type) {
    case 'taken':
      return a.state === 'handing' ? { ...a, state: 'waiting', since: now } : a
    case 'sent':
      // Sent again as a new transaction: the wait began with the first one.
      if (a.sent) return a.sent === e.hash ? a : { ...a, sent: e.hash }
      return { ...a, state: a.state === 'handing' ? 'waiting' : a.state, sent: e.hash, since: now }
    case 'already':
      return { ...a, ...checking, already: true }
    case 'refused':
      return { ...a, ...checking, no: e.reason, early: !e.public && !a.sent }
    case 'not-seen':
      if (a.already) return a
      if (e.over) return { ...a, state: 'failed', since: now, final: true }
      // Never sent, and Stellar hasn't seen it: nobody else has the approval.
      return a.early ? { ...a, state: 'failed', since: now } : a
  }
}

const definite = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>

/** What the person sees right now. Time only changes the words, never what's true. */
export type Look = 'handing' | 'offline' | 'waiting' | 'confirming' | 'slow' | 'still' | 'done' | 'failed'

export function look(a: Action, now: number, online = true): Look {
  if (a.state === 'done' || a.state === 'failed') return a.state
  const waited = now - a.since
  if (a.state === 'handing' && !online) return 'offline'
  if (a.state === 'checking' && !a.early) return 'still'
  if (waited >= TIME.still) return 'still'
  if (waited >= TIME.slow) return 'slow'
  if (a.state === 'handing') return 'handing'
  return a.sent ? 'confirming' : 'waiting'
}

/** Our server has it, so it carries on by itself. */
export const canClose = (a: Action) => a.state !== 'handing'

/** Well inside the time the guard still knows the number. Later it's a new action, after looking the old one up. */
export const canRetry = (a: Action, now: number) => a.state === 'failed' && now - a.at < TIME.retry

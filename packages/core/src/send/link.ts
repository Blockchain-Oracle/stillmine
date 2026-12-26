/**
 * Money by link, from both ends. What became of a link is always read from Stellar: our server isn't asked, and neither
 * is the link. Loads Stellar's library.
 */
import { Keypair } from '@stellar/stellar-sdk'
import {
  dueHome,
  helperNow,
  inside,
  type Landed,
  Refused,
  rescue,
  rescuing,
  type Stellar,
  send,
  type Try,
  takingOut,
} from '../chain/index.ts'
import type { Action } from '../flow/action.ts'
import type { Keys } from '../keys/derive.ts'
import { fromUnits, toUnits } from '../money.ts'
import type { Take } from '../people/links.ts'
import { type Story, story } from '../read/helpers.ts'
import { helperKey } from './index.ts'

/** What a link holds, or held. */
export interface Held {
  address: string
  /** Whose money it is, until it's taken. */
  by: string
  coin: { id: string; code: string }
  /** Decimal text. While it's open: what's really there now, which can be less than what was sent. */
  amount: string
  /** When it goes back. */
  until: number
  /** `gone`: nothing is there any more, and the public record hasn't said why yet. */
  state: 'open' | 'taken' | 'back' | 'gone'
  /** Who took it, and when it ended. */
  to?: string
  over?: number
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const keyOf = (t: Pick<Take, 'key'>) => Keypair.fromRawEd25519Seed(t.key)

/** The history is a few seconds behind. */
const LOOK = 1_500
/** A try that lands says so in about five seconds. */
const QUIET = 8_000
/** Looks at a history that still calls it open, after the money has left. */
const LOOKS = 8

const held = (address: string, s: Story): Held | undefined =>
  s.link === undefined
    ? undefined
    : {
        ...{ address, by: s.by, coin: s.coin, amount: s.amount, until: s.link },
        state: s.end === 'paid' ? 'taken' : s.end,
        ...(s.to && { to: s.to }),
        ...(s.over && { over: s.over }),
      }
async function told(stellar: Stellar, address: string, signal?: AbortSignal) {
  const s = await story(stellar.network, address, undefined, signal)
  return s && held(address, s)
}
/**
 * Looks a link up. The history knows whose it was and how it ended, and the address itself what's in it now: whoever has
 * the link could have taken some of it in any program. Nothing: Stellar has never seen money there, or not yet. Fails if
 * Stellar can't be reached.
 */
export async function lookAt(stellar: Stellar, t: Pick<Take, 'key'>, signal?: AbortSignal) {
  const address = keyOf(t).publicKey()
  const h = await told(stellar, address, signal)
  if (h?.state !== 'open') return h
  const there = inside(h.coin.id, await helperNow(stellar, { helper: address, coin: h.coin.id }))
  if (!there) return { ...h, state: 'gone' as const }
  return there < toUnits(h.amount) ? { ...h, amount: fromUnits(there) } : h
}

export type Took =
  /** It's in their wallet. */
  | { type: 'taken'; hash?: string }
  /** Somebody took it first, or it went home. */
  | { type: 'gone'; now: Held }
  /** Certain: it's still there, and our try can't land any more. */
  | { type: 'still-there'; why?: string }

/** The address behind a link, and what should be there. */
interface Place {
  address: string
  coin: string
  units: bigint
}
type End = { mine: Landed } | { now: Held | undefined } | { left: true; why?: string }

/**
 * What became of an address after a try to empty it: what the try itself says, or who else got there. When two try in the
 * same second, Stellar forgets one of them without a word, so waiting for its answer alone would take minutes. `left`:
 * the address itself was read after the last block the try could land in, and the money is there. `now` without anything:
 * it's gone, and the history doesn't say how. No `tried`: it was gone before anything was sent.
 */
async function ending(stellar: Stellar, p: Place, tried?: Try): Promise<End> {
  let mine: Landed | undefined
  let refused: string | undefined
  let last = tried?.last
  if (tried)
    await Promise.race([
      send(stellar, tried.t).then(
        (landed) => {
          mine = landed
        },
        (e) => {
          if (!(e instanceof Refused)) return
          refused = e.detail
          last = undefined
        },
      ),
      wait(QUIET),
    ])
  for (let empty = 0; ; ) {
    if (mine) return { mine }
    const [now, there] = await Promise.all([
      told(stellar, p.address).catch(() => undefined),
      helperNow(stellar, { helper: p.address, coin: p.coin }).catch(() => undefined),
    ])
    if (mine) return { mine }
    if (now && now.state !== 'open') return { now }
    if (there && inside(p.coin, there) < p.units) {
      if (++empty > LOOKS) return { now: undefined }
    } else if (there) {
      // A refused try is over. If somebody else's went first, their block is this one or the next.
      last ??= there.block + 1
      if (there.block > last) return { left: true, ...(refused && { why: refused }) }
    }
    await wait(LOOK)
  }
}
/** A speck of the coin landed between looking and closing, and Stellar only closes a coin's line that's empty. */
const speckCame = (e: End) => 'left' in e && /invalid_limit/i.test(e.why ?? '')

/**
 * Takes it into `to`. An answer can get lost on the way back, so if there's none, Stellar itself has the word. Fails only
 * while nothing has been sent.
 */
export async function take(stellar: Stellar, t: Pick<Take, 'key'>, h: Held, to: string): Promise<Took> {
  const key = keyOf(t)
  const units = toUnits(h.amount)
  const what = { coin: h.coin.id, amount: units.toString(), owner: h.by }
  const place = { address: h.address, coin: h.coin.id, units }
  let end = await ending(stellar, place, await takingOut(stellar, key, what, to))
  if (speckCame(end)) {
    end = await ending(stellar, place, await takingOut(stellar, key, what, to, false))
    // The bit of XLM is its sender's. If this doesn't get there, it's on their Home as something left behind.
    if ('mine' in end)
      void rescue(stellar, { helper: h.address, owner: h.by, coin: h.coin.id }, key, 'back').catch(
        () => undefined,
      )
  }
  if ('mine' in end) return { type: 'taken', hash: end.mine.hash }
  if ('left' in end) return { type: 'still-there', ...(end.why && { why: end.why }) }
  if (end.now?.to === to) return { type: 'taken' }
  return { type: 'gone', now: end.now ?? { ...h, state: 'gone' } }
}

/** `gone`: it isn't there, and the public record hasn't said yet who has it. */
export type Cancelled = 'home' | 'taken' | 'gone' | 'still-there'
/**
 * Somebody may take it in the very same second. Then only one of the two lands, and this says which. The keys are only
 * needed until this returns: they make the link's own key, and can be wiped before anything is sent.
 */
export function takeBack(
  stellar: Stellar,
  s: { address: string; coin: string; units: bigint; owner: string; number: string },
  keys: Keys,
): () => Promise<Cancelled> {
  const e = { helper: s.address, owner: s.owner, coin: s.coin }
  const key = helperKey(keys, s.number)
  const back = async (closes: boolean) => {
    const made = await rescuing(stellar, e, key, 'back', closes)
    // An address that's open but empty still has his bit of XLM. That comes home, and the money didn't.
    const all = !!made && made.units >= s.units
    return { all, end: await ending(stellar, { ...s, units: made?.units ?? s.units }, made) }
  }
  const done = (async () => {
    const first = await back(true)
    return speckCame(first.end) ? back(false) : first
  })()
  // Whoever asks hears it. Until then it isn't an accident.
  done.catch(() => undefined)
  return async () => {
    const { all, end } = await done
    if ('left' in end) return all ? 'still-there' : 'taken'
    if ('mine' in end) return all ? 'home' : 'taken'
    // Nobody is accused of taking it before the public record says so.
    return !end.now ? 'gone' : end.now.state === 'back' ? 'home' : 'taken'
  }
}

/**
 * The sender's own device brings it home, with the papers signed when it was sent. `true`: nothing is there any more, so
 * it needn't be looked at again.
 */
export async function bringHome(stellar: Stellar, a: Action): Promise<'back' | 'gone' | undefined> {
  const { link } = a.job
  if (!link) return 'gone'
  const due = await dueHome(stellar, { ...link, owner: a.owner })
  if (due === 'over') return 'gone'
  if (typeof due === 'string') return undefined
  await send(stellar, due)
  return 'back'
}

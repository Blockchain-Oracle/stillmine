/** Finishing a payment to an exchange without our server: from the papers, or with the passkey. */
import {
  helperNow,
  isEmpty,
  lastFinish,
  Refused,
  rescue,
  type Stellar,
  sendPaper,
  whyStuck,
} from '../chain/index.ts'
import type { Action, Event, Memo, Onward, Way } from '../flow/action.ts'
import type { Keys } from '../keys/derive.ts'
import { story } from '../read/helpers.ts'
import { helperKey } from './index.ts'

/**
 * What to do with it now. Nothing while the person hasn't chosen. After about an hour it can only go home, whatever
 * was chosen: by then they may have paid another way.
 */
export const wayNow = (
  a: Pick<Action, 'way' | 'stuck' | 'byHand'>,
  { from }: Pick<Onward, 'from'>,
  block: number,
): Way | undefined =>
  a.byHand ? undefined : block > lastFinish(from) ? 'back' : (a.way ?? (a.stuck ? undefined : 'finish'))

/** Looks how it stands, and sends the next paper if it's time. */
export async function goOn(stellar: Stellar, a: Action): Promise<Event | undefined> {
  const o = a.job.onward
  if (!o) return undefined
  const at = await helperNow(stellar, o)
  if (isEmpty(o, at)) {
    // Closed, or not there yet. The public record knows which, and how it ended.
    const s = await story(stellar.network, o.helper, a.owner)
    return !s || s.end === 'open'
      ? undefined
      : { type: 'ended', way: s.end === 'paid' ? 'finish' : 'back', hash: s.hash }
  }
  const way = wayNow(a, o, at.block)
  if (!way) return undefined
  try {
    const sent = await sendPaper(stellar, o, a.owner, way)
    if (sent === 'closed' || sent === 'wait') return undefined
    return { type: 'ended', way, hash: sent.hash, block: sent.block }
  } catch (e) {
    if (!(e instanceof Refused)) throw e
    return whyStuck(way, e.detail)
  }
}

export interface Stranded {
  helper: string
  /** The payment's own number, in hex. */
  number: string
  coin: string
  amount?: string
  to?: string
  memo?: Memo
}

/** With the passkey, when no paper can do it anymore or all of them are gone. */
export async function byHand(
  stellar: Stellar,
  owner: string,
  s: Stranded,
  keys: Keys,
  way: Way,
): Promise<Event | undefined> {
  const done = await rescue(stellar, { ...s, owner }, helperKey(keys, s.number), way)
  return done && { type: 'ended', way, hash: done.hash, block: done.block }
}

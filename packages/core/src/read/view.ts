/** What a screen shows for something read from Stellar. One answer for the website, the extension and the phone. */
import { msg } from '@lingui/core/runtime-macro'
import { TIME } from '../config/index.ts'
import { locale, say } from '../say.ts'
import type { Account } from './index.ts'

interface Asked {
  data: Account | undefined
  error: unknown
  /** "paused" is the library's word for waiting until there's a connection. */
  fetchStatus: 'fetching' | 'paused' | 'idle'
  dataUpdatedAt: number
}

/** The clock and the connection, as the device sees them now. */
export interface Around {
  now: number
  online: boolean
}

/** The quiet line for something that may be old. Nothing is said while everything is fine. */
export function notesFor(
  q: Omit<Asked, 'data'> & { data?: unknown },
  { now, online }: Around,
  /** They read through a server of their own, so it isn't Stellar that's silent. */
  own?: boolean,
): string[] {
  if (!q.data) return []
  const updated = say(msg`Updated ${{ time: clock(q.dataUpdatedAt, now) }}`)
  // Only the device knows if it's offline. A request that failed could just as well be Stellar's side.
  if (!online || q.fetchStatus === 'paused') return [`${say(msg`You’re offline.`)} ${updated}`]
  if (q.error) return own ? [updated] : [`${say(msg`Couldn’t reach Stellar.`)} ${updated}`]
  return now - q.dataUpdatedAt > TIME.old ? [updated] : []
}

export type AccountView =
  | { kind: 'loading' }
  /** Nothing saved and no way to ask. Never drawn as an empty account. */
  | { kind: 'missing'; title: string; text: string; retry: boolean }
  | { kind: 'ready'; account: Account; notes: string[] }

/** On the person's own clock, 24 hours or 12. */
export const time = (at: number) =>
  new Date(at).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })
/** The time if it's today, else the day: a time alone would make last week's balance look like this morning's. */
export const clock = (at: number, now: number) => {
  const d = new Date(at)
  if (d.toDateString() === new Date(now).toDateString()) return time(at)
  const thisYear = d.getFullYear() === new Date(now).getFullYear()
  return d.toLocaleDateString(locale(), {
    month: 'short',
    ...(thisYear ? { day: 'numeric' } : { year: 'numeric' }),
  })
}

export function accountView(q: Asked, { now, online }: Around): AccountView {
  const offline = !online || q.fetchStatus === 'paused'
  if (!q.data) {
    if (offline)
      return {
        kind: 'missing',
        title: say(msg`You’re offline`),
        text: say(msg`This balance hasn’t been loaded on this device before.`),
        retry: online,
      }
    if (q.error)
      return {
        kind: 'missing',
        title: say(msg`Couldn’t reach Stellar`),
        text: say(msg`The money is fine. We just couldn’t read it.`),
        retry: true,
      }
    return { kind: 'loading' }
  }
  const notes = notesFor(q, { now, online })
  if (!q.data.opened)
    notes.push(say(msg`Nobody has sent this address any XLM yet. It opens with its first payment.`))
  return { kind: 'ready', account: q.data, notes }
}

/** What a screen shows for something read from Stellar. One answer for the website, the extension and the phone. */
import { TIME } from '../config/index.ts'
import { type Account, ReadError } from './index.ts'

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

export type AccountView =
  | { kind: 'loading' }
  /** Nothing saved and no way to ask. Never drawn as an empty account. */
  | { kind: 'missing'; title: string; text: string; retry: boolean }
  | { kind: 'ready'; account: Account; notes: string[] }

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export function accountView(q: Asked, { now, online }: Around): AccountView {
  const offline =
    !online || q.fetchStatus === 'paused' || (q.error instanceof ReadError && q.error.problem === 'offline')
  if (!q.data) {
    if (offline)
      return {
        kind: 'missing',
        title: 'You’re offline',
        text: 'This balance hasn’t been loaded on this device before.',
        retry: online,
      }
    if (q.error)
      return {
        kind: 'missing',
        title: 'Couldn’t reach Stellar',
        text: 'The money is fine. We just couldn’t read it.',
        retry: true,
      }
    return { kind: 'loading' }
  }
  const updated = `Updated ${clock(q.dataUpdatedAt)}`
  const notes: string[] = []
  if (offline) notes.push(`You’re offline. ${updated}`)
  else if (q.error) notes.push(`Couldn’t reach Stellar. ${updated}`)
  else if (now - q.dataUpdatedAt > TIME.old) notes.push(updated)
  if (!q.data.opened) notes.push('Nobody has sent this address any XLM yet. It opens with its first payment.')
  return { kind: 'ready', account: q.data, notes }
}

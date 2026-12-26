/**
 * A wallet for other networks on somebody's phone, reached through our server. It asks that wallet, because a phone stops
 * our page while its owner is in there. This only shows how far it is, and a page that was closed carries on from there.
 */
import type { NetworkId, OtherId } from '../config/index.ts'
import { hear, PACE, wait } from '../server/hear.ts'
import type { OurServer, ToBring } from '../server/index.ts'
import { type Bringing, OtherError } from './bring.ts'

/** Connecting one, while its page is open. `uri` opens their wallet. `nos`: how often they've said no. */
export interface Connecting {
  uri?: string
  /** Our server isn't answering. It's asked again by itself. */
  silent?: boolean
  nos?: number
}
export interface Connected {
  phone: string
  address: string
  name: string
  app?: string
  link?: string
  places: OtherId[]
}
interface Waits {
  server: OurServer
  network: NetworkId
  /** The number of the connection that's waited for. It outlives a page the phone has thrown away. */
  kept: { get(): string | undefined; set(id?: string): void }
  tell(c: Connecting): void
  signal: AbortSignal
}
/** Waits for somebody to connect one, for as long as it takes. Nothing: the page doesn't want it any more. */
export async function connectThere(p: Waits): Promise<Connected | undefined> {
  const { server, network, kept, signal } = p
  let now: Connecting = {}
  const tell = (more: Connecting) => {
    now = { ...now, ...more }
    if (!signal.aborted) p.tell(now)
  }
  while (!signal.aborted) {
    try {
      let id = kept.get()
      if (!id) {
        const made = await server.phones.start(network, 'other')
        id = made.phone
        if (signal.aborted) break
        kept.set(id)
        tell({ uri: made.uri, silent: false })
      }
      const at = await hear(server, network, id)
      if (signal.aborted) break
      if (at.at === 'code') {
        tell({ uri: at.uri, silent: false })
        continue
      }
      kept.set()
      if (at.at === 'here' && at.places?.length) {
        const { address, name, app, link, places } = at
        return { phone: id, address, name, app, link, places }
      }
      if (at.at === 'refused') tell({ uri: undefined, nos: (now.nos ?? 0) + 1 })
    } catch {
      tell({ silent: true })
      await wait(2 * PACE)
    }
  }
  return undefined
}

/** Our server may be silent this long before the page says so. What it's doing goes on. */
const PATIENCE = 15_000
export interface OnPhoneThere {
  server: OurServer
  network: NetworkId
  phone: string
  id: string
  on: (step: Bringing) => void
  /** Nothing heard for a while, or heard again. What they approve in there counts all the same. */
  silent: (is: boolean) => void
  signal: AbortSignal
}
/** Has our server ask for it. The answer comes from `follow`. */
export async function askThere({ server, network, phone }: OnPhoneThere, p: ToBring) {
  const took = await server.phones.bring(network, phone, p).catch((e) => {
    throw new OtherError('server', e)
  })
  if (!took) throw new OtherError('gone')
}
/**
 * Until their owner has said the last yes: its record there. Silence means nothing: they may have said yes twice by now,
 * so it goes on asking for as long as the page is there.
 */
export async function follow(p: OnPhoneThere): Promise<string> {
  const { server, network, phone, id, on, signal } = p
  let step: Bringing = 'moving'
  let silent = 0
  for (;;) {
    const at = await hear(server, network, phone).catch(() => undefined)
    signal.throwIfAborted()
    if (!at) {
      silent ||= Date.now()
      if (Date.now() - silent >= PATIENCE) p.silent(true)
      continue
    }
    if (silent) p.silent(false)
    silent = 0
    const brings = at.at === 'here' ? at.brings : undefined
    if (brings?.id !== id) {
      // The connection is gone. Our server wrote this one down right before the last question, if it came to that.
      const asked = await server.comingAt(network, id, signal).catch(() => 'silent')
      signal.throwIfAborted()
      throw new OtherError(asked ? 'unsure' : 'gone')
    }
    if (brings.step !== step) {
      step = brings.step
      on(step)
    }
    if (brings.hash) return brings.hash
    if (brings.no) throw new OtherError(brings.no)
  }
}

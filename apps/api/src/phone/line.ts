/** Our one line to WalletConnect. Wallets on phones and other people's sites are both reached over it. */
import { SignClient } from '@walletconnect/sign-client'
import { log } from '../log.ts'
import { PHONES } from '../settings.ts'
import { connections, line, sites } from './store.ts'

export type Client = Awaited<ReturnType<typeof SignClient.init>>

let client: Promise<Client> | undefined
/** `ready`: hears about the line once, each time a new one is made. */
const heard: ((c: Client) => void)[] = []
export const onLine = (ready: (c: Client) => void) => void heard.push(ready)

export function openLine(): Promise<Client> {
  client ??= SignClient.init({
    ...{ projectId: PHONES.project, storage: line, logger: 'silent', telemetryEnabled: false },
    // It's made for a wallet with one owner, and shows them one request at a time. Here everybody is on one line, and a
    // request somebody hasn't answered yet would keep everybody else's waiting until it runs out.
    signConfig: { disableRequestQueue: true },
    metadata: {
      name: 'Stillmine',
      description: 'Keep your Stellar address, make it quantum-safe',
      url: PHONES.site,
      icons: [`${PHONES.site}/touch.png`],
    },
  }).then((c) => {
    for (const ready of heard) ready(c)
    return c
  })
  client.catch((e) => {
    client = undefined
    log('no-phone-line', { why: String(e?.message ?? e).slice(0, 200) })
  })
  return client
}

/** The other side sees that we're gone. If it can't be told now, `endStrays` tells it later. */
export async function end(topic: string) {
  try {
    const client = await openLine()
    if (client.session.keys.includes(topic))
      await client.disconnect({ topic, reason: { code: 6000, message: 'It’s done' } })
  } catch (e) {
    log('not-disconnected', { why: String((e as Error)?.message ?? e).slice(0, 200) })
  }
}

let strays = new Set<string>()
/**
 * Ends every connection that nobody here has any more, because telling the other side didn't work at the time. Asked
 * once an hour, and only for what was already like that the time before: one that's just being made has no owner yet.
 */
export async function endStrays() {
  const { session } = await openLine()
  const now = session.keys.filter((topic) => !connections.by(topic) && !sites.by(topic))
  const before = strays
  strays = new Set(now)
  for (const topic of now) if (before.has(topic)) await end(topic)
}

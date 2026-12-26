/** Our one line to WalletConnect. Wallets on phones and other people's sites are both reached over it. */
import { SignClient } from '@walletconnect/sign-client'
import { log } from '../log.ts'
import { PHONES } from '../settings.ts'
import { line } from './store.ts'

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
      description: 'A Stellar wallet that’s already quantum-safe',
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

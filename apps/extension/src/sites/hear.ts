/** What sites ask for. What can be said without anybody is said at once. The rest is written down, and one small window opens. */
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import {
  ALL,
  change,
  connected,
  isOpen,
  MOST,
  newAsk,
  newSite,
  PATIENCE,
  raise,
  turnDown,
  without,
} from './kept.ts'
import {
  type Answer,
  type AtOnce,
  no,
  type Options,
  OTHER_ADDRESS,
  REFUSED,
  type ToBackground,
} from './talk.ts'

/** Longer than any transaction there can be. */
const LONGEST = 200_000
/** Longer than any name for a question, an address or a network. */
const SHORT = 100
const SIZE = { width: 400, height: 760 }

/** Their networks go by their passphrases. */
const networkOf = (passphrase: string) =>
  (Object.keys(NETWORKS) as NetworkId[]).find((n) => NETWORKS[n].passphrase === passphrase)

/** A page can say anything here. Only what has the right shape is ever written down. */
const isShort = (x: unknown) => typeof x === 'string' && x.length <= SHORT
const isPaper = (x: unknown): x is string =>
  typeof x === 'string' && x.length <= LONGEST && /^[\w+/=\s-]+$/.test(x)
const fits = ({ networkPassphrase: n, address: a }: Options) =>
  (n === undefined || isShort(n)) && (a === undefined || isShort(a))

export async function hear(m: ToBackground, from: chrome.runtime.MessageSender): Promise<AtOnce> {
  const { origin, tab, documentId: page } = from
  const now = (is: Answer) => ({ is })
  if (from.frameId !== 0 || !origin || !/^https?:/.test(origin) || tab?.id === undefined || !page)
    return now(no('asked', 'Stillmine only answers the page itself.'))
  const asked = m.options ?? {}
  if (!isShort(m.id) || typeof asked !== 'object' || !fits(asked))
    return now(no('asked', 'Stillmine doesn’t know this request.'))
  const { networkPassphrase: passphrase, address, submit } = asked
  const network = passphrase === undefined ? undefined : networkOf(passphrase)
  const c = (await connected())[origin]
  switch (m.call) {
    case 'getNetwork':
      // It would tell anybody that there's a wallet here, and whether it holds real money.
      if (!c)
        return now(no('asked', 'Ask for the address first. Stillmine tells its network to connected sites.'))
      return now({
        network: c.network === 'mainnet' ? 'PUBLIC' : 'TESTNET',
        networkPassphrase: NETWORKS[c.network].passphrase,
      })
    case 'getAddress':
      if (c) return now({ address: c.owner })
      break
    case 'signMessage':
    case 'signAuthEntry':
      return now(no('asked', 'Stillmine only signs whole transactions, so people can see what they do.'))
    case 'signTransaction':
      if (!isPaper(m.text)) return now(no('asked', 'signTransaction needs a transaction in XDR.'))
      if (passphrase !== undefined && !network)
        return now(no('asked', 'Stillmine doesn’t know this network.'))
      if (c && network && network !== c.network)
        return now(no('asked', `Stillmine is connected on ${NETWORKS[c.network].passphrase}.`))
      if (c && address && address !== c.owner) return now(OTHER_ADDRESS)
      break
    default:
      return now(no('asked', 'Stillmine doesn’t know this request.'))
  }
  if (m.touched !== true)
    return now(no('asked', 'Stillmine only opens after someone has pressed something here.'))

  let full = false
  const until = Date.now() + PATIENCE
  const ask = newAsk()
  await change((n) => {
    const its = n.waiting.filter((w) => w.origin === origin)
    full = its.filter(isOpen).length >= MOST || n.waiting.length >= ALL
    if (full) return n
    const paper = m.call === 'signTransaction' && {
      paper: {
        ...{ envelope: m.text ?? '', sends: submit === true },
        ...(network && { network }),
        ...(address && { address }),
      },
    }
    const site = c?.site ?? its[0]?.site ?? newSite()
    const w = { ...{ site, ask, origin, tab: tab.id as number, page, id: m.id, until }, ...paper }
    return { ...n, waiting: [...n.waiting, w] }
  })
  if (full) return now(no('asked', 'Stillmine still waits for an answer to the last ones.'))
  try {
    await show(tab.windowId)
  } catch (e) {
    // Nobody will ever see it, so nobody could answer it.
    await change((n) =>
      without(
        n,
        n.waiting.filter((w) => w.ask === ask),
      ),
    )
    throw e
  }
  return { waits: until }
}

/** The one window for all of them. If it's there already, it comes to the front. */
const show = (over: number) =>
  change(async (n) => {
    if (n.window !== undefined) {
      await raise()
      const front = { focused: true, drawAttention: true }
      if (await chrome.windows.update(n.window, front).catch(() => undefined)) return n
    }
    // Where a wallet's window is expected: at the top, on the side of the browser's own buttons.
    const page = await chrome.windows.get(over).catch(() => undefined)
    const { left = 0, top = 0, width = SIZE.width } = page ?? {}
    const at = { left: Math.max(0, left + width - SIZE.width - 16), top: top + 72 }
    const is = { url: chrome.runtime.getURL('/asks.html'), type: 'popup', focused: true, ...SIZE } as const
    // Chrome refuses a place that's mostly off the screen. Then it chooses one itself.
    const made = await chrome.windows.create({ ...is, ...at }).catch(() => chrome.windows.create(is))
    if (made?.id === undefined) throw new Error('no window')
    return { ...n, window: made.id }
  })

/**
 * Closing it is a no. What was signed already belongs to the site, and another window of the wallet hands it over.
 * `signed` is read in turn: whoever signs writes that down first, and then looks whether anybody still waits.
 */
export async function closed(id: number, signed: () => Promise<{ site: string; ask: number }[]>) {
  let left: Parameters<typeof turnDown>[0] = []
  await change(async (n) => {
    if (n.window !== id) return n
    const all = await signed()
    left = n.waiting.filter((w) => !all.some((g) => g.site === w.site && g.ask === w.ask))
    const { window: _, ...rest } = without(n, left)
    return rest
  })
  await turnDown(left, REFUSED)
}

/**
 * Payment links and codes. Any Stellar wallet reads `web+stellar:pay?…` (SEP-7), so that's what's inside every code we
 * make, and ours only adds a page to open it with. Whatever a link says is a stranger's word: it fills in the form,
 * and nothing more.
 */
import { isAddress, isContract, isMany } from '../address.ts'
import { NETWORKS, type NetworkId } from '../config/index.ts'
import type { Memo } from '../flow/action.ts'
import { toUnits } from '../money.ts'
import { fromBase64 } from './names.ts'

export interface Ask {
  to: string
  /** "native", or "CODE:ISSUER". */
  coin?: string
  /** Decimal text, as a person would write it. */
  amount?: string
  memo?: Memo
  /** What they wrote with it. Shown as somebody's words, never as ours. */
  note?: string
  /** Missing: it didn't say. Everyone else then means Mainnet. */
  network?: NetworkId
  /** The site that signed it. */
  by?: string
}

/** Money somebody sent by link. Whoever has this key has the money. */
export interface Take {
  network: NetworkId
  key: Uint8Array
}

export type Link =
  | { kind: 'ask'; ask: Ask; signed?: { by: string; text: string; signature: string } }
  /** `text`: what stands after the `#`. It's kept as it is, and only opened to take the money. */
  | { kind: 'take'; text: string; network: NetworkId }
  /** A link this wallet understands and won't do. */
  | { kind: 'no'; why: 'transaction' | 'sends-back' | 'network' | 'broken' | 'cut' }

export const SCHEME = 'web+stellar:'
/** Where our own pages keep a link: after the `#`, which no server is ever told. */
export const IN_PAGE = '#'

export const utf8 = (t: string) => new TextEncoder().encode(t)

/** A page that hands its money to whoever opens it. Everything stands after the `#`, and it says when it's only Testnet money. */
export const TAKE = 'take='
/** Opens what `readLink` kept. Nothing if it isn't whole: some apps cut a long link short. */
export function readTake(text: string): Take | undefined {
  const [, test, key = ''] = /^take=(test\.)?([\w-]{43})$/.exec(text.trim()) ?? []
  if (!key) return undefined
  const bytes = atob(key.replaceAll('-', '+').replaceAll('_', '/'))
  return { network: test ? 'testnet' : 'mainnet', key: Uint8Array.from(bytes, (c) => c.charCodeAt(0)) }
}

/** The page a link stands on: "https://", and at least one more character. */
const PAGE = /https?:\/\/./i
/**
 * One that brings money, wherever it stands in a message. What follows it may be a full stop. Whoever sends a message
 * chooses its letters, so each is looked at once. One pattern for all of it starts again at every "http://" there is.
 */
function takeIn(text: string): string | undefined {
  for (const word of text.split(/\s+/)) {
    const parts = word.split(IN_PAGE)
    for (let i = 1; i < parts.length; i++) {
      const take = /^take=(?:test\.)?[\w-]+/i.exec(parts[i] as string)?.[0]
      if (take && PAGE.test(parts[i - 1] as string)) return take
    }
  }
  return undefined
}
const ASK = /web(?:\+|%2b)stellar(?::|%3a)./i
const ENDS = '.,;!?)]>"\'”’'
/** One that asks for money, in the middle of one, with the page it stands on and without the sentence's full stop. */
function askIn(text: string): string | undefined {
  for (const word of text.split(/\s+/)) {
    const parts = word.split(IN_PAGE)
    let from = 0
    for (const [i, part] of parts.entries()) {
      const ask = part.search(ASK)
      const page = parts[i + 1]?.search(ASK) === 0 ? part.search(PAGE) : -1
      const at = Math.min(...[ask, page].filter((n) => n >= 0))
      if (at < part.length) {
        let end = word.length
        while (ENDS.includes(word[end - 1] as string)) end--
        return word.slice(from + at, end)
      }
      from += part.length + 1
    }
  }
  return undefined
}
/** Whatever this is, it may be somebody's money, so it's never written down. */
export const holdsMoney = (text: string) => /take(?:=|%3d)/i.test(text)
/**
 * Somebody's words or key, or the start of one. People paste the wrong thing, or type it into the wrong field, and then
 * it may not be written down either. No address or name looks like this.
 */
export const holdsKey = (text: string) => {
  const t = text.trim()
  if (t.split(/[\s,;]+/).length > 3 || /(?:^|[^A-Z0-9])S[A-Z2-7]{15}/.test(t)) return true
  // In small letters, sixteen of them can be somebody's name.
  if (/(?:^|[^a-z0-9])s[a-z2-7]{30}/i.test(t)) return true
  return /(?:^|[^0-9a-f])[0-9a-f]{64}(?:$|[^0-9a-f])/i.test(t) || (t.length > 75 && !t.includes('*'))
}

/**
 * What was scanned, pasted or opened: an address alone, a Stellar link, or a page of ours with one inside. People paste
 * the whole message it came in.
 */
export function readLink(text: string): Link | undefined {
  const t = text.trim()
  const brings = takeIn(t)
  if (brings) return opens(brings)
  const alone = /\s/.test(t) ? undefined : readOne(t)
  if (alone) return alone
  const asks = askIn(t)
  return asks && asks !== t ? readOne(asks) : undefined
}
const opens = (link: string): Link => {
  const take = readTake(link)
  return take ? { kind: 'take', text: link, network: take.network } : { kind: 'no', why: 'cut' }
}

function readOne(t: string): Link | undefined {
  if (isAddress(t) || isMany(t) || isContract(t)) return { kind: 'ask', ask: { to: t } }
  const inside = /^https?:\/\/[^#\s]+#(.+)$/i.exec(t)?.[1]
  if (inside) {
    const link = decoded(inside)
    if (link?.startsWith(TAKE)) return opens(link)
    return link?.toLowerCase().startsWith(SCHEME) ? readOne(link) : undefined
  }
  if (!t.toLowerCase().startsWith(SCHEME)) return undefined
  const [what = '', query = ''] = split(t.slice(SCHEME.length), '?')
  const doing = what.replace(/^\/\//, '').toLowerCase()
  if (doing === 'tx') return { kind: 'no', why: 'transaction' }
  if (doing !== 'pay') return { kind: 'no', why: 'broken' }
  try {
    return read(t, query)
  } catch {
    return { kind: 'no', why: 'broken' }
  }
}

function read(whole: string, query: string): Link {
  const p = new Map<string, string>()
  for (const part of query.split('&')) {
    const [k, v] = split(part, '=')
    if (!k) continue
    // Said twice, two wallets could read two different things.
    if (p.has(k)) return { kind: 'no', why: 'broken' }
    p.set(k, decodeURIComponent(v))
  }
  // It wants the signed payment sent to an address of theirs instead of to Stellar.
  if (p.has('callback')) return { kind: 'no', why: 'sends-back' }
  const passphrase = p.get('network_passphrase')
  const network = (Object.keys(NETWORKS) as NetworkId[]).find((n) => NETWORKS[n].passphrase === passphrase)
  if (passphrase && !network) return { kind: 'no', why: 'network' }

  const to = p.get('destination') ?? ''
  if (!isAddress(to) && !isMany(to) && !isContract(to)) return { kind: 'no', why: 'broken' }
  const [code, issuer] = [p.get('asset_code'), p.get('asset_issuer')]
  const real = code && /^[a-zA-Z0-9]{1,12}$/.test(code) && issuer && isAddress(issuer)
  if ((code || issuer) && !real && !(code === 'XLM' && !issuer)) return { kind: 'no', why: 'broken' }
  const amount = p.get('amount')
  if (amount !== undefined && toUnits(amount) <= 0n) return { kind: 'no', why: 'broken' }
  const memo = memoIn(p.get('memo'), p.get('memo_type'))
  // A number inside the address and a memo: nobody can say which one counts.
  if (memo && isMany(to)) return { kind: 'no', why: 'broken' }
  const note = p.get('msg')?.slice(0, 300)
  const [by, signature] = [p.get('origin_domain'), p.get('signature')]
  const at = whole.lastIndexOf('&signature=')
  if ((by || signature) && (!by || !signature || at < 0 || whole.indexOf('&', at + 1) >= 0))
    return { kind: 'no', why: 'broken' }
  return {
    kind: 'ask',
    ask: {
      to,
      coin: real ? `${code}:${issuer}` : 'native',
      ...(amount && { amount }),
      ...(memo && { memo }),
      ...(note && { note }),
      network: network ?? 'mainnet',
    },
    ...(by && signature && { signed: { by, text: whole.slice(0, at), signature } }),
  }
}

function memoIn(value?: string, type?: string): Memo | undefined {
  if (!value) return undefined
  if (type === 'MEMO_ID') {
    if (!/^\d{1,20}$/.test(value) || BigInt(value) >= 2n ** 64n) throw new Error('Not a number memo')
    return { kind: 'id', value: BigInt(value).toString() }
  }
  if (type === 'MEMO_HASH') {
    const hash = fromBase64(value)
    if (!hash) throw new Error('Not a hash')
    return { kind: 'hash', value: hash }
  }
  // Only for a payment sent back, and nothing here ever makes one.
  if (type === 'MEMO_RETURN' || utf8(value).length > 28) throw new Error('Not a memo we can send')
  return { kind: 'text', value }
}

export const decoded = (t: string) => {
  try {
    return decodeURIComponent(t)
  } catch {
    return undefined
  }
}
export const split = (t: string, by: string): [string, string] => {
  const i = t.indexOf(by)
  return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + by.length)]
}

/**
 * Payment links and codes. Any Stellar wallet reads `web+stellar:pay?…` (SEP-7), so that's what's inside every code we
 * make, and ours only adds a page to open it with. Whatever a link says is a stranger's word: it fills in the form,
 * and nothing more.
 */
import { isAddress, isContract, isMany } from '../address.ts'
import { NETWORKS, type NetworkId } from '../config/index.ts'
import type { Memo } from '../flow/action.ts'
import { toUnits } from '../money.ts'
import { fromBase64, type Outside, siteFile, tomlValue } from './names.ts'

export interface Ask {
  to: string
  /** "native", or "CODE:ISSUER". */
  coin?: string
  /** Decimal text, as a person would write it. */
  amount?: string
  memo?: Memo
  /** What they wrote with it. Shown as somebody's words, never as ours. */
  note?: string
  /** Missing: it didn't say. Everyone else then means the real network. */
  network?: NetworkId
  /** The site that signed it. */
  by?: string
}

export type Link =
  | { kind: 'ask'; ask: Ask; signed?: { by: string; text: string; signature: string } }
  /** A link this wallet understands and won't do. */
  | { kind: 'no'; why: 'transaction' | 'sends-back' | 'network' | 'broken' }

const SCHEME = 'web+stellar:'
/** Where our own pages keep a link: after the `#`, which no server is ever told. */
export const IN_PAGE = '#'

const utf8 = (t: string) => new TextEncoder().encode(t)

/** The code others can scan. Spaces as %20: some wallets read a plus sign as a plus sign. */
export function toLink(a: Ask): string {
  const [code, issuer] = a.coin && a.coin !== 'native' ? a.coin.split(':') : []
  const parts: [string, string | undefined][] = [
    ['destination', a.to],
    ['amount', a.amount],
    ['asset_code', code],
    ['asset_issuer', issuer],
    ['memo', a.memo && (a.memo.kind === 'hash' ? toBase64(a.memo.value) : a.memo.value)],
    ['memo_type', a.memo && { id: 'MEMO_ID', text: 'MEMO_TEXT', hash: 'MEMO_HASH' }[a.memo.kind]],
    ['msg', a.note],
    ['network_passphrase', a.network && a.network !== 'mainnet' ? NETWORKS[a.network].passphrase : undefined],
  ]
  const query = parts.flatMap(([k, v]) => (v ? [`${k}=${encodeURIComponent(v)}`] : []))
  return `${SCHEME}pay?${query.join('&')}`
}
/** The same, as a page anyone can open. */
export const toPage = (site: string, a: Ask) => `${site}/app${IN_PAGE}${encodeURIComponent(toLink(a))}`

const toBase64 = (hex: string) =>
  btoa(String.fromCharCode(...(hex.match(/../g) ?? []).map((h) => Number.parseInt(h, 16))))

/** What was scanned, pasted or opened: an address alone, a Stellar link, or a page of ours with one inside. */
export function readLink(text: string): Link | undefined {
  const t = text.trim()
  if (isAddress(t) || isMany(t) || isContract(t)) return { kind: 'ask', ask: { to: t } }
  const inside = /^https?:\/\/[^#\s]+#(.+)$/i.exec(t)?.[1]
  if (inside) {
    const link = decoded(inside)
    return link?.toLowerCase().startsWith(SCHEME) ? readLink(link) : undefined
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

const decoded = (t: string) => {
  try {
    return decodeURIComponent(t)
  } catch {
    return undefined
  }
}
const split = (t: string, by: string): [string, string] => {
  const i = t.indexOf(by)
  return i < 0 ? [t, ''] : [t.slice(0, i), t.slice(i + by.length)]
}

/** Whether the site it names really signed it. The key is on that site, so asking also proves the name is real. */
export async function reallyBy(
  { by, text, signature }: NonNullable<Extract<Link, { kind: 'ask' }>['signed']>,
  outside: Outside,
): Promise<boolean> {
  if (!/^(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}$/i.test(by)) return false
  const key = tomlValue(await outside(siteFile(by)), 'URI_REQUEST_SIGNING_KEY')
  if (!key || !isAddress(key)) return false
  const start = new Uint8Array(36)
  start[35] = 4
  const what = utf8(`stellar.sep.7 - URI Scheme${text}`)
  const payload = new Uint8Array(start.length + what.length)
  payload.set(start)
  payload.set(what, start.length)
  try {
    const sig = Uint8Array.from(atob(decoded(signature) ?? signature), (c) => c.charCodeAt(0))
    const { Keypair } = await import('@stellar/stellar-sdk')
    return Keypair.fromPublicKey(key).verify(payload, sig)
  } catch {
    return false
  }
}

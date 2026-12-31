/** Making a link, and looking at who really wrote one. Reading one is in links.ts, because every page can be opened by it. */
import { isAddress } from '../address.ts'
import { NETWORKS } from '../config/index.ts'
import { type Ask, decoded, IN_PAGE, type Link, SCHEME, TAKE, type Take, utf8 } from './links.ts'
import { type Outside, siteFile, tomlValue } from './names.ts'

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
const TEST = 'test.'
export const toTake = (site: string, { network, key }: Take) =>
  `${site}/app${IN_PAGE}${TAKE}${network === 'testnet' ? TEST : ''}${btoa(String.fromCharCode(...key))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')}`

const toBase64 = (hex: string) =>
  btoa(String.fromCharCode(...(hex.match(/../g) ?? []).map((h) => Number.parseInt(h, 16))))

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

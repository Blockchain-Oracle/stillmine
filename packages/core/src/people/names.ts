/**
 * Names such as `ada*example.com` (Stellar's SEP-2). The site after the star says which address it is, so that site
 * decides who gets the money. It's asked straight from this device, every time, and never through us.
 */
import { isAddress, isMany } from '../address.ts'
import type { Memo } from '../flow/action.ts'

/** Fetches a public page as text, with nothing about the person in the question. */
export type Outside = (url: string) => Promise<string>

export interface Named {
  address: string
  memo?: Memo
}

/** `Ada+1*Example.com` is fine. A site has at least one dot and no odd letters. */
const NAME = /^([^*\s]{1,64})\*((?:[a-z0-9-]{1,63}\.)+[a-z]{2,24})$/i
export const isStarName = (text: string) => NAME.test(text)

export class NoSuchName extends Error {
  override name = 'NoSuchName'
}

/** One value from the short settings file every Stellar site publishes. Only top-level text is ever needed. */
export function tomlValue(text: string, key: string): string | undefined {
  for (const line of text.split(/\r?\n/)) {
    // The first [table] ends the part where site-wide values live.
    if (/^\s*\[/.test(line)) return undefined
    const m = new RegExp(`^\\s*${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(line)
    if (m) return m[1] ?? m[2]
  }
  return undefined
}
export const siteFile = (site: string) => `https://${site.toLowerCase()}/.well-known/stellar.toml`

function memoOf(kind: unknown, value: unknown): Memo | undefined {
  if (value === undefined || value === null || value === '' || !kind) return undefined
  const v = String(value)
  if (kind === 'id' && /^\d{1,20}$/.test(v)) return { kind, value: v }
  if (kind === 'text' && new TextEncoder().encode(v).length <= 28) return { kind, value: v }
  if (kind === 'hash') {
    if (/^[0-9a-f]{64}$/i.test(v)) return { kind, value: v.toLowerCase() }
    const hex = fromBase64(v)
    if (hex) return { kind, value: hex }
  }
  // A memo we can't write down right must stop the payment: without it the money is nobody's.
  throw new Error('A memo we can’t read')
}
/** 32 bytes in base64, as hex. */
export function fromBase64(text: string): string | undefined {
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
      c.charCodeAt(0),
    )
    return bytes.length === 32
      ? Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
      : undefined
  } catch {
    return undefined
  }
}

export async function lookUp(name: string, outside: Outside): Promise<Named> {
  const [, , site = ''] = NAME.exec(name) ?? []
  if (!site) throw new NoSuchName(name)
  const at = tomlValue(await outside(siteFile(site)), 'FEDERATION_SERVER')
  if (!at?.startsWith('https://')) throw new NoSuchName(name)
  const url = new URL(at)
  url.searchParams.set('q', name)
  url.searchParams.set('type', 'name')
  const said = JSON.parse(await outside(url.toString())) as Record<string, unknown>
  const address = String(said.account_id ?? '')
  if (!isAddress(address) && !isMany(address)) throw new NoSuchName(name)
  const memo = memoOf(said.memo_type, said.memo)
  return { address, ...(memo && { memo }) }
}

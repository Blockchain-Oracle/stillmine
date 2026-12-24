/** Finding a coin by its name. Anyone can make a coin with any name, so what tells them apart is who made it. */
import { type Network, USDC } from '../config/index.ts'
import { get, ReadError } from './index.ts'

export interface Asset {
  /** "CODE:ISSUER". */
  id: string
  code: string
  issuer: string
  /** How many addresses hold it. */
  holders: number
  /** Its maker has to let each address have it. */
  asks: boolean
  /** Its maker can freeze it, or take it back. */
  freezes: boolean
}

interface HorizonAsset {
  asset_code: string
  asset_issuer: string
  paging_token: string
  accounts: { authorized: number }
  flags: { auth_required: boolean; auth_revocable: boolean; auth_clawback_enabled: boolean }
}

const CODE = /^[a-z0-9]{1,12}$/i
const WHOLE = /^([a-z0-9]{1,12})[:\-\s]+(G[A-Z2-7]{55})$/i
const ROWS = 200
/** A name with more copies than this many pages is nearly all fakes nobody holds. */
const PAGES = 3

/** What was typed: a name, or a name and its maker. */
export const readCoin = (typed: string): { code: string; issuer?: string } | undefined => {
  const text = typed.trim()
  const [, code, issuer] = WHOLE.exec(text) ?? []
  if (code && issuer) return { code, issuer: issuer.toUpperCase() }
  return CODE.test(text) ? { code: text } : undefined
}

/** The ones people really hold come first, and the dollars we know before all. */
export async function findCoins(network: Network, typed: string, signal?: AbortSignal): Promise<Asset[]> {
  const what = readCoin(typed)
  if (!what) return []
  const { code, issuer } = what
  // Stellar tells small letters from big ones, and most names are big.
  const names = [...new Set([code, code.toUpperCase()])]
  const known = USDC[network.id]
  const [dollar, maker] = known.split(':')
  const found = await Promise.all([
    ...names.map((name) => all(network, name, issuer, signal)),
    // There are so many called this that the real one could be on a page we never read.
    ...(!issuer && names.includes(dollar ?? '') ? [all(network, dollar ?? '', maker, signal)] : []),
  ])
  const once = new Map(found.flat().map((a) => [a.paging_token, a]))
  return [...once.values()]
    .map((a) => ({
      id: `${a.asset_code}:${a.asset_issuer}`,
      code: a.asset_code,
      issuer: a.asset_issuer,
      holders: a.accounts.authorized,
      asks: a.flags.auth_required,
      freezes: a.flags.auth_revocable || a.flags.auth_clawback_enabled,
    }))
    .sort((a, b) => Number(b.id === known) - Number(a.id === known) || b.holders - a.holders)
}

async function all(network: Network, code: string, issuer?: string, signal?: AbortSignal) {
  const got: HorizonAsset[] = []
  for (let page = 0; page < PAGES; page++) {
    const from = got.at(-1)?.paging_token
    const q = new URLSearchParams({
      asset_code: code,
      limit: String(ROWS),
      ...(issuer && { asset_issuer: issuer }),
      ...(from && { cursor: from }),
    })
    const r = await get(`${network.horizon}/assets?${q}`, signal)
    if (!r.ok)
      throw new ReadError(r.status === 429 || r.status >= 500 ? 'busy' : 'refused', `HTTP ${r.status}`)
    const { records } = ((await r.json()) as { _embedded: { records: HorizonAsset[] } })._embedded
    got.push(...records)
    if (records.length < ROWS) break
  }
  return got
}

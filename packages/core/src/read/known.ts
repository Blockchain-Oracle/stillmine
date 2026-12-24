/** What's publicly known about an address or a coin. Our server collects it, from lists others keep, once a day. */
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'

export interface KnownAddress {
  name: string
  /** Holds money for many people behind one address. Without a memo it doesn't know whose it is. */
  memo?: 'must' | 'ask'
  /**
   * Nobody should pay this one. `sends`: an exchange only pays out from here. `retired`: its owner stopped using it.
   * `fraud`: people reported it.
   */
  stop?: 'sends' | 'retired' | 'fraud'
}

/** A name on a list, and the words that list files it under. */
export function meaning(name: string, tags: ReadonlySet<string>): KnownAddress | undefined {
  const is = (...any: string[]) => any.some((t) => tags.has(t))
  if (is('malicious')) return { name, stop: 'fraud' }
  const serves = is('exchange', 'wallet', 'anchor')
  if (is('unsafe')) return { name, stop: 'retired' }
  if (is('memo-required')) return { name, memo: 'must' }
  if (is('exchange') && (is('custodian') || /withdraw|cold ?stor/i.test(name))) return { name, stop: 'sends' }
  if (serves && !is('issuer')) return { name, memo: 'ask' }
  return { name }
}

/** Two letters that about 75 known addresses share. It's all our server ever hears about who someone is paying. */
export const nearby = (address: string) => bytesToHex(sha256(new TextEncoder().encode(address))).slice(0, 2)

/** A coin from the lists wallets publish. */
export interface ListedCoin {
  /** "CODE:ISSUER". */
  id: string
  code: string
  name?: string
  /** Who's behind it, or their website. */
  by?: string
  logo?: boolean
  /** On a list whose keepers say they check what they put there. Being listed at all says less. */
  checked?: boolean
}

/** What someone put in the "who" field: an address, a name, a link, or the start of one of those. */
import { isSolana } from '../across/letters.ts'
import { isPayable } from './index.ts'
import { type Link, readLink } from './links.ts'
import { isStarName } from './names.ts'

export type Meant =
  | { is: 'nothing' }
  | { is: 'address'; to: string }
  | { is: 'star'; name: string }
  | { is: 'link'; link: Link }
  /**
   * An address on Ethereum or a network like it, or on Solana, or the start of one. Whether it's right is looked at where
   * it's used.
   * `chain`: the network that their code names, by its number.
   */
  | { is: 'other'; text: string; chain?: number }
  /** On its way to being an address. `wrong`: it's as long as one, and it isn't one. */
  | { is: 'part'; wrong: boolean }
  /** Someone they know, by name. */
  | { is: 'search'; text: string }

/** Long enough that nobody types it as a name. */
const SURE = 8
const LONG = 56
const OTHERS_LONG = 42
/**
 * A code to scan can have a word before it and the network's number after it. One with anything more in it asks for
 * something else, and its first address is a coin's, not a person's.
 */
const OTHER = /^(?:ethereum:(?:pay-)?(?=0x[0-9a-f]{40}(?:@|$)))?(0x[0-9a-f]*)(?:@(\d{1,12}))?$/i

/** Solana's have nothing in front that says so, only their length, and large and small letters all mixed. */
const SOLANAS = /^(?:solana:)?(?=.*[A-Z])(?=.*[a-z])(?=.*\d)([1-9A-HJ-NP-Za-km-z]{22,55})$/

export function meant(typed: string): Meant {
  const text = typed.trim()
  if (!text) return { is: 'nothing' }
  const plain = text.replace(/\s/g, '').toUpperCase()
  if (isPayable(plain)) return { is: 'address', to: plain }
  const close = text.replace(/\s/g, '')
  const [, one, chain] = OTHER.exec(close) ?? []
  const other = one ?? (/^0x/i.test(close) && close.length >= OTHERS_LONG ? close : '')
  if (other) return { is: 'other', text: other, ...(chain && { chain: Number(chain) }) }
  const link = readLink(text)
  if (link) return { is: 'link', link }
  if (isStarName(text)) return { is: 'star', name: text }
  // Real addresses only use these letters, so "Grandma Lee" is still a name.
  if (plain.length >= SURE && /^[GMC][A-Z0-9]+$/.test(plain) && !/[a-z ]/.test(text))
    return { is: 'part', wrong: plain.length >= LONG || /[0189]/.test(plain) }
  const sol = close.replace(/^solana:/, '')
  if (isSolana(sol)) return { is: 'other', text: sol }
  const some = SOLANAS.exec(text)?.[1]
  if (some) return { is: 'other', text: some }
  if (plain.length >= LONG) return { is: 'part', wrong: true }
  return { is: 'search', text: text.toLowerCase() }
}

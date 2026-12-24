/** What someone put in the "who" field: an address, a name, a link, or the start of one of those. */
import { isPayable } from './index.ts'
import { type Link, readLink } from './links.ts'
import { isStarName } from './names.ts'

export type Meant =
  | { is: 'nothing' }
  | { is: 'address'; to: string }
  | { is: 'star'; name: string }
  | { is: 'link'; link: Link }
  /** On its way to being an address. `wrong`: it's as long as one, and it isn't one. */
  | { is: 'part'; wrong: boolean }
  /** Someone they know, by name. */
  | { is: 'search'; text: string }

/** Long enough that nobody types it as a name. */
const SURE = 8
const LONG = 56

export function meant(typed: string): Meant {
  const text = typed.trim()
  if (!text) return { is: 'nothing' }
  const plain = text.replace(/\s/g, '').toUpperCase()
  if (isPayable(plain)) return { is: 'address', to: plain }
  const link = readLink(text)
  if (link) return { is: 'link', link }
  if (isStarName(text)) return { is: 'star', name: text }
  // Real addresses only use these letters, so "Grandma Lee" is still a name.
  if (plain.length >= SURE && /^[GMC][A-Z0-9]+$/.test(plain) && !/[a-z ]/.test(text))
    return { is: 'part', wrong: plain.length >= LONG || /[0189]/.test(plain) }
  if (plain.length >= LONG) return { is: 'part', wrong: true }
  return { is: 'search', text: text.toLowerCase() }
}

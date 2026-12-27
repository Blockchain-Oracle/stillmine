/** Collectibles as a screen shows them. Our server collects them, because Stellar itself keeps no list. */
import { isContract } from '../address.ts'
import type { Item } from '../flow/action.ts'

/** What makes it different from the others in its collection: "Shape", "Oval". */
export interface Trait {
  name?: string
  is: string
}

export interface Collectible extends Item {
  /** What the collection calls itself. Anyone can call theirs anything. */
  from?: string
  about?: string
  /** It has a picture. Our server fetches it, so whoever hosts it never learns who looked. */
  picture?: boolean
  traits?: Trait[]
  /** The page its maker says is about it. */
  site?: string
  /** Milliseconds. When it came. */
  at?: number
  /** Who sent it. Only for one they asked for or kept: people copy an address from here to pay someone again. */
  who?: string
  /** They made it or got it with something they signed themselves. Anything else was sent by somebody. */
  asked?: boolean
}
export interface Collectibles {
  items: Collectible[]
  /** Our server is still reading. There may be more. */
  looking?: boolean
}

/** What's theirs in one collection, before it's added. `items`: the first few of them. */
export interface Seen {
  found: number
  items: Collectible[]
}

const ADDRESS = /C[A-Z2-7]{55}/gi
/** Right after the address, as in ".../CABC/12" and "CABC:12". */
const NEXT = /^[/:#\s-]+(\d{1,39})(?!\w)/
/** Or by name, somewhere in the link. */
const NAMED = /[?&](?:token_?id|item|number|id)=(\d{1,39})(?!\w)/i
/** What a pasted address, or a link from anywhere, is about. */
export function collectibleIn(text: string): { collection: string; number?: string } | undefined {
  for (const m of text.matchAll(ADDRESS)) {
    const collection = m[0].toUpperCase()
    if (!isContract(collection)) continue
    const number = (NEXT.exec(text.slice(m.index + collection.length)) ?? NAMED.exec(text))?.[1]
    return { collection, ...(number && { number }) }
  }
  return undefined
}

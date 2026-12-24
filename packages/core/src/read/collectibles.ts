/** Collectibles as a screen shows them. Our server collects them, because Stellar itself keeps no list. */
import type { Item } from '../flow/action.ts'

export interface Collectible extends Item {
  /** What the collection calls itself. Anyone can call theirs anything. */
  from?: string
  about?: string
  /** It has a picture. Our server fetches it, so whoever hosts it never learns who looked. */
  picture?: boolean
  /** Milliseconds. When it came. */
  at?: number
  /** They made it or got it with something they signed themselves. Anything else was sent by somebody. */
  asked?: boolean
}
export interface Collectibles {
  items: Collectible[]
  /** Our server is still reading. There may be more. */
  looking?: boolean
}

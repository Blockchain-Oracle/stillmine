/** How trades ended, as our server tells it. Nobody else keeps that: a market forgets a trade the moment it's closed. */
import type { By, Open } from './check.ts'

/** Amounts are whole units and written as text, because they travel. */
export interface Ended {
  by: By
  id: string
  on: Open['on']
  long: boolean
  times: number
  /** What was in the part that closed, and what was paid for it. */
  put: string
  back: string
  /** What that part was about, in dollars, and the coin's price then and at the end. */
  size: string
  from: string
  price?: string
  /** Its stop, its profit, the market because too little was left, or themselves. */
  why: 'stop' | 'profit' | 'end' | 'self'
  /** What the market kept for ending it. */
  kept?: string
  /** What's still open of it, in dollars it's about. Nothing: it's all closed. */
  left?: string
  /** In seconds. */
  at: number
  hash: string
}

export const wonBy = (e: Pick<Ended, 'put' | 'back'>) => BigInt(e.back) - BigInt(e.put)
/** Closed while nobody was looking, so it has to be told. */
export const byItself = (e: Ended) => e.why !== 'self'

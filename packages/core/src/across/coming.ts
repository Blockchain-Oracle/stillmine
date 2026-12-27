/** Dollars on their way here from another network, the way our server and the pages tell each other about them. */
import type { OtherId } from '../config/index.ts'

export interface Coming {
  /** Made by the page that started it. Whoever knows it may ask how it's going. */
  id: string
  from: OtherId
  /** Whose money it was there. */
  by: string
  /** In Circle's units: what left there. */
  units: string
  /** Circle vouches for it within seconds. It can turn out not to. */
  quick: boolean
  /** `asked`: nobody has seen it leave yet. `gone`: it never did. `here`: it's in the wallet. */
  state: 'asked' | 'left' | 'here' | 'gone'
  made: number
  /** When it was seen in a block there, and its record. */
  left?: number
  hash?: string
  /** Its record on Stellar. */
  here?: string
  /** In Circle's units: what arrived. On the quick way Circle keeps a little of it. */
  came?: string
  /** What it's waiting for: their address can't hold the dollar yet. */
  waits?: 'coin'
}

/** What a page says before the other wallet opens. From then on our server looks for it, whatever happens to the page. */
export interface Announced {
  id: string
  owner: string
  guard: string
  from: OtherId
  by: string
  units: string
  quick: boolean
  /** When it has left already, and our server had forgotten it. */
  hash?: string
}

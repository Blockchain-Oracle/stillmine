/** What a coin's own page shows beside the one list. Our server answers it, the same for everybody who asks. */

/** Lengths of a candle, in minutes. */
export const STEPS = [1, 5, 15, 60, 240, 1440, 10080] as const
export type Step = (typeof STEPS)[number]
/** What a line can look back on, and the candles it's made of. The same points, so changing over asks nothing. */
export const PERIODS = ['1H', '1D', '1W', '1M', '1Y'] as const
export type Period = (typeof PERIODS)[number]
export const STEP_OF: Record<Period, Step> = { '1H': 1, '1D': 15, '1W': 60, '1M': 240, '1Y': 1440 }
/** How many of them a period is long. */
export const LONG: Record<Period, number> = { '1H': 60, '1D': 96, '1W': 168, '1M': 180, '1Y': 365 }
/** The candles that keep moving while somebody looks. The longer ones are a picture of the past. */
export const LIVE: readonly Step[] = [1, 5, 15]

/** When it began, in seconds, then open, high, low and close in dollars, and the dollars that changed hands. */
export type Candle = readonly [
  at: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volume: number,
]
export interface Candles {
  step: Step
  list: Candle[]
  /** There are older ones. */
  more?: true
}

/** What an account is, as far as anybody can tell. */
export type HolderKind = 'account' | 'maker' | 'exchange' | 'pool' | 'contract' | 'burnt'
export interface Holder {
  kind: HolderKind
  /** Its address. Missing where it's many together, like the pools of Stellar's own exchange. */
  who?: string
  /** Only what Stellar's own directory calls it. */
  name?: string
  /** Whose logo it is, to ask for beside the coins' own. Nothing, when we have none. */
  logo?: string
  /** Of all there is, as a part of one. */
  part: number
}

/** What a coin's maker can do with it, as Stellar has it, and who else gave out one with the same name. */
export interface Rules {
  freezes: boolean
  takes: boolean
  /** They can still make more. If not, nobody can sign for that account anymore. Missing: nobody looked. */
  more?: boolean
  /** So many others use the name. `over`: there are more, and nobody counted them. */
  same: number
  over?: true
  /** The ones of those that most people have. */
  also: { issuer: string; many: number; by?: string }[]
}

export interface Facts {
  /** Lumens have none: nobody made them. */
  rules?: Rules
  /** What changed hands in the last day, and in each of the last fifteen, oldest first. In dollars. */
  volume?: { on: 'stellar' | 'hyperliquid'; day: number; days: number[] }
  /** The lowest and the highest of a day, and of a year if we know one. */
  day?: [low: number, high: number]
  year?: [low: number, high: number]
  /** The most it ever cost. */
  ever?: number
  /** What it cost at the end of each day, the oldest first, and when that one began. At most a year and a day. */
  closes?: { from: number; list: number[] }
  /** How many there are. `used`: only those that aren't put away, which is what Stellar says of its own coin. */
  supply?: { units: number; used?: true }
  /** Who has it, counted by ourselves. */
  held?: { many: number; at: number; top: Holder[] }
}

/** Somebody bought it or sold it, from Stellar's public record. */
export interface Traded {
  at: number
  who: string
  bought: boolean
  units: number
  usd: number
  /** Where it stands on the record: a transaction, or one thing done in it. */
  hash?: string
  op?: string
}
export interface Trades {
  list: Traded[]
  /** Dollars of all those that are counted here. */
  bought: number
  sold: number
  many: number
  /** Nobody traded it lately. When somebody last did, in seconds. */
  last?: number
}

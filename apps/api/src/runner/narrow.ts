/**
 * The maths of the exchange's narrow kind of pool, where money only stands around today's price. A price here is what
 * one unit of the pool's first coin brings of its second, in smallest units. All of it is a plain number: it decides how
 * much our runner trades, never what somebody gets.
 */

const Q96 = 2 ** 96
/** Prices stand on steps of a hundredth of a percent. */
const STEP = Math.log(1.0001)

/** The pool keeps the square root of its price, 96 bits up. */
export const priceOf = (root: bigint) => (Number(root) / Q96) ** 2
export const tickOf = (price: number) => Math.log(price) / STEP

/** So far to both sides of a price, on the places where this pool lets money start and stop. */
export function around(price: number, part: number, spacing: number): { from: number; to: number } {
  const [middle, far] = [tickOf(price), Math.log(1 + part) / STEP]
  return {
    from: Math.floor((middle - far) / spacing) * spacing,
    to: Math.ceil((middle + far) / spacing) * spacing,
  }
}

/** Whole units, and none for what isn't a number. */
const units = (n: number) => (Number.isFinite(n) && n > 0 ? BigInt(Math.floor(n)) : 0n)

/**
 * What to put in so the price goes from here to there, with this much standing at it. `first`: whether that's the pool's
 * first coin. `fee`: the part of what's put in that the pool keeps.
 */
export function toReach(p: { price: number; wants: number; liquidity: bigint; fee: number }) {
  const [now, then, l] = [Math.sqrt(p.price), Math.sqrt(p.wants), Number(p.liquidity)]
  // The first coin gets cheaper when more of it is put in.
  const first = p.wants < p.price
  const net = first ? l * (1 / then - 1 / now) : l * (then - now)
  return { first, units: units(net / (1 - p.fee)) }
}

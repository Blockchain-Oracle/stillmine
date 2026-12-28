/**
 * The two sides of the card. One of them is always this wallet, on Stellar. The other is another coin in it, or dollars
 * on another network. What's written here is only what they chose; what it brings is asked in `quote.ts`.
 */
import { isOn } from '@stillmine/core/across/address'
import { OTHERS, type OtherId, USDC } from '@stillmine/core/config'
import { short } from '@stillmine/core/words'
import { useSaved } from '../bindings.tsx'
import { readSwap, useSwap, writeSwap } from './draft.ts'

export type Place = 'stellar' | OtherId
export interface Side {
  coin: string
  at: Place
}
export { USUAL } from './usual.ts'
export const nameOf = (at: Place) => (at === 'stellar' ? 'Stellar' : OTHERS[at].name)
export const isSide = (a: Side, b: Side) => a.coin === b.coin && a.at === b.at
/** The one that isn't here. */
export const farOf = (a: Side, b: Side): OtherId | undefined =>
  a.at !== 'stellar' ? a.at : b.at !== 'stellar' ? b.at : undefined

export function useSides() {
  const s = useSwap()
  const { network } = useSaved()
  const { giveAt, intoAt } = s.draft
  const dollars = USDC[network]
  const crosses = !!giveAt || !!intoAt
  const give: Side = crosses ? { coin: dollars, at: giveAt ?? 'stellar' } : { coin: s.giveId, at: 'stellar' }
  const get: Side = crosses ? { coin: dollars, at: intoAt ?? 'stellar' } : { coin: s.into.id, at: 'stellar' }
  return { ...s, sides: { give, get } }
}
export type Sides = ReturnType<typeof useSides>['sides']

const away = (s: Side) => (s.at === 'stellar' ? undefined : s.at)
/** Each takes the other's place. `amount`: what stands on the side that's given now. */
export function turnSides(wallet: string, { give, get }: Sides, amount?: string) {
  const crosses = !!farOf(give, get)
  writeSwap(wallet, {
    ...{ giveAt: away(get), intoAt: away(give), of: undefined, onto: undefined },
    ...(!crosses && { give: get.coin, into: give.coin }),
    ...(amount !== undefined && { amount }),
  })
}

/** One side is now this. A coin can't be swapped for itself, so picking the other side's turns them around. */
export function pickSide(wallet: string, which: 'give' | 'get', s: Side, now: Sides, dollars: string) {
  const other = which === 'give' ? now.get : now.give
  if (isSide(s, other)) return turnSides(wallet, now)
  const mine = { ...now, [which]: s }
  // This wallet is on Stellar, so one of the two always is. And only dollars go from one network to another.
  if (s.at !== 'stellar') mine[which === 'give' ? 'get' : 'give'] = { coin: dollars, at: 'stellar' }
  else if (other.at !== 'stellar' && s.coin !== dollars)
    mine[which === 'give' ? 'get' : 'give'] = { coin: dollars, at: 'stellar' }
  const { to } = readSwap(wallet)
  const there = away(mine.get)
  // They wanted another coin to go there. It's swapped for dollars first, and where it was going isn't forgotten.
  const onto = which === 'give' && s.coin !== dollars ? away(now.get) : undefined
  const crosses = !!farOf(mine.give, mine.get)
  writeSwap(wallet, {
    ...{ giveAt: away(mine.give), intoAt: there, of: undefined, onto },
    ...(!crosses && { give: mine.give.coin, into: mine.get.coin }),
    // Another coin is another amount.
    ...(mine.give.coin !== now.give.coin && { amount: '' }),
    ...(to && there && !isOn(there, to) && { to: undefined }),
  })
}

/** An address, by the two ends that people compare. */
export const ends = (address: string) =>
  address.startsWith('0x') ? `${address.slice(0, 6)}…${address.slice(-4)}` : short(address)

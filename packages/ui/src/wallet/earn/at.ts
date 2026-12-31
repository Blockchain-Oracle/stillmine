/** Which part of Earn does it, for a button on any other page that leads there. */
import type { NetworkId } from '@stillmine/core/config'
import { type WayId, wayOn } from '@stillmine/core/earn/ways'
import type { Earn } from '@stillmine/core/flow'
import type { Task } from './trays.tsx'

type Does = Exclude<Earn['does'], 'collect'>
const TASKS: Record<Does, { half: 'earn' | 'borrow'; task: Task }> = {
  lend: { half: 'earn', task: 'in' },
  'take-out': { half: 'earn', task: 'out' },
  borrow: { half: 'borrow', task: 'borrow' },
  'pay-back': { half: 'borrow', task: 'back' },
  'put-down': { half: 'borrow', task: 'more' },
  'take-back': { half: 'borrow', task: 'less' },
}
/** What the page's address carries along. `asks`: each press counts, also with the page already there. */
export const earnOn = (does: Does, way?: WayId) => ({
  ...{ ...TASKS[does], ...(way && { way }), asks: Date.now() },
})
/** On the page itself: how the one goes that was approved already. */
export const earnMade = (a: { id: string; state: string; what: Pick<Earn, 'does' | 'vault' | 'coin'> }) => ({
  ...{ half: a.what.does === 'collect' ? ('earn' as const) : TASKS[a.what.does].half, asks: Date.now() },
  ...(a.state !== 'done' && { made: a.id }),
})
export const isDoes = (does: string): does is Does => does in TASKS
/** Where at Blend a coin of theirs is lent. */
export const lentAt = (network: NetworkId, coin: string | undefined): WayId =>
  (['blend', 'blend-xlm', 'blend-eur'] as const).find((id) => wayOn(id, network)?.coin === coin) ?? 'blend'

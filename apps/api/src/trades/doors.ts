/** What a page asks about long and short. What's open is read from Stellar by the page itself, and nobody there remembers how one ended. */

import { StrKey } from '@stellar/stellar-sdk'
import type { NetworkId } from '@stillmine/core/config'
import { type Context, Hono } from 'hono'
import { often } from '../limits.ts'
import { endedOf } from '../market/read.ts'

const MOST = 100

export function tradeDoors(cameFrom: (c: Context) => string[]) {
  const doors = new Hono()
  // Only a real network's name fits. `/market/trades/native` is a coin's trades, and has a door of its own.
  doors.use('/:network{testnet|mainnet}/trades/*', often(120, cameFrom))
  doors.get('/:network{testnet|mainnet}/trades/:guard', (c) => {
    const { network, guard } = c.req.param()
    if (!StrKey.isValidContract(guard)) return c.json({ error: 'shape' }, 400)
    return c.json({ ended: endedOf(network as NetworkId, guard, MOST) })
  })
  return doors
}

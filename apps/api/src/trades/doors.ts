/** What a page asks about long and short. What's open is read from Stellar by the page itself, and nobody there remembers how one ended. */

import { StrKey } from '@stellar/stellar-sdk'
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { type Context, Hono } from 'hono'
import { often } from '../limits.ts'
import { endedOf } from '../market/read.ts'

const MOST = 100

export function tradeDoors(cameFrom: (c: Context) => string[]) {
  const doors = new Hono()
  doors.use('/:network/trades/*', often(120, cameFrom))
  doors.get('/:network/trades/:guard', (c) => {
    const { network, guard } = c.req.param()
    if (!Object.hasOwn(NETWORKS, network) || !StrKey.isValidContract(guard))
      return c.json({ error: 'shape' }, 400)
    return c.json({ ended: endedOf(network as NetworkId, guard, MOST) })
  })
  return doors
}

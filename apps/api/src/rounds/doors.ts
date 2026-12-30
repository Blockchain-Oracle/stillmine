/** What a page asks about rounds. The bets and the money are read from Stellar by the page itself. */

import { isAddress } from '@stillmine/core/address'
import { carry } from '@stillmine/core/chain'
import { NETWORKS, type NetworkId, ROUND, ROUNDS, type RoundCoin } from '@stillmine/core/config'
import { closesAt, endsAt, isAlone, nextRound, roundCalls, roundIn } from '@stillmine/core/rounds'
import type { InRound, RoundsNow } from '@stillmine/core/rounds/live'
import { type Context, Hono } from 'hono'
import { often } from '../limits.ts'
import { earlierRounds } from '../market/read.ts'
import type { Served } from '../network.ts'
import { roundRooms } from './rooms.ts'

/** Most people a page lists. Whoever has less in it is counted. */
const MOST = 200
const EARLIER = 30
const COINS = Object.keys(ROUND.coins) as RoundCoin[]
/** Seconds our own part gets before anybody else may ask for the same. */
const LATE = 60

export function roundDoors(on: (c: Context) => Served | undefined, cameFrom: (c: Context) => string[]) {
  const doors = new Hono()
  const networkOf = (c: Context) => {
    const id = c.req.param('network') as NetworkId
    return NETWORKS[id] && ROUNDS[id] ? id : undefined
  }
  const now = () => Date.now() / 1_000
  doors.use('/:network/rounds', often(120, cameFrom))
  doors.use('/:network/rounds/:name/who', often(120, cameFrom))
  doors.use('/rounds/*', often(120, cameFrom))
  // These cost us a transaction.
  doors.use('/:network/rounds/:name/pay/*', often(10, cameFrom))
  doors.use('/:network/rounds/collect/*', often(10, cameFrom))

  /** Every round that can be bet on, for the pages that only show what there is. `minutes`: the length they show. */
  doors.get('/:network/rounds', (c) => {
    const network = networkOf(c)
    if (!network) return c.json({ error: 'network' }, 404)
    const minutes = Number(c.req.query('minutes'))
    if (ROUND.minutes.includes(minutes))
      roundRooms.lists(
        network,
        COINS.map((coin) => nextRound(coin, minutes, now())),
      )
    const said: RoundsNow = {
      now: Date.now(),
      coins: Object.fromEntries(roundRooms.coins().flatMap((x) => (x.usd ? [[x.coin, x.usd]] : []))),
      next: COINS.flatMap((coin) =>
        ROUND.minutes.map((m) => roundRooms.now(network, nextRound(coin, m, now()))),
      ),
    }
    return c.json(said)
  })
  doors.get('/:network/rounds/:name/who', (c) => {
    const [network, round] = [networkOf(c), roundIn(c.req.param('name'))]
    if (!network || !round) return c.json({ error: 'round' }, 404)
    const all = roundRooms.people(network, round)
    const said: InRound = {
      many: all.filter((b) => b.who !== ROUND.house).length,
      people: all.slice(0, MOST).map((b) => ({
        ...{ address: b.to, up: `${b.up}`, down: `${b.down}` },
        ...(b.who === ROUND.house && { ours: true as const }),
      })),
    }
    return c.json(said)
  })
  /** How the last ones ended. Reflector's prices are the same on both networks. */
  doors.get('/rounds/:coin/:minutes/earlier', (c) => {
    const [coin, minutes] = [c.req.param('coin'), Number(c.req.param('minutes'))]
    if (!Object.hasOwn(ROUND.coins, coin) || !ROUND.minutes.includes(minutes))
      return c.json({ error: 'round' }, 404)
    c.header('Cache-Control', 'public, max-age=20')
    return c.json(earlierRounds(coin, minutes * 60, EARLIER))
  })

  /**
   * Pays one person out of a round that's over, when our own part didn't. It goes out like any payment we carry, so it
   * works while that part is down. The contract only ever pays those who bet, and only once.
   */
  doors.post('/:network/rounds/:name/pay/:who', async (c) => {
    const [network, s, round] = [networkOf(c), on(c), roundIn(c.req.param('name'))]
    const who = c.req.param('who')
    const its = network && ROUNDS[network]
    if (!its || !round || !/^C[A-Z2-7]{55}$/.test(who)) return c.json({ error: 'round' }, 404)
    if (!s?.ready || !s.ours.may('pay', who)) return c.json({ ok: false }, 503)
    const pot = roundRooms.now(network, round)
    const over = isAlone({ up: BigInt(pot.up), down: BigInt(pot.down) }) ? closesAt(round) : endsAt(round)
    if (now() < over + LATE) return c.json({ ok: false }, 409)
    const tree = roundCalls(its.at).pay(round, [who])
    const hash = await s.ours.carry('pay', (x) => carry(s.stellar, x.key, x.next, tree), who)
    return c.json({ ok: !!hash, ...(hash && { hash }) })
  })
  /** Sends an address what it couldn't take before. */
  doors.post('/:network/rounds/collect/:to', async (c) => {
    const [network, s, to] = [networkOf(c), on(c), c.req.param('to')]
    const its = network && ROUNDS[network]
    if (!its || !isAddress(to)) return c.json({ error: 'address' }, 404)
    if (!s?.ready || !s.ours.may('pay', to)) return c.json({ ok: false }, 503)
    const tree = roundCalls(its.at).collect(to)
    const hash = await s.ours.carry('pay', (x) => carry(s.stellar, x.key, x.next, tree), to)
    return c.json({ ok: !!hash, ...(hash && { hash }) })
  })
  return doors
}

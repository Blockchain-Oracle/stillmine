/** What a page asks about people, and what somebody says about themselves. */
import { isAddress, isContract } from '@stillmine/core/address'
import { readGuard } from '@stillmine/core/chain'
import { GUARD_CODES, NETWORKS, type NetworkId } from '@stillmine/core/config'
import { BOARD_DAYS, type BoardDays, type NameWhy, tidyName, whyName } from '@stillmine/core/social'
import { heard, markOf, SAYS, type Spoken } from '@stillmine/core/social/say'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { gate, often } from '../limits.ts'
import type { Served } from '../network.ts'
import { jobs } from '../store.ts'
import {
  boardOf,
  hasFinished,
  hasTrade,
  latelyOf,
  liveNow,
  met,
  ownAt,
  personAt,
  strangerAt,
} from './index.ts'
import { people } from './store.ts'

const text = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max
const isSpoken = (v: Partial<Spoken> | null): v is Spoken =>
  !!v && text(v.text, 1_000) && text(v.key, 4_000) && text(v.to, 64) && text(v.signature, 7_000)

interface Asks {
  on: (c: Context) => Served | undefined
  cameFrom: (c: Context) => string[]
  mayAsk: (network: NetworkId, address: string) => boolean
}
export function peopleDoors({ on, cameFrom, mayAsk }: Asks) {
  const doors = new Hono()
  const networkOf = (c: Context) => {
    const id = c.req.param('network') ?? ''
    return Object.hasOwn(NETWORKS, id) ? (id as NetworkId) : undefined
  }
  const small = bodyLimit({ maxSize: 20_000, onError: (c) => c.json({ error: 'large' }, 413) })
  const json = async <T>(c: Context): Promise<Partial<T>> => (await c.req.json().catch(() => null)) ?? {}
  /** Whose device asks, by the pass it got when its owner signed. */
  const whose = (c: Context, network: NetworkId) => {
    const pass = c.req.header('x-pass') ?? ''
    const address = /^[0-9a-f]{64}$/.test(pass) ? people.whose(network, markOf(pass)) : undefined
    return address && people.page(network, address)
  }
  const checks = gate(4)

  doors.use('/social/*', often(120, cameFrom))
  doors.use('/:network/people/*', often(240, cameFrom))
  doors.use('/:network/people/say', often(20, cameFrom))
  doors.use('/:network/people/own/*', often(60, cameFrom))

  doors.get('/social/live', (c) => {
    c.header('Cache-Control', 'public, max-age=4')
    return c.json(liveNow())
  })
  doors.get('/social/person/:address', (c) => {
    const address = c.req.param('address')
    if (!isAddress(address) && !isContract(address)) return c.json({ error: 'address' }, 400)
    c.header('Cache-Control', 'public, max-age=20')
    return c.json(strangerAt(address))
  })

  doors.get('/:network/people/board', (c) => {
    const [network, days] = [networkOf(c), Number(c.req.query('days')) as BoardDays]
    if (!network || !BOARD_DAYS.includes(days)) return c.json({ error: 'shape' }, 400)
    c.header('Cache-Control', 'public, max-age=10')
    return c.json(boardOf(network, days))
  })
  doors.get('/:network/people/lately', (c) => {
    const network = networkOf(c)
    if (!network) return c.json({ error: 'network' }, 404)
    c.header('Cache-Control', 'public, max-age=10')
    return c.json({ list: latelyOf(network) })
  })
  /** Whether a name can be theirs. Asked while they type. */
  doors.get('/:network/people/name', (c) => {
    const [network, of, name] = [networkOf(c), c.req.query('of') ?? '', tidyName(c.req.query('is') ?? '')]
    if (!network || !isAddress(of) || !text(name, 80)) return c.json({ error: 'shape' }, 400)
    const why = whyName(name) ?? people.taken(network, of, name)
    c.header('Cache-Control', 'no-store')
    return c.json(why ? { why } : {})
  })
  doors.get('/:network/people/own/:address', async (c) => {
    const [network, address, guard] = [networkOf(c), c.req.param('address'), c.req.query('guard') ?? '']
    if (!network || !isAddress(address) || !isContract(guard)) return c.json({ error: 'address' }, 400)
    if (!mayAsk(network, address)) return c.json({ error: 'limit' }, 429)
    c.header('Cache-Control', 'no-store')
    return c.json(await ownAt(network, address, guard))
  })
  doors.get('/:network/people/:address', async (c) => {
    const [network, address] = [networkOf(c), c.req.param('address')]
    if (!network || !isAddress(address)) return c.json({ error: 'address' }, 400)
    const said = await personAt(network, address)
    c.header('Cache-Control', 'public, max-age=5')
    return said ? c.json(said) : c.json({ error: 'gone' }, 404)
  })

  /** Signed with their quantum-safe key. We look on Stellar whether it's the wallet's own. */
  doors.post('/:network/people/say', small, async (c) => {
    const [network, stellar, spoken] = [networkOf(c), on(c)?.stellar, await json<Spoken>(c)]
    if (!network || !stellar) return c.json({ error: 'network' }, 404)
    const said = isSpoken(spoken) ? heard(spoken) : undefined
    if (!said || said.network !== network || !isAddress(said.owner) || !isContract(said.guard))
      return c.json({ error: 'shape' }, 400)
    const { owner: address, guard, name, by, once, pass } = said
    if (Math.abs(Date.now() - said.at) > SAYS.fresh) return c.json({ error: 'old' }, 400)
    if (name !== tidyName(name)) return c.json({ error: 'shape' }, 400)
    const g = await checks(() => readGuard(stellar, guard))
    if (!g || g.owner !== address || !GUARD_CODES.includes(g.code) || !g.keys.includes(by))
      return c.json({ error: 'key' }, 403)
    if (!people.isFirst(once)) return c.json({ error: 'used' }, 409)
    if (said.does === 'off') {
      people.hide(network, address)
      return c.json({ ok: true })
    }
    const why: NameWhy | undefined =
      whyName(name) ?? people.show({ network, address, guard, name, said: JSON.stringify(spoken) })
    if (why) return c.json({ why })
    people.givePass(network, address, by, pass)
    met(network, address, guard)
    return c.json({ ok: true })
  })
  /** Off is off at once, and needs no key: the pass of a device they have is enough. */
  doors.post('/:network/people/off', small, (c) => {
    const network = networkOf(c)
    const me = network && whose(c, network)
    if (!network || !me) return c.json({ error: 'pass' }, 403)
    people.hide(network, me.address)
    return c.json({ ok: true })
  })
  doors.post('/:network/people/follow', small, async (c) => {
    const network = networkOf(c)
    const me = network && whose(c, network)
    const { person, on: yes } = await json<{ person: string; on: boolean }>(c)
    if (!network || !me) return c.json({ error: 'pass' }, 403)
    if (
      !text(person, 56) ||
      typeof yes !== 'boolean' ||
      person === me.address ||
      !people.page(network, person)
    )
      return c.json({ error: 'shape' }, 400)
    // Wallets are free, so only one that finished a trade of its own is somebody.
    if (yes && !(await hasFinished(network, me))) return c.json({ counted: false })
    people.follow(network, person, me.address, yes)
    return c.json({ counted: yes })
  })
  /** One more copied it. The transaction says so, and only one we carried says whose it was. */
  doors.post('/:network/people/copied', small, async (c) => {
    const network = networkOf(c)
    const { person, trade, hash } = await json<{ person: string; trade: string; hash: string }>(c)
    if (!network || !text(person, 56) || !text(trade, 80) || !text(hash, 64))
      return c.json({ error: 'shape' }, 400)
    const [page, who] = [people.page(network, person), jobs.whose(network, hash)]
    if (!page?.shown || !who || who === person || !(await hasTrade(network, page, trade)))
      return c.json({ counted: false })
    people.copy(network, person, trade, who)
    return c.json({ counted: true })
  })
  return doors
}

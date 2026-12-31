/**
 * Everybody whose page can be seen: what came of their trades, and who has which place. It's worked out again every ten
 * minutes, one after another, so it never takes more than its share of Stellar's free servers.
 */
import type { Stellar } from '@stillmine/core/chain'
import { readGuard } from '@stillmine/core/chain'
import { GUARD_CODES, type NetworkId } from '@stillmine/core/config'
import { isRobot, RESULTS, type Results, soFar, sumsOf, type Trade } from '@stillmine/core/market/results'
import {
  aboutOf,
  BOARD_DAYS,
  type Board,
  type BoardDays,
  type Did,
  type Lately,
  LIVE_FROM,
  type LiveNow,
  OPENS_WITH,
  type Own,
  type Place,
  type Stranger,
} from '@stillmine/core/social'
import { gate } from '../limits.ts'
import { log } from '../log.ts'
import { recorded, thingNamed } from '../market/read.ts'
import { resultsFor } from './did.ts'
import { type Page, people } from './store.ts'

const DAY = 86_400
const HOUR = 3_600
const EVERY = 600_000
/** Milliseconds until what we know about somebody is looked at again, when somebody asks. */
const FRESH = 20_000
/** Kept at hand, for people whose page nobody else can see. */
const MOST = 500
const LATELY = 200

const now = () => Math.floor(Date.now() / 1_000)
const cost = (coin: string) => thingNamed(coin)?.usd

interface Worked extends Results {
  at: number
}
const worked = new Map<string, Worked>()
const busy = new Map<string, Promise<Worked>>()
const through = gate(3)
const nameOf = (network: NetworkId, address: string) => `${network} ${address}`

/** Reads it again, once for however many ask. */
function work(network: NetworkId, address: string, guard: string): Promise<Worked> {
  const name = nameOf(network, address)
  const running = busy.get(name)
  if (running) return running
  const p = through(async () => {
    const r = { ...(await resultsFor(network, address, guard)), at: Date.now() }
    worked.delete(name)
    worked.set(name, r)
    if (worked.size > MOST)
      for (const old of worked.keys()) {
        const [n, a] = old.split(' ') as [NetworkId, string]
        if (people.page(n, a)?.shown) continue
        worked.delete(old)
        break
      }
    return r
  }).finally(() => busy.delete(name))
  busy.set(name, p)
  return p
}
/** `old` will do for now: it's sent at once, and the next one who asks hears the newest. */
async function resultsOf(network: NetworkId, address: string, guard: string, old = false): Promise<Worked> {
  const has = worked.get(nameOf(network, address))
  if (has && Date.now() - has.at < FRESH) return has
  const next = work(network, address, guard)
  if (!has || !old) return next.catch((e) => has ?? Promise.reject(e))
  next.catch(() => undefined)
  return has
}

function told(network: NetworkId, address: string, r: Results, page?: Page): Own {
  const since = now() - 30 * DAY
  return {
    ...{ address, fans: people.fans(network, address), open: r.open, sent: r.sent.length },
    ...(page?.name && { name: page.name }),
    ...(page?.shown && { since: Math.floor(page.since / 1_000) }),
    done: r.done.filter((t) => (t.closed ?? 0) >= since),
    copied: people.copied(network, address),
  }
}
export async function personAt(network: NetworkId, address: string) {
  const page = people.page(network, address)
  if (!page?.shown) return undefined
  return told(network, address, await resultsOf(network, address, page.guard, true), page)
}
/** Of somebody whose page is off too. It's their own device that asks, and all of it stands on Stellar anyway. */
export async function ownAt(network: NetworkId, address: string, guard: string) {
  const page = people.page(network, address)
  return told(network, address, await resultsOf(network, address, page?.guard ?? guard), page)
}
/** Whether they ever finished one. Only then they count as somebody who follows. */
export const hasFinished = async (network: NetworkId, page: Page) =>
  (await resultsOf(network, page.address, page.guard, true)).done.length > 0
export const hasTrade = async (network: NetworkId, page: Page, id: string) => {
  const r = await resultsOf(network, page.address, page.guard, true)
  return [...r.open, ...r.done].some((t) => t.id === id)
}

// ---- The board ---------------------------------------------------------------------------------------------------------
const boards = new Map<string, Board>()
/** What stands open below what it cost. What's above it never counts: nobody has it yet. */
const losses = (open: readonly Trade[]) => open.flatMap((t) => soFar(t, cost(t.coin)) ?? [])

export function placesOf(
  all: { page: Page; fans: number; results: Results }[],
  days: BoardDays,
  at: number,
): Place[] {
  const since = at - days * DAY
  return all
    .flatMap(({ page, fans, results: { done, open } }) => {
      const list = done.filter((t) => (t.closed ?? 0) >= since)
      if (list.length < RESULTS.five || isRobot(done)) return []
      const { won, well, many, holds } = sumsOf(done, since, losses(open))
      const often = new Map<string, number>()
      for (const t of list) often.set(t.coin, (often.get(t.coin) ?? 0) + 1)
      const place: Place = {
        ...{ address: page.address, fans, won, well, many, holds, line: list.map((t) => t.won) },
        ...(page.name && { name: page.name }),
        coins: [...often].sort((a, b) => b[1] - a[1]).map(([coin]) => coin),
        kinds: [...new Set(list.map((t) => t.kind))],
      }
      return [place]
    })
    .sort((a, b) => b.won - a.won)
}
function rank(network: NetworkId) {
  const pages = people.shown(network)
  const all = pages.flatMap((page) => {
    const results = worked.get(nameOf(network, page.address))
    return results ? [{ page, results, fans: people.fans(network, page.address) }] : []
  })
  for (const days of BOARD_DAYS) {
    // With only a few on it, a place means nothing.
    const places = pages.length >= OPENS_WITH ? placesOf(all, days, now()) : []
    boards.set(`${network} ${days}`, { version: now(), days, people: pages.length, places })
  }
}
export function boardOf(network: NetworkId, days: BoardDays): Board {
  if (!boards.has(`${network} ${days}`)) rank(network)
  const board = boards.get(`${network} ${days}`) as Board
  // Somebody who turned their page off is gone at once, and not in ten minutes. A new name is there at once too.
  const shown = new Map(people.shown(network).map((p) => [p.address, p]))
  return {
    ...board,
    people: shown.size,
    places: board.places.flatMap(({ name: _, ...p }) => {
      const page = shown.get(p.address)
      return page ? [{ ...p, ...(page.name && { name: page.name }) }] : []
    }),
  }
}
/** What everybody with a page did in the last week. One answer, so nobody has to say whom they follow. */
export function latelyOf(network: NetworkId): Did[] {
  const since = now() - 7 * DAY
  return people
    .shown(network)
    .flatMap(({ address, name }) => {
      const r = worked.get(nameOf(network, address))
      return [...(r?.open ?? []), ...(r?.done ?? [])]
        .filter((trade) => (trade.closed ?? trade.opened) >= since)
        .map((trade) => ({ address, ...(name && { name }), trade }))
    })
    .sort((a, b) => (b.trade.closed ?? b.trade.opened) - (a.trade.closed ?? a.trade.opened))
    .slice(0, LATELY)
}

/** One after another, for ever. */
export function keepPeople(lines: Map<NetworkId, Stellar>) {
  const round = async () => {
    for (const [network, stellar] of lines) {
      for (const { address, guard } of people.shown(network))
        try {
          await work(network, address, guard)
          const g = await readGuard(stellar, guard)
          // Their address has another guard now, or none: whoever is there isn't who turned this on.
          if (!g || g.owner !== address || !GUARD_CODES.includes(g.code)) people.hide(network, address)
          else people.keepPasses(network, address, g.keys)
        } catch (e) {
          log('person-unread', { network, why: String((e as Error)?.message ?? e).slice(0, 200) })
        }
      rank(network)
    }
    setTimeout(round, EVERY).unref()
  }
  void round()
}
/** Somebody turned their page on, or changed it. */
export const met = (network: NetworkId, address: string, guard: string) =>
  void work(network, address, guard)
    .then(() => rank(network))
    .catch(() => undefined)

// ---- Everybody else on Stellar -----------------------------------------------------------------------------------------
type Swapped = ReturnType<NonNullable<ReturnType<typeof recorded>>['recent']>[number]
const lately = (s: Swapped): Lately => {
  const [sold, bought] = [s.sold, s.bought].map((c) => thingNamed(c)?.id ?? c) as [string, string]
  const about = aboutOf(sold, bought)
  const { op, at, who, usd, hash } = s
  return { id: op, at, who, usd, ...about, units: about.bought ? s.got : s.gave, ...(hash && { hash }) }
}
const LEAST = LIVE_FROM[0] * 100
let live: { looked: number; said: LiveNow } | undefined
/** More than so many a day are a robot's. */
let robots: { looked: number; who: Set<string> } | undefined
/** What's bought and sold on Stellar's Mainnet in the last hour, the same for everybody. */
export function liveNow(): LiveNow {
  const at = Date.now()
  if (live && at - live.looked < 4_000) return live.said
  const files = recorded()
  if (!files) return { at: now(), list: [] }
  if (!robots || at - robots.looked > 60_000)
    robots = { looked: at, who: files.busy(now() - DAY, LEAST, RESULTS.day) }
  const people = (list: Swapped[]) => list.filter((s) => !robots?.who.has(s.who))
  let list = people(files.recent(now() - HOUR, LEAST, 2_000))
  // Nobody for an hour: then the page says when the last one was.
  if (!list.length) list = people(files.final(LEAST, 500)).slice(0, 1)
  live = { looked: at, said: { at: now(), list: list.slice(0, 300).map(lately) } }
  return live.said
}
/** Somebody who isn't on Stillmine. There's no result: nobody can know what they paid before. */
export function strangerAt(address: string): Stranger {
  return { list: (recorded()?.theirs(address, 30) ?? []).map(lately) }
}

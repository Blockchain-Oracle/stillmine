/**
 * Carries an action from the approval to its end: hands it to our server, listens, and asks Stellar itself when our
 * server is slow, silent or says no. Saved before the first request, so a closed wallet picks up where it was.
 */
import { TIME } from '../config/index.ts'
import {
  type Action,
  after,
  type Event,
  isRunning,
  type Job,
  mayChange,
  needsLastLook,
  type Proof,
  type Way,
} from './action.ts'

/** Our server's word on a job. It can jump ahead: "happened" may be the first thing heard. */
export type Report = Event

export interface Server {
  /** Safe to repeat. The answer is wherever the job is by now. */
  hand(job: Job): Promise<Report>
  ask(network: Action['network'], id: string): Promise<Report | undefined>
  /** What to do with money an exchange wouldn't take. */
  choose(network: Action['network'], id: string, p: { way: Way; word: string }): Promise<void>
}

/**
 * The second half of a payment through a one-time address, without our server: looks how it stands on Stellar, and
 * sends the next paper itself if it has to. Safe to do beside our server: only one paper can ever count. For dollars on
 * their way to another network it only looks: nobody has to do anything for those.
 */
export type GoOn = (a: Action) => Promise<Event | undefined>

/**
 * Stellar itself, asked without our server. `quick`: only whether it happened, without looking for its record. `brings`:
 * and what it brought.
 */
export type Judge = (
  network: Action['network'],
  proof: Proof,
  until: number,
  how?: 'quick' | 'brings',
) => Promise<Event>

export interface Store {
  all(): Promise<Action[]>
  save(a: Action): Promise<void>
}

/** This device couldn't write it down, so it wasn't started: nothing was sent. */
export class NotSaved extends Error {
  override name = 'NotSaved'
}

export interface Engine {
  /** Saves it, then starts. Resolves once it's saved: from then on nothing is lost. Fails with `NotSaved`. */
  start(a: Action): Promise<void>
  /** Carries on with everything unfinished, also from other windows. Call it when the wallet opens. */
  resume(): Promise<void>
  /** Our server's word, from the live line. Followed again if it had been let go. */
  heard(id: string, r: Report): void
  /** What this device found out from Stellar by itself. */
  saw(id: string, e: Event): void
  /** For a payment an exchange wouldn't take: try it again, or bring it back. */
  choose(id: string, way: Way): Promise<void>
  list(): readonly Action[]
  watch(changed: () => void): () => void
  stop(): void
}

/** Stellar's own log is gone after a week, so a stopped one is only looked for that long. */
const FORGOTTEN = 7 * 24 * 60 * 60 * 1_000
/** Looks in quick order for an end that's surely there. After these, no faster than any other question. */
const LOOKS = 20

const brings = (a: Action) => (mayChange(a.what) ? 'brings' : undefined)
/** Another window has gone further with it: a later try ends later, and what happened stays so. */
const ahead = (kept: Action, mine: Action) =>
  kept.until > mine.until || (kept.state === 'done' && mine.state !== 'done')

const choice = (a: Action, way: Way) => ({ way, word: a.job.onward?.word ?? '' })

export function engine(p: {
  server: Server
  judge: Judge
  goOn: GoOn
  store: Store
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}): Engine {
  const now = p.now ?? Date.now
  const sleep = p.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms)))
  let actions: readonly Action[] = []
  let stopped = false
  const watchers = new Set<() => void>()
  const wakers = new Map<string, () => void>()
  const running = new Set<string>()

  const find = (id: string) => actions.find((a) => a.id === id)
  const show = (a: Action) => {
    actions = [a, ...actions.filter((x) => x.id !== a.id)].sort((x, y) => y.at - x.at)
    for (const w of watchers) w()
  }
  const tell = async (id: string, e: Event) => {
    const before = find(id)
    if (!before) return
    const next = after(before, e, now())
    if (next === before) return
    show(next)
    // If it can't be saved, an older copy is there. That one is looked up again, so nothing is lost.
    await p.store.save(next).catch(() => undefined)
  }
  /** Payments our server says happened. */
  const claims = new Map<string, Event>()
  /** Payments our server says are over, and how often we've looked for that ourselves. */
  const over = new Map<string, number>()
  /**
   * Our server's word. That something was paid is what people act on: they hand over goods, or forget about it. So this
   * device sees it on Stellar first. What our server adds, like the new balances, is only used beside that.
   */
  const told = async (id: string, said: Event) => {
    const a = find(id)
    // What a swap brought is read from Stellar alone, so nobody sees a number that's only our server's.
    const e =
      said.type === 'happened'
        ? { ...said, got: undefined, spare: undefined }
        : said.type === 'ended'
          ? { ...said, was: undefined }
          : said
    if (e.type === 'happened' && a && !a.job.onward) {
      const seen = a.end ?? a.mid
      if (a.state === 'done' || a.state === 'halfway')
        return tell(id, { ...e, ...(seen && { block: seen.block }), hash: seen?.hash ?? e.hash })
      claims.set(id, e)
      if (!isRunning(a)) return tell(id, { type: 'already' })
      return tell(id, e.hash ? { type: 'sent', hash: e.hash } : { type: 'taken' })
    }
    // Nobody but us looks after the way between two networks, so nobody else can say how it ended.
    if ((e.type === 'ended' || e.type === 'stuck') && !a?.job.onward) return
    if (e.type !== 'ended' || !a || a.state === 'done') return tell(id, e)
    over.set(id, 0)
    // It can be the first thing we hear. Then at least the money has left.
    if (a.state !== 'halfway') await tell(id, { type: 'happened', block: 0 })
  }
  /** Waits, but not longer than it takes for news to arrive. */
  const rest = (id: string, ms: number) =>
    Promise.race([
      sleep(ms),
      new Promise<void>((wake) => {
        wakers.set(id, wake)
      }),
    ])

  /** A server or Stellar that doesn't answer is never news about the money. */
  const quietly = async (question: () => Promise<Event | undefined>, id: string, hear = tell) => {
    const answer = await question().catch(() => undefined)
    if (answer) await hear(id, answer)
    return answer !== undefined
  }

  /** Asks Stellar itself. That an earlier try is over says nothing about one that was started in the meantime. */
  const look = (a: Action, how?: 'quick' | 'brings') =>
    quietly(async () => {
      const e = await p.judge(a.network, a.job.proof, a.until, how)
      return e.type === 'happened' || find(a.id)?.until === a.until ? e : undefined
    }, a.id)

  async function carry(id: string) {
    if (running.has(id)) return
    running.add(id)
    let asked = 0
    try {
      for (let a = find(id); a && !stopped; a = find(id)) {
        const { job, network } = a
        if (needsLastLook(a)) {
          // Nobody can still tell, and nothing of it can happen anymore.
          if (now() - a.since > FORGOTTEN) await tell(id, { type: 'not-seen', over: true })
          else await rest(id, TIME.refresh)
          const b = find(id)
          if (b && needsLastLook(b)) await look(b, brings(b))
          continue
        }
        if (!isRunning(a)) break
        if (a.state === 'halfway' && !job.onward) {
          // Between two networks there's nothing for anyone to do. Its record on Stellar is what it's found by.
          if (!a.mid?.hash) await look(a)
          const b = find(id)
          if (b?.mid?.hash) await quietly(() => p.goOn(b), id)
          if (find(id)?.state === 'halfway')
            await rest(id, now() - a.since < TIME.across ? TIME.judge : TIME.refresh)
          continue
        }
        if (a.state === 'halfway') {
          if (a.way) await p.server.choose(network, id, choice(a, a.way)).catch(() => undefined)
          const heard = over.has(id) || (await quietly(() => p.server.ask(network, id), id, told))
          const looks = over.get(id)
          const b = find(id)
          if (b?.state !== 'halfway') continue
          const late = !heard || now() - b.since >= TIME.still
          if (looks !== undefined || (late && now() - asked >= TIME.judge)) {
            asked = now()
            if (looks !== undefined) over.set(id, looks + 1)
            await quietly(() => p.goOn(b), id)
          }
          if (find(id)?.state === 'halfway')
            await rest(id, (looks ?? LOOKS) < LOOKS ? TIME.record : b.stuck ? TIME.refresh : TIME.follow)
          continue
        }
        const heard =
          claims.has(id) ||
          (a.state === 'handing'
            ? await quietly(() => p.server.hand(job), id, told)
            : await quietly(() => p.server.ask(network, id), id, told))
        const b = find(id)
        if (!b || !isRunning(b)) continue
        // Stellar decides when someone said no, when our server is silent, or when it's taking long.
        const claim = claims.get(id)
        const doubt = claim || b.state === 'checking' || !heard || now() - b.since >= TIME.still
        if (doubt && now() - asked >= (claim ? TIME.seen : TIME.judge)) {
          asked = now()
          const how = brings(b) ?? (claim && 'quick')
          await look(b, how)
          const seen = find(id)
          if (claim && (seen?.state === 'done' || seen?.state === 'halfway')) {
            await told(id, claim)
            // The link to its record came from our server. Stellar's own takes its place as soon as it's there.
            if (!(seen.end ?? seen.mid)?.hash) void look(b, brings(b))
          }
        }
        const c = find(id)
        if (!c || !isRunning(c)) continue
        await rest(id, claims.has(id) ? TIME.seen : c.state === 'waiting' ? TIME.follow : TIME.judge)
      }
    } finally {
      running.delete(id)
      wakers.delete(id)
      over.delete(id)
      claims.delete(id)
    }
  }
  /** Something came in from outside: take it in, and carry on with it now. */
  const news = (hear: typeof tell) => (id: string, e: Event) =>
    void hear(id, e).then(() => {
      wakers.get(id)?.()
      const a = find(id)
      if (a && isRunning(a)) void carry(id)
    })

  return {
    async start(a) {
      await p.store.save(a).catch(() => {
        throw new NotSaved()
      })
      show(a)
      // Another try of one that's still looked after: that wait is over now.
      wakers.get(a.id)?.()
      void carry(a.id)
    },
    async resume() {
      const saved = await p.store.all()
      const news = saved.filter((a) => {
        const mine = find(a.id)
        return !mine || ahead(a, mine)
      })
      const newer = new Set(news.map((a) => a.id))
      actions = [...news, ...actions.filter((a) => !newer.has(a.id))].sort((x, y) => y.at - x.at)
      for (const w of watchers) w()
      for (const { id } of news) wakers.get(id)?.()
      for (const a of actions) if (isRunning(a) || needsLastLook(a)) void carry(a.id)
    },
    heard: news(told),
    saw: news(tell),
    async choose(id, way) {
      await tell(id, { type: 'chosen', way })
      wakers.get(id)?.()
      void carry(id)
    },
    list: () => actions,
    watch(changed) {
      watchers.add(changed)
      return () => watchers.delete(changed)
    },
    stop() {
      stopped = true
      for (const wake of wakers.values()) wake()
    },
  }
}

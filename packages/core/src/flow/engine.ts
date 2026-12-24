/**
 * Carries an action from the approval to its end: hands it to our server, listens, and asks Stellar itself when our
 * server is slow, silent or says no. Saved before the first request, so a closed wallet picks up where it was.
 */
import { TIME } from '../config/index.ts'
import { type Action, after, type Event, isRunning, type Job, needsLastLook, type Proof } from './action.ts'

/** Our server's word on a job. It can jump ahead: "happened" may be the first thing heard. */
export type Report = Event

export interface Server {
  /** Safe to repeat. The answer is wherever the job is by now. */
  hand(job: Job): Promise<Report>
  ask(network: Action['network'], id: string): Promise<Report | undefined>
}

/** Stellar itself, asked without our server. */
export type Judge = (network: Action['network'], proof: Proof, until: number) => Promise<Event>

export interface Store {
  all(): Promise<Action[]>
  save(a: Action): Promise<void>
}

export interface Engine {
  /** Saves it, then starts. Resolves once it's saved: from then on nothing is lost. */
  start(a: Action): Promise<void>
  /** Carries on with everything unfinished. Call it when the wallet opens. */
  resume(): Promise<void>
  /** News from anywhere else, such as the live line. Followed again if it had been let go. */
  heard(id: string, r: Report): void
  list(): readonly Action[]
  watch(changed: () => void): () => void
  stop(): void
}

export function engine(p: {
  server: Server
  judge: Judge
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
  const put = (a: Action) => {
    actions = [a, ...actions.filter((x) => x.id !== a.id)].sort((x, y) => y.at - x.at)
    for (const w of watchers) w()
    return p.store.save(a)
  }
  const tell = async (id: string, e: Event) => {
    const before = find(id)
    if (!before) return
    const next = after(before, e, now())
    if (next !== before) await put(next)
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
  const quietly = async (question: () => Promise<Event | undefined>, id: string) => {
    const answer = await question().catch(() => undefined)
    if (answer) await tell(id, answer)
    return answer !== undefined
  }

  async function carry(id: string) {
    if (running.has(id)) return
    running.add(id)
    let asked = 0
    try {
      for (let a = find(id); a && !stopped; a = find(id)) {
        const { job, network, until } = a
        if (needsLastLook(a)) {
          await rest(id, TIME.refresh)
          await quietly(() => p.judge(network, job.proof, until), id)
          continue
        }
        if (!isRunning(a)) break
        const heard =
          a.state === 'handing'
            ? await quietly(() => p.server.hand(job), id)
            : await quietly(() => p.server.ask(network, id), id)
        const b = find(id)
        if (!b || !isRunning(b)) continue
        // Stellar decides when someone said no, when our server is silent, or when it's taking long.
        const doubt = b.state === 'checking' || !heard || now() - b.since >= TIME.still
        if (doubt && now() - asked >= TIME.judge) {
          asked = now()
          await quietly(() => p.judge(network, b.job.proof, until), id)
        }
        const c = find(id)
        if (!c || !isRunning(c)) continue
        await rest(id, c.state === 'waiting' ? TIME.follow : TIME.judge)
      }
    } finally {
      running.delete(id)
      wakers.delete(id)
    }
  }

  return {
    async start(a) {
      await put(a)
      void carry(a.id)
    },
    async resume() {
      const saved = await p.store.all()
      const known = new Set(actions.map((a) => a.id))
      actions = [...actions, ...saved.filter((a) => !known.has(a.id))].sort((x, y) => y.at - x.at)
      for (const w of watchers) w()
      for (const a of actions) if (isRunning(a) || needsLastLook(a)) void carry(a.id)
    },
    heard(id, r) {
      void tell(id, r).then(() => {
        wakers.get(id)?.()
        const a = find(id)
        if (a && isRunning(a)) void carry(id)
      })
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

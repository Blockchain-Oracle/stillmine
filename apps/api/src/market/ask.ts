/** Asking other people's free servers, and never more often than they allow. */
const FIVE_MINUTES = 300_000
export class Refused extends Error {}

/** `most`: in five minutes. Past it, or after being turned away, it waits. Payments use the same address of ours. */
export function polite(most: number) {
  const times: number[] = []
  let quiet = 0
  let turn: Promise<unknown> = Promise.resolve()
  const free = async () => {
    for (;;) {
      const now = Date.now()
      while (times.length && now - (times[0] as number) > FIVE_MINUTES) times.shift()
      const wait = Math.max(quiet - now, times.length < most ? 0 : (times[0] as number) + FIVE_MINUTES - now)
      if (wait <= 0) return void times.push(now)
      await new Promise((go) => setTimeout(go, wait + 50))
    }
  }
  return {
    /** How many were asked in the last five minutes. */
    get used() {
      return times.length
    },
    async json<T>(url: string, body?: unknown): Promise<T> {
      return (await (await this.ask(url, body)).json()) as T
    },
    /** A whole page, for a number that stands nowhere else. */
    async text(url: string): Promise<string> {
      return (await this.ask(url)).text()
    },
    async ask(url: string, body?: unknown): Promise<Response> {
      const mine = turn.then(free)
      turn = mine.catch(() => undefined)
      await mine
      const r = await fetch(url, {
        ...(body !== undefined && {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
        signal: AbortSignal.timeout(20_000),
      })
      if (r.status === 429 || r.status === 503) quiet = Date.now() + 60_000
      if (!r.ok) {
        await r.body?.cancel()
        throw new Refused(`${new URL(url).hostname} said ${r.status}`)
      }
      return r
    },
  }
}

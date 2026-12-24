/** What keeps one machine from using up what everyone shares. */
import type { Context, Next } from 'hono'

const MINUTE = 60_000
const MOST = 50_000

/** What the wider places a visitor is at may do together, beside what one may. */
const WIDER = 4

/**
 * How often one visitor may ask, in a minute. A whole office or phone network can share one address, so these are far
 * above what people do. `who`: the places they're at, the narrowest first. None, on a developer's own computer: nothing
 * is counted.
 */
export function often(most: number, who: (c: Context) => string[]) {
  const seen = new Map<string, number>()
  setInterval(() => seen.clear(), MINUTE).unref()
  return async (c: Context, next: Next) => {
    const places = who(c)
    // The widest first: once that one is over, nothing narrower is written down, so nobody can fill the list.
    for (let i = places.length - 1; i >= 0; i--) {
      const name = `${i} ${places[i]}`
      const n = (seen.get(name) ?? 0) + 1
      if (seen.size >= MOST) seen.clear()
      seen.set(name, n)
      if (n > most * WIDER ** i) return c.json({ error: 'limit' }, 429)
    }
    return next()
  }
}

/**
 * What we ask somebody else's server in a minute, for everyone together. People whose wallet we look after come first:
 * all the others share a part of it. `each`: for one address, however many ask about it. Past it, a wallet asks for itself.
 */
export function shares(most: number, others: number, each: number) {
  let [all, strange] = [0, 0]
  const by = new Map<string, number>()
  setInterval(() => {
    all = 0
    strange = 0
    by.clear()
  }, MINUTE).unref()
  return (ours: boolean, address: string) => {
    const its = by.get(address) ?? 0
    if (all >= most || its >= each || (!ours && strange >= others)) return false
    all++
    by.set(address, its + 1)
    if (!ours) strange++
    return true
  }
}

/** Lets this many through at once. The others wait their turn. */
export function gate(most: number) {
  let busy = 0
  const waiting: (() => void)[] = []
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (busy >= most) await new Promise<void>((go) => waiting.push(go))
    else busy++
    try {
      return await work()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else busy--
    }
  }
}

/** The same for each name apart, so slow work for one never holds up another. */
export function gates(most: number) {
  const all = new Map<string, { through: ReturnType<typeof gate>; inside: number }>()
  return async <T>(name: string, work: () => Promise<T>): Promise<T> => {
    const g = all.get(name) ?? { through: gate(most), inside: 0 }
    all.set(name, g)
    g.inside++
    try {
      return await g.through(work)
    } finally {
      if (!--g.inside) all.delete(name)
    }
  }
}

/**
 * Where a visitor is, the narrowest place first. With the newer addresses a home has a whole block of them, often 256
 * blocks, and a rented server up to 65,536. So the wider places count too.
 */
export function placesOf(ip: string): string[] {
  // An older address written the newer way is still one of its own.
  const older = /(?:\d{1,3}\.){3}\d{1,3}$/.exec(ip)?.[0]
  if (older || !ip.includes(':')) return [older ?? ip]
  const [front = '', back] = ip.split('::')
  const parts = front.split(':').filter(Boolean)
  const after = back === undefined ? [] : back.split(':').filter(Boolean)
  const whole = [...parts, ...Array(Math.max(0, 8 - parts.length - after.length)).fill('0'), ...after]
  const [a = '', b = '', c = '', d = ''] = whole.map((x) => x.padStart(4, '0').toLowerCase())
  const wide = [a, b, c].join(':')
  return [`${wide}:${d}`, `${wide}:${d.slice(0, 2)}`, wide]
}

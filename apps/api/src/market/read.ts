/** What the front answers about the market. It only reads what the collector made, so a question takes no time. */
import { gzipSync } from 'node:zlib'
import type { MarketList, Thing } from '@stillmine/core/market'
import type { Point, Price, Span } from '@stillmine/core/read/price'
import LOGOS from './logos.json' with { type: 'json' }
import { type Reader, reader, type Step } from './store.ts'
import { THINGS } from './things.ts'

let files: Reader | undefined
/** The collector makes the files the first time it runs, and we may be earlier. */
const open = () => {
  files ??= reader()
  return files
}
const LOOK = 5_000
/** Older than this, a price on it isn't today's. */
const STALE = 15 * 60_000
let kept: { looked: number; at: number; body: string; small: Buffer; things: Map<string, Thing> } | undefined
function look() {
  const now = Date.now()
  if (kept && now - kept.looked < LOOK) return kept
  const said = open()?.list('all')
  if (!said) return kept
  if (kept?.at === said.at) kept.looked = now
  else {
    const { things } = JSON.parse(said.body) as MarketList
    kept = {
      looked: now,
      ...said,
      small: gzipSync(said.body),
      things: new Map(things.flatMap((t) => [[t.id, t] as const, ...(t.on ? [[t.on, t] as const] : [])])),
    }
  }
  return kept
}

/** The one list, as it's sent. Squeezed once a minute, and not once for everybody who asks. */
export const theList = (squeezed: boolean): Uint8Array<ArrayBuffer> | string | undefined => {
  const k = look()
  return squeezed ? (k?.small as Uint8Array<ArrayBuffer> | undefined) : k?.body
}

/** How old the list is, in seconds. Nothing when there's none yet. */
export const listAge = () => {
  const k = look()
  return k && Math.round((Date.now() - k.at) / 1_000)
}

/** What a coin costs, when it's on the list. The same number as everywhere else in the app. */
export function listed(coin: string): Price | undefined {
  const k = look()
  const t = k && Date.now() - k.at < STALE ? k.things.get(coin) : undefined
  if (!t || t.thin) return undefined
  const before = t.ago[1]
  return { usd: t.usd, day: before ? t.usd / before - 1 : 0, at: k?.at }
}

const LINES: Record<Span, { step: Step; back: number }> = {
  '1D': { step: 15, back: 86_400 },
  '1W': { step: 60, back: 7 * 86_400 },
  '1M': { step: 1440, back: 30 * 86_400 },
  '1Y': { step: 1440, back: 365 * 86_400 },
}
/** Its line. Nothing when it isn't on the list, or when we haven't its past yet. */
export function listedLine(coin: string, span: Span): Point[] | undefined {
  const t = look()?.things.get(coin)
  if (!t) return undefined
  const { step, back } = LINES[span]
  const now = Math.floor(Date.now() / 1_000)
  const line = open()
    ?.before(t.id, step, now, Math.ceil(back / 60 / step))
    .filter((c) => c.at > now - back)
    .map((c): Point => [Math.min(c.at + step * 60, now) * 1_000, c.close])
  return line && line.length > 2 ? line : undefined
}

const PICTURES = LOGOS as Record<string, string>
const NAMED = new Map(THINGS.map((t) => [t.id, t.code]))
/** Its maker's own picture. */
export function listedLogo(id: string): Buffer | undefined {
  const code = NAMED.get(id)
  const said = code && PICTURES[code]
  return said ? Buffer.from(said, 'base64') : undefined
}

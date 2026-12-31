/** A round somebody shared, as a chat shows it: a question until it's over, and then how it ended. The prices are Stellar's. */
import { ROUND } from '@stillmine/core/config'
import { curve, wavesUnder } from '@stillmine/core/market/waves'
import { endsAt, type Round } from '@stillmine/core/rounds/check'
import { placesOfWay } from '@stillmine/core/rounds/turns'
import { candlesOf, listedLogo, pricesIn } from '../market/read.ts'
import { between, DOWN, framed, HIGH, INK, plain, SIDE, SOFT, text, UP, WIDE } from './card.ts'

/** The part of the picture that's the graph, from here down, and the air over and under its line. */
const [TOP, AIR] = [372, 34]
/** Before the start there's as much of its price as the round is long: it needs something to be higher than. */
const beforeOf = (r: Round, now: number) => Math.max(r.minutes * 60, r.start - now + 600)
const THREADS = 9
/** Seconds after its end in which Stellar's price can still come. Older than that, and we weren't there to hear it. */
const LATE = 3_600

const clock = (at: number) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(at * 1_000)
const date = (at: number) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(at * 1_000)

const thing = (r: Round) => (r.coin === 'XLM' ? 'native' : r.coin)
type Point = [at: number, usd: number]

/** What's known of it now. `is` is part of the picture's address, so a chat never keeps a question that has its answer. */
export function roundIs(r: Round, now = Date.now() / 1_000) {
  const [name, end] = [ROUND.coins[r.coin].name, endsAt(r)]
  const back = beforeOf(r, now)
  const heard = pricesIn(r.coin, r.start - back, Math.min(end, now))
  const at = (when: number) => heard.find(([t]) => t === when)?.[1]
  const [from, to] = [at(r.start), at(end)]
  // A whole day begins and ends at midnight, so only its dates say when that is.
  const day = r.minutes >= 1_440
  const [starts, ends] = day ? [date(r.start), date(end)] : [clock(r.start), clock(end)]
  const times = day ? `${starts} to ${ends}, 00:00 UTC` : `${starts} to ${ends} UTC, ${date(end)}`
  const over = from !== undefined && to !== undefined
  const by = over ? to - from : 0
  const [n, digits] = [Math.abs(by), placesOfWay(Math.abs(by), from ?? 0)]
  const way = `$${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
  return {
    ...{ name, back, end, from, to, heard, times, by },
    is: over
      ? `${by > 0 ? 'up' : by < 0 ? 'down' : 'same'}`
      : now < r.start
        ? 'opens'
        : now < end + LATE
          ? 'runs'
          : 'past',
    /** Short, for the picture. */
    big: !over ? 'Up or Down?' : by ? `${by > 0 ? 'Up' : 'Down'} by ${way}` : 'The same price',
    title: !over
      ? now < end + LATE
        ? `Will ${name} be higher ${day ? 'on' : 'at'} ${ends} than ${day ? 'on' : 'at'} ${starts}?`
        : `${name}, up or down?`
      : by
        ? `${by > 0 ? 'Up' : 'Down'} won. ${name} went ${by > 0 ? 'up' : 'down'} by ${way}`
        : `${name} ended where it began`,
  }
}

/** Its price minute by minute while we still have that, moved so that it goes through Stellar's own at the start. */
async function lineOf(r: Round, x: ReturnType<typeof roundIs>): Promise<Point[]> {
  const step = r.minutes > 60 ? 15 : 1
  const list = (await candlesOf(thing(r), step).catch(() => undefined))?.list ?? []
  const [first, last] = [r.start - x.back, Math.min(x.end, Date.now() / 1_000)]
  // What a candle ended at is the price at its end.
  const near = list.flatMap(([at, , , , close]): Point[] => {
    const t = Math.min(at + step * 60, last)
    return at + step * 120 >= first && at < last ? [[t, close]] : []
  })
  if (near.length < 5 || ((near[0] as Point)[0] > r.start && x.heard.length)) return x.heard
  const began = near.findLast(([t]) => t <= r.start)?.[1]
  const off = x.from !== undefined && began !== undefined ? x.from - began : 0
  const line = near.map(([t, usd]): Point => [t, usd + off])
  return x.to === undefined ? line : [...line.filter(([t]) => t < x.end), [x.end, x.to]]
}

export async function roundCard(r: Round, x = roundIs(r)): Promise<string> {
  const line = await lineOf(r, x)
  const { end, from, by } = x
  const beat = from ?? line.at(-1)?.[1]
  const [low, high] = line.reduce(([a, b], [, usd]) => [Math.min(a, usd), Math.max(b, usd)], [
    beat ?? 0,
    beat ?? 0,
  ] as [number, number])
  // A price that hardly moved is drawn as one that hardly moved.
  const spare = Math.max(0, high * 0.0008 - (high - low)) / 2
  const range = high - low + spare * 2 || 1
  const tall = HIGH - TOP
  const xOf = (t: number) => ((t - (end - r.minutes * 60 - x.back)) / (r.minutes * 60 + x.back)) * WIDE
  const yOf = (usd: number) => TOP + AIR + (1 - (usd - low + spare) / range) * (tall - AIR * 2 - 8)
  const points = between(line.map(([t, usd]) => [xOf(t), yOf(usd)] as [number, number]))
  const [starts, even] = [xOf(r.start), yOf(beat ?? low)]
  const inside = points.filter(([px]) => px >= starts)
  const won = by > 0 ? UP : by < 0 ? DOWN : SOFT
  // Between the line and the price to beat: the score.
  const threads = Array.from({ length: THREADS }, (_, i) => {
    const k = (i + 1) / (THREADS + 1)
    return curve(
      inside.map(
        ([px, py]) => [px, even + (py - even) * k + 1.6 * Math.sin(px / 30 + i)] as [number, number],
      ),
    )
  })
  const open = x.to === undefined
  return framed({
    name: `${x.name}, ${r.minutes < 60 ? `${r.minutes} minutes` : r.minutes < 1_440 ? `${r.minutes / 60} hour${r.minutes > 60 ? 's' : ''}` : '1 day'}`,
    logo: listedLogo(thing(r)),
    inside: `${text(SIDE - 6, 258, Math.min(124, (124 * 13) / x.big.length), plain(x.big), `letter-spacing="-4" fill="${open ? INK : won}"`)}
${text(SIDE, 322, 34, plain(x.times), `font-weight="500" fill="${SOFT}"`)}
${
  points.length > 1 && beat !== undefined
    ? `<g fill="none" stroke-linejoin="round" stroke-linecap="round">
${open ? `<rect x="${starts}" y="${TOP}" width="${WIDE - starts}" height="${even - TOP}" fill="#e3f4ea"/><rect x="${starts}" y="${even}" width="${WIDE - starts}" height="${HIGH - even}" fill="#fbe9e8"/>` : ''}
<g transform="translate(0 ${TOP})">${wavesUnder(
        points.filter(([px]) => px <= starts + 1).map(([px, py]) => [px, py - TOP] as [number, number]),
        tall,
        13,
      )
        .map(
          ({ d, pale }) =>
            `<path d="${d}" stroke="#a3a29b" stroke-width="1.5" opacity="${pale.toFixed(2)}"/>`,
        )
        .join('')}</g>
<clipPath id="over"><rect x="${starts}" y="${TOP}" width="${WIDE - starts}" height="${even - TOP}"/></clipPath>
<clipPath id="under"><rect x="${starts}" y="${even}" width="${WIDE - starts}" height="${HIGH - even}"/></clipPath>
${inside.length > 1 ? `<g clip-path="url(#over)" stroke="${UP}">${threads.map((d) => `<path d="${d}" stroke-width="2" opacity=".55"/>`).join('')}</g><g clip-path="url(#under)" stroke="${DOWN}">${threads.map((d) => `<path d="${d}" stroke-width="2" opacity=".55"/>`).join('')}</g>` : ''}
<path d="M${starts} ${TOP}V${HIGH}" stroke="#a3a29b" stroke-width="1.5"/>
<path d="M${starts} ${even.toFixed(1)}H${WIDE}" stroke="${INK}" stroke-width="3" stroke-dasharray="1 9"/>
<path d="${curve(points)}" stroke="${INK}" stroke-width="6"/></g>
${open ? text(WIDE - SIDE, (TOP + even) / 2 + 12, 34, 'Up', `text-anchor="end" fill="${UP}"`) + text(WIDE - SIDE, (even + HIGH) / 2 + 12, 34, 'Down', `text-anchor="end" fill="${DOWN}"`) : `<circle cx="${WIDE - 14}" cy="${(points.at(-1) as [number, number])[1].toFixed(1)}" r="11" fill="${won}" stroke="#fff" stroke-width="5"/>`}`
    : ''
}`,
  })
}

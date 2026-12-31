/** The pictures shared links have in a chat. A coin's: its logo, what it costs and when that was, and its day with threads under it. */
import type { Thing } from '@stillmine/core/market'
import { curve, pointsOf, wavesUnder } from '@stillmine/core/market/waves'

/** What WhatsApp, Telegram, X and iMessage all show whole. */
export const [WIDE, HIGH] = [1200, 630]
export const SIDE = 72
/** The part of it that's the coin's day, and how many threads hang there. */
const [DEEP, THREADS] = [290, 16]
export const [INK, SOFT, UP, DOWN] = ['#111110', '#6d6c66', '#097941', '#c92a2f']

/** A name can hold anything, and never becomes a part of the page or the picture it stands in. */
export const plain = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\p{Cc}/gu, ' ')

/** Our mark: two lines round the same middle. */
const lines = [-0.24, 0.24].map((by) =>
  curve(
    Array.from({ length: 97 }, (_, i): [number, number] => {
      const a = (i * Math.PI) / 48
      const r = 19.4 * (1 + by * Math.cos(4 * a))
      return [32 + r * Math.cos(a), 32 + r * Math.sin(a)]
    }),
  ),
)
/** Twice as many points between them, so on a picture this wide the threads hang close under the line. */
export const between = (points: readonly [number, number][]) =>
  points.flatMap((a, i): [number, number][] => {
    const b = points[i + 1]
    if (!b) return [a]
    return [0, 1 / 3, 2 / 3].map((k) => [
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k * k * (3 - 2 * k),
    ])
  })
export const text = (x: number, y: number, size: number, says: string, more = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" ${more}>${says}</text>`

/** What every picture has: whose it is, and which coin. */
export const framed = ({ name, logo, inside }: { name: string; logo: Buffer | undefined; inside: string }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${WIDE}" height="${HIGH}" font-family="Geist" font-weight="600" fill="${INK}">
<rect width="${WIDE}" height="${HIGH}" fill="#fff"/>
<clipPath id="round"><circle cx="${SIDE + 36}" cy="100" r="36"/></clipPath>
${logo ? `<image x="${SIDE}" y="64" width="72" height="72" clip-path="url(#round)" xlink:href="data:image/png;base64,${logo.toString('base64')}"/>` : ''}
${text(SIDE + (logo ? 92 : 0), 114, 40, plain(name), 'letter-spacing="-1"')}
<svg x="${WIDE - SIDE - 192}" y="78" width="44" height="44" viewBox="0 0 64 64"><rect width="64" height="64" rx="17" fill="#ffd81f"/><path d="${lines.join('')}" fill="none" stroke="#1f1607" stroke-width="4.6"/></svg>
${text(WIDE - SIDE, 111, 32, 'Stillmine', 'text-anchor="end" letter-spacing="-0.6"')}
${inside}
</svg>`

export function coinCard({
  of,
  price,
  change,
  logo,
  when,
}: {
  of: Thing
  price: string
  /** Missing: nobody knows what it cost a day ago. */
  change: { says: string; up: boolean } | undefined
  /** A PNG. */
  logo: Buffer | undefined
  when: string
}): string {
  const points = pointsOf([...of.line, of.usd], WIDE, DEEP * 0.66, 38, 2)
  const big = Math.min(136, (136 * 11) / price.length)
  return framed({
    name: of.name,
    logo,
    inside: `${text(SIDE - 6, 274, big, plain(price), `letter-spacing="${(-big / 30).toFixed(1)}"`)}
<text x="${SIDE}" y="342" font-size="34" font-weight="500" fill="${SOFT}">${
      change
        ? `<tspan fill="${change.up ? UP : DOWN}" font-weight="600">${plain(change.says)}</tspan><tspan dx="10">today</tspan>`
        : ''
    }<tspan${change ? ' dx="28"' : ''}>${plain(when)}</tspan></text>
${
  of.line.length > 1
    ? `<g transform="translate(0 ${HIGH - DEEP})" fill="none" stroke-linejoin="round" stroke-linecap="round">${wavesUnder(
        between(points),
        DEEP,
        THREADS,
      )
        .map(
          ({ d, pale }) =>
            `<path d="${d}" stroke="${plain(of.tint)}" stroke-width="1.6" opacity="${pale.toFixed(2)}"/>`,
        )
        .join('')}<path d="${curve(points)}" stroke="${INK}" stroke-width="6"/></g>`
    : ''
}`,
  })
}

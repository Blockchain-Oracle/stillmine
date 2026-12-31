/**
 * The curves of a price, as lines for an SVG: a small one for a row, and one with waves hanging under it for a card. The
 * same ones are on a screen, in a shared link's picture and on a phone's widget.
 */

type At = [x: number, y: number]
const mix = (a: number, b: number, k: number) => a + (b - a) * k

/** Through every point, and never past one: a price that didn't fall isn't drawn as if it did. */
export function curve(points: readonly At[]): string {
  const [first] = points
  if (!first) return ''
  let d = `M${first[0].toFixed(1)} ${first[1].toFixed(1)}`
  for (let i = 0; i < points.length - 1; i++) {
    const [b, c] = [points[i] as At, points[i + 1] as At]
    const [a, e] = [points[i - 1] ?? b, points[i + 2] ?? c]
    const within = (v: number) => Math.max(Math.min(b[1], c[1]), Math.min(Math.max(b[1], c[1]), v))
    d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${within(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${within(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`
  }
  return d
}

/** A price that hardly moved is drawn as one that hardly moved. */
const STILL = 0.01
/** `w`, `h`: its size. `top`, `foot`: the room over it and under it. */
export function pointsOf(prices: readonly number[], w: number, h: number, top = 3, foot = 3): At[] {
  const [low, high] = [Math.min(...prices), Math.max(...prices)]
  const room = Math.max(0, high * STILL - (high - low)) / 2
  const range = high - low + room * 2 || 1
  return prices.map((p, i) => [
    (i / Math.max(1, prices.length - 1)) * w,
    h - foot - ((p - low + room) / range) * (h - foot - top),
  ])
}

/** The lines that hang under it. Each lies a little lower and waves a little more, as they do under a balance. */
export function wavesUnder(points: readonly At[], h: number, many: number): { d: string; pale: number }[] {
  return Array.from({ length: many }, (_, i) => {
    const k = i + 1
    const deep = (k / many) ** 1.1
    // It lies under the lowest thing near it, so it never crosses the line.
    const near = 1 + Math.round(k * 0.7)
    const low = points.map((_, n) =>
      Math.max(...points.slice(Math.max(0, n - near), n + near + 1).map((p) => p[1])),
    )
    const hung = low.map((_, n) => {
      const some = low.slice(Math.max(0, n - near), n + near + 1)
      return some.reduce((a, b) => a + b) / some.length
    })
    const d = curve(
      hung.map((y, n): At => {
        const x = points[n]?.[0] ?? 0
        return [x, mix(y, h + 2, deep) + 2.5 * deep * Math.sin(x / 34 + k * 0.7)]
      }),
    )
    return { d, pale: 0.7 * (1 - deep * 0.8) }
  })
}

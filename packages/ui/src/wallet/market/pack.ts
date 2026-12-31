/**
 * Who has it, as discs. Each is as large as its part of all there is, and everybody else is a crowd of dots around them,
 * closer together the more they have.
 */
export interface Disc {
  x: number
  y: number
  r: number
}
export interface Packed {
  discs: (Disc | undefined)[]
  crowd: Disc[]
}

/** How much of the picture they fill. A small one needs a little more to be seen. */
const [FILLS, FILLS_SMALL] = [0.57, 0.62]
/** The turn between one try and the next that never comes back to the same place. */
const TURN = 2.39996
const TRIES = 6_000

/** The same place always gives the same number between nothing and one, so the crowd stands still. */
const chance = (a: number, b: number, k: number) => {
  const n = Math.sin(a * k + b * 78.233) * 43_758.5453
  return n - Math.floor(n)
}

export function pack(parts: readonly number[], w: number, h: number, small = false): Packed {
  const room = w * h * (small ? FILLS_SMALL : FILLS)
  const [cx, cy, wide] = [w / 2, h / 2, Math.sqrt(w / h)]
  const got: Disc[] = []
  const free = (x: number, y: number, r: number, gap: number, edge = 1) =>
    x - r >= edge &&
    x + r <= w - edge &&
    y - r >= 1 &&
    y + r <= h - 1 &&
    got.every((c) => Math.hypot(c.x - x, c.y - y) >= c.r + r + gap)
  const discs = parts.map((part): Disc | undefined => {
    const r = Math.min(h / 2 - 3, Math.max(small ? 1.5 : 5, Math.sqrt((part * room) / Math.PI)))
    for (let i = 0; i < TRIES; i++) {
      const far = Math.sqrt(i) * (small ? 0.8 : 1.9)
      const disc = { x: cx + Math.cos(i * TURN) * far * wide, y: cy + (Math.sin(i * TURN) * far) / wide, r }
      if (!free(disc.x, disc.y, r, small ? 1 : 3)) continue
      got.push(disc)
      return disc
    }
    return undefined
  })
  const rest = Math.max(0, 1 - parts.reduce((sum, p) => sum + p, 0))
  const size = small ? 1 : 2.7
  const many = Math.min(small ? 60 : 640, Math.round(((rest * room) / (Math.PI * size * size)) * 0.72))
  if (!many) return { discs, crowd: [] }
  // Evenly over the whole picture. They stand wider apart until there are no more than their part allows.
  for (let step = small ? 3 : 7.2; step < 40; step += 0.6) {
    const crowd: Disc[] = []
    for (let row = 0; row * step * 0.866 < h + step; row++)
      for (let i = -1; i * step < w + step; i++) {
        const [a, b] = [chance(i, row, 12.9898), chance(i, row, 39.346)]
        const x = i * step + ((row % 2) * step) / 2 + (a - 0.5) * step * 0.34
        const y = row * step * 0.866 + (b - 0.5) * step * 0.34
        const r = size * (0.7 + a * 0.5)
        if (free(x, y, r, small ? 1 : 3, small ? 1 : -2 * r)) crowd.push({ x, y, r })
      }
    if (small)
      return {
        discs,
        crowd: crowd
          .map((c) => ({ c, far: Math.hypot((c.x - cx) / wide, (c.y - cy) * wide) }))
          .sort((a, b) => a.far - b.far)
          .slice(0, many)
          .map(({ c }) => c),
      }
    if (crowd.length <= many * 1.05) return { discs, crowd }
  }
  return { discs, crowd: [] }
}

const n = (v: number) => v.toFixed(1)
/** All of them as one drawing. */
export const drawnDiscs = (all: readonly Disc[]) =>
  all
    .map(
      ({ x, y, r }) =>
        `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`,
    )
    .join('')

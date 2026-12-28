/** The fine lines a bank prints inside a PIN letter, so nobody reads through it. These are the wallet's own. */
import { weaveOf } from '../face.tsx'

const known = new Map<string, string>()
/** Two sets of waves that lean against each other, from the address. `w` and `h` are what they have to cover. */
export function printOf(of: string, w: number, h: number): string {
  const id = `${of} ${w} ${h}`
  const was = known.get(id)
  if (was) return was
  const { wave, turn } = weaveOf(of)
  const half = wave / 5
  const each = 6.5
  const [deep, steep] = [each * 1.5, 1.9]
  let d = ''
  for (const way of [1, -1])
    for (let i = -2; i * each < h + deep * 2; i++) {
      const from = -((((way * i * turn * half) % (2 * half)) + 2 * half) % (2 * half))
      const y = (i * each).toFixed(1)
      d += `M${from.toFixed(1)} ${y}q${(half / 2).toFixed(1)} ${(deep * steep * way).toFixed(1)} ${half.toFixed(1)} 0`
      // Each next half turns over by itself.
      for (let x = from + half; x < w; x += half) d += `t${half.toFixed(1)} 0`
    }
  known.set(id, d)
  return d
}

/** The squares of a code for a camera, as one shape. */
import { encode } from 'uqr'

/** `leaves`: how far from its middle nothing is drawn, for a mark. It repairs itself round that. */
export function cells(text: string, leaves = 0): { path: string; size: number } {
  // A long one has smaller squares. On a clean screen it can do with less to repair itself, and they stay bigger.
  const { data, size } = encode(text, { ecc: leaves ? 'H' : text.length > 100 ? 'L' : 'M', border: 0 })
  const off = (at: number) => Math.abs(at - (size - 1) / 2) < leaves
  const path = data
    .flatMap((row, y) => row.map((on, x) => (on && !(off(x) && off(y)) ? `M${x} ${y}h1v1h-1z` : '')))
    .join('')
  return { path, size }
}

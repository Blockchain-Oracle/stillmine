/** The numbers and lines behind every face. No page in here, so scripts and the front page draw exactly the same ones. */
import type { InkName } from '@stillmine/tokens'

/** The same small numbers for the same address, on every device. */
function numbers(address: string) {
  let h = 2166136261
  for (const c of address) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 2 ** 32
  }
}
/** Eight, and their order never changes, or people's wallets would change colour. Green and red say in and out. */
export const INKS = [
  ...(['teal', 'indigo', 'cobalt', 'plum', 'slate', 'yellow', 'sky', 'apricot'] as const),
] satisfies InkName[]
const pick = (next: () => number): InkName => INKS[Math.floor(next() * INKS.length)] ?? 'teal'
export const inkOf = (address: string) => pick(numbers(address))
/** How the lines under the balance wave: how long, and how far each one is turned from the one before it. */
export function weaveOf(address: string) {
  const next = numbers(`weave ${address}`)
  return { wave: 74 + next() * 60, turn: 0.32 + next() * 0.3 }
}

/** What makes one address's lines its own: how often they wave round, how deep, and how far each is turned. */
export function shapeOf(address: string) {
  const next = numbers(address)
  pick(next)
  return { waves: 5 + Math.floor(next() * 7), deep: 0.1 + next() * 0.12, lean: 0.45 + next() * 0.55 }
}
type Shape = ReturnType<typeof shapeOf>
/** One ring of them, a line for each copy. The second ring lies inside the first, and leans the other way. `large`: smooth at any size. */
export const ring = ({ waves, deep, lean }: Shape, inside: boolean, copies: number, large = false) =>
  Array.from({ length: copies }, (_, c) => {
    const steps = waves * (large ? 26 : 14)
    const to = (n: number) => n.toFixed(large ? 2 : 1)
    let d = ''
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2
      const turned = ((inside ? -c : c) * lean * Math.PI * 2) / copies
      const r = (inside ? 17 : 36) * (1 + deep * Math.cos(waves * a + turned))
      d += `${i ? 'L' : 'M'}${to(50 + r * Math.cos(a))} ${to(50 + r * Math.sin(a))}`
    }
    return `${d}Z`
  })

/** `small`: fewer lines, or they'd run into each other. `named`: a letter stands in the middle. */
export function drawn(address: string, small: boolean, named: boolean): string {
  const [shape, copies] = [shapeOf(address), small ? 4 : 7]
  // Without a letter there's room for the second ring.
  return [...ring(shape, false, copies), ...(named ? [] : ring(shape, true, copies))].join('')
}

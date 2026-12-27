/** Everything that's drawn the way a banknote is, from the address itself: a wallet's colour, its weave, people's pictures. */
import type { InkName } from '@stillmine/tokens'
import { type CSSProperties, memo } from 'react'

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
/** One ring of them, a line for each copy. The second ring lies inside the first, and leans the other way. */
export const ring = ({ waves, deep, lean }: Shape, inside: boolean, copies: number) =>
  Array.from({ length: copies }, (_, c) => {
    const steps = waves * 14
    let d = ''
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2
      const turned = ((inside ? -c : c) * lean * Math.PI * 2) / copies
      const r = (inside ? 17 : 36) * (1 + deep * Math.cos(waves * a + turned))
      d += `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`
    }
    return `${d}Z`
  })

/** Below this, fewer and thicker lines: more would run into each other. */
const SMALL = 32
export function drawn(address: string, small: boolean, named: boolean): string {
  const [shape, copies] = [shapeOf(address), small ? 4 : 7]
  // Without a letter there's room for the second ring.
  return [...ring(shape, false, copies), ...(named ? [] : ring(shape, true, copies))].join('')
}

/** Account 1 and Account 2 aren't both "A". */
export const initial = (name: string) => name.match(/ (\d{1,2})$/)?.[1] ?? [...name][0]?.toUpperCase()

/** A coin nobody has a picture of: struck in a colour of its own, with its first letter. */
export const Minted = memo(({ id, code, big }: { id: string; code: string; big?: boolean }) => (
  <span className={`wl-logo wl-minted ${big ? 'wl-big' : ''}`} data-face={inkOf(id)} aria-hidden="true">
    <svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden="true">
      <path d={drawn(id, true, true)} strokeWidth={2} />
    </svg>
    <b>{initial(code)}</b>
  </span>
))

/** Somebody's picture, from their address, with a letter when there's a name for them. */
export const Face = memo(
  ({ of, name, size = 42 }: { of: string; name?: string | undefined; size?: number }) => (
    <span
      className="wl-face"
      data-face={inkOf(of)}
      style={{ '--size': `${size}px` } as CSSProperties}
      aria-hidden="true"
    >
      <svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden="true">
        <path d={drawn(of, size < SMALL, !!name)} strokeWidth={size < SMALL ? 2.6 : 1.3} />
      </svg>
      {name && <b>{initial(name)}</b>}
    </span>
  ),
)

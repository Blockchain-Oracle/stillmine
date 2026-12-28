/** Everything that's drawn the way a banknote is, from the address itself: a wallet's colour, its weave, people's pictures. */
import { type CSSProperties, memo } from 'react'
import { drawn, inkOf } from './shape.ts'

export { drawn, INKS, inkOf, ring, shapeOf, weaveOf } from './shape.ts'

/** Below this, fewer and thicker lines: more would run into each other. */
const SMALL = 32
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

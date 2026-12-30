/** `waits`: nobody is ahead. `asks`: Stellar is deciding, so it goes round. `next`: one they can join. */
export type How = 'waits' | 'ahead' | 'behind' | 'asks' | 'next'

/** Once round a circle of 28, in the ring's own units. The phone knows no other. */
const ROUND_IT = 2 * Math.PI * 28
/** `thick` has room for a line that would stick out: a phone cuts off what's drawn outside its box. */
export const TimeRing = ({ part, how, thick }: { part: number; how: How; thick?: boolean }) => (
  <svg className="wl-ring" viewBox={thick ? '-2 -2 64 64' : '0 0 60 60'} aria-hidden="true" data-how={how}>
    <circle cx="30" cy="30" r="28" />
    <circle
      cx="30"
      cy="30"
      r="28"
      transform="rotate(-90 30 30)"
      style={{ strokeDasharray: `${((how === 'asks' ? 0.28 : part) * ROUND_IT).toFixed(1)} 200` }}
    />
  </svg>
)

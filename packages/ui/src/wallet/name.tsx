/** Our name with our mark beside it, on every page that says whose it is. */

/** One of the two lines of our mark, as a path. */
export const line = (by: number) =>
  `M${Array.from({ length: 96 }, (_, i) => {
    const a = (i * Math.PI) / 48
    const r = 19.4 * (1 + by * Math.cos(4 * a))
    return `${(32 + r * Math.cos(a)).toFixed(1)} ${(32 + r * Math.sin(a)).toFixed(1)}`
  }).join('L')}Z`
const BOTH = line(-0.24) + line(0.24)

export const Mark = ({ size }: { size?: number }) => (
  <svg viewBox="0 0 64 64" {...(size && { width: size, height: size })} aria-hidden="true">
    <rect width="64" height="64" rx="17" fill="#ffd81f" />
    <path d={BOTH} fill="none" stroke="#1f1607" strokeWidth="4.6" strokeLinejoin="round" />
  </svg>
)
/** As on a phone's own screen. On a page of our yellow only its lines are seen. */
export const Name = ({ className = '' }: { className?: string }) => (
  <span className={`sc-name ${className}`}>
    <Mark />
    <span>Stillmine</span>
  </span>
)

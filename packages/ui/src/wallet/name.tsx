/** Our name with our mark beside it, on every page that says whose it is. */
import ours from '../logos/ring.webp'

/** One of the two lines our ring is woven from, as a path: for where they move. */
export const line = (by: number) =>
  `M${Array.from({ length: 96 }, (_, i) => {
    const a = (i * Math.PI) / 48
    const r = 19.4 * (1 + by * Math.cos(4 * a))
    return `${(32 + r * Math.cos(a)).toFixed(1)} ${(32 + r * Math.sin(a)).toFixed(1)}`
  }).join('L')}Z`

/** Only the ring, with whatever page it stands on round it. */
export const Mark = ({ size = 32 }: { size?: number }) => <img src={ours} alt="" width={size} height={size} />
export const Name = ({ className = '' }: { className?: string }) => (
  <span className={`sc-name ${className}`}>
    <Mark />
    <span>Stillmine</span>
  </span>
)

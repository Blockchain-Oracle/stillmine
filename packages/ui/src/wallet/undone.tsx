/**
 * In place of a whole list that couldn't be read. Our ring has come open round what's missing. It's asked for again by
 * itself, and while it is, the ring turns and draws close. Once the list is there, it stands here instead.
 */
import { t } from '@lingui/core/macro'
import { type ComponentType, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { useOnline } from '../data.tsx'
import { type Icon, WifiOff } from '../icons.tsx'
import { Button } from '../parts.tsx'
import type { Doing } from './gate/figure.tsx'
import './undone.css'

/** What's missing by itself, until the ring is here or when it can't come: this may be all that reached them. */
const Alone = ({ children }: { children?: ReactNode }) => <span className="un-alone">{children}</span>
type Rings = ComponentType<{ doing: Doing; turns: boolean; children: ReactNode }>
const Ring = lazy<Rings>(() =>
  import('./gate/figure.tsx').then((m) => ({ default: m.Figure as Rings })).catch(() => ({ default: Alone })),
)

/** How long until it's asked for again, and no longer than the last of these. */
const WAITS = [3_000, 6_000, 12_000, 30_000]
/** A server that isn't there says so at once. Then the ring is still seen to go round. */
const SEEN = 1_200
/** How much of the ring is left, and how long it takes to draw close. */
const OPEN = { at: 3, of: 4, ms: 5_000 }

/**
 * Whether a list isn't coming. Once it didn't, that stays so until it's there, so the page doesn't go back to loading
 * each time it's asked for again.
 */
export const isLost = (
  q: { data?: unknown; failureCount: number; errorUpdateCount: number },
  online: boolean,
) => q.data === undefined && (!online || q.errorUpdateCount > 0 || q.failureCount > 1)

export function Undone({
  title,
  text,
  icon: Missing,
  busy,
  again,
  children,
}: {
  title: string
  /** What's to be said about it, if it isn't that their money is fine. */
  text?: string | undefined
  icon: Icon
  busy: boolean
  again: () => void
  children?: ReactNode
}) {
  const online = useOnline()
  const [seen, setSeen] = useState(false)
  const times = useRef(0)
  const ask = useRef(again)
  ask.current = again
  const trying = online && (busy || seen)
  useEffect(() => {
    if (!busy) return
    setSeen(true)
    const over = setTimeout(() => setSeen(false), SEEN)
    return () => clearTimeout(over)
  }, [busy])
  useEffect(() => {
    if (trying || !online) return
    const next = setTimeout(
      () => {
        times.current++
        ask.current()
      },
      WAITS[Math.min(times.current, WAITS.length - 1)],
    )
    return () => clearTimeout(next)
  }, [trying, online])
  const missing = online ? <Missing size={30} /> : <WifiOff size={30} />
  return (
    <div className="un" role="status">
      <Suspense fallback={<Alone>{missing}</Alone>}>
        <Ring doing={{ ...OPEN, still: !trying }} turns={trying}>
          {missing}
        </Ring>
      </Suspense>
      <h2>{online ? title : t`You’re offline`}</h2>
      <p>
        {online
          ? (text ?? t`Your money is fine. We keep trying.`)
          : t`It shows by itself when you’re back online.`}
      </p>
      {online && (
        <Button quiet busy={trying} onClick={again}>
          {t`Try again`}
        </Button>
      )}
      {children}
    </div>
  )
}

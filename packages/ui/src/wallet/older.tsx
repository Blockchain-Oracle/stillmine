/** The end of a list that goes further back than what has been read. */
import { t } from '@lingui/core/macro'
import { useEffect, useRef, useState } from 'react'
import { Spinner } from '../parts.tsx'
import { Again } from './pieces.tsx'

/** Pages read by themselves while nothing on them fits. Then they decide whether to go on. */
export const BY_ITSELF = 5

/** Reads the next page before they reach the end of this one. */
export function Older({
  older,
  is,
  count,
  most,
  online,
}: {
  older: () => Promise<void>
  is: 'idle' | 'busy' | 'failed'
  /** How many were found so far. */
  count: number
  most: number
  online: boolean
}) {
  const end = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const empty = useRef({ count, pages: 0 })
  useEffect(() => {
    if (!end.current) return
    const seen = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), { rootMargin: '600px' })
    seen.observe(end.current)
    return () => seen.disconnect()
  }, [])
  if (empty.current.count !== count) empty.current = { count, pages: 0 }
  const tired = empty.current.pages >= most
  useEffect(() => {
    if (!near || is !== 'idle' || !online || tired) return
    empty.current.pages++
    void older()
  }, [near, is, online, tired, older])
  return (
    <div ref={end} className="wl-older">
      {is === 'failed' ? (
        <Again
          onClick={() => {
            empty.current.pages = 0
            void older()
          }}
        >
          {t`Couldn’t load older ones.`}
        </Again>
      ) : tired ? (
        <button
          type="button"
          className="wl-text"
          onClick={() => {
            empty.current.pages = 0
            void older()
          }}
        >
          {t`Look further back`}
        </button>
      ) : (
        online && (
          <span role="status" aria-label={t`Loading older ones`}>
            <Spinner />
          </span>
        )
      )}
    </div>
  )
}

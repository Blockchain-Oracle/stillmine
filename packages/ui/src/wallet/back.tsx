/**
 * The way back, at the top of a page. Read further down, the same arrow stands over the page, so nobody scrolls up
 * only to leave.
 */
import { t } from '@lingui/core/macro'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft } from '../icons.tsx'

export function Back({ onBack }: { onBack: () => void }) {
  const own = useRef<HTMLButtonElement>(null)
  const [over, setOver] = useState<Element>()
  useEffect(() => {
    const el = own.current
    const stage = el?.closest('.wl')
    if (!el || !stage) return
    const watch = new IntersectionObserver(([e]) => setOver(e?.isIntersecting ? undefined : stage))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return (
    <>
      <button ref={own} type="button" className="sc-back" aria-label={t`Back`} onClick={onBack}>
        <ArrowLeft size={24} />
      </button>
      {over &&
        createPortal(
          <button type="button" className="wl-back" aria-label={t`Back`} onClick={onBack}>
            <ArrowLeft size={22} />
          </button>,
          over,
        )}
    </>
  )
}

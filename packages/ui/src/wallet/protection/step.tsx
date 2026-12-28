/** One step on the way to words on paper, or out of here: a picture, what it is in one line, and one thing to press. */
import { type ReactNode, useEffect, useRef } from 'react'
import { useReadTo } from '../frame.tsx'
import { Bar } from '../send/bar.tsx'
import '../swap/swap.css'
import '../send/send.css'
import './safety.css'

export function Step({
  is,
  name,
  title,
  says,
  art,
  onBack,
  children,
}: {
  /** Which step it is. Another one starts again from its top. */
  is: string
  /** Of the whole page. */
  name: string
  title: string
  says?: ReactNode
  art?: ReactNode
  onBack?: (() => void) | undefined
  children: ReactNode
}) {
  const page = useReadTo(is)
  const head = useRef<HTMLHeadingElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: another step is read out from its name
  useEffect(() => {
    head.current?.focus({ preventScroll: true })
  }, [is, title])
  return (
    <main className="sc sw sf" ref={page}>
      <Bar title={name} onBack={onBack} />
      <div className="sw-main sf-step" data-step={is}>
        {art}
        <div className="sf-says">
          <h2 ref={head} tabIndex={-1}>
            {title}
          </h2>
          {says && <p>{says}</p>}
        </div>
        {children}
      </div>
    </main>
  )
}

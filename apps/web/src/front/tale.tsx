/** Three devices inside the two lines of our mark. They open the page, and tell about the key further down. */
import { type ReactNode, useEffect, useRef } from 'react'
import { Browser, Phone, Popup } from './devices.tsx'
import type { Pics } from './pic.tsx'
import { tells } from './story.ts'

type Three = Record<'win' | 'pop' | 'phone', Pics>

export function Tale(p: {
  name?: string
  of: Three
  /** The same three while the old key still works. */
  before?: Three
  /** What's in the pictures. */
  shows: string
  /** It's the first thing they see. */
  now?: boolean
  children: ReactNode
}) {
  const tale = useRef<HTMLElement>(null)
  useEffect(() => tells(tale.current as HTMLElement), [])
  const each = (n: keyof Three) => ({ of: p.of[n], now: p.now, ...(p.before && { before: p.before[n] }) })
  return (
    <section ref={tale} className="tale" data-place="yellow" aria-label={p.name}>
      <div className="stage" data-ink="yellow">
        <svg className="wires" aria-hidden="true">
          <path className="w-b" />
          <path className="w-a" />
          <path className="w-o" />
        </svg>
        <div className="trio" role="img" aria-label={p.shows}>
          <Browser {...each('win')} />
          <Popup {...each('pop')} />
          <Phone {...each('phone')} />
        </div>
        {p.children}
      </div>
    </section>
  )
}

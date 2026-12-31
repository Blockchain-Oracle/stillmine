/**
 * What stands on top of the lists: a person, one trade, or their own page. On a phone it's a page with a way back, and
 * on a computer it stands beside the list, one on top of the other.
 */
import { t } from '@lingui/core/macro'
import { type CSSProperties, type ReactNode, type RefObject, useEffect, useState } from 'react'
import { ArrowLeft } from '../../icons.tsx'
import { Back } from '../back.tsx'
import { useEscape } from '../escape.ts'
import { useReadTo } from '../frame.tsx'
import { useTray } from '../market/tray.ts'
import { Note } from '../note.tsx'

/** Beside the list. `onBack`: there's another one under it. */
export interface Pane {
  onBack?: (() => void) | undefined
}
export interface StandOf {
  /** Missing on a phone. */
  pane: Pane | undefined
  onBack: () => void
}
/** Read this far, whose page it is stands in the first line. In pixels. */
const PAST = 40

export function Stand({
  pane,
  onBack,
  title,
  past,
  tools,
  foot,
  grown,
  box,
  onShut,
  style,
  children,
}: StandOf & {
  /** Always in the first line. */
  title?: string | undefined
  /** Only once it's out of sight further down. */
  past?: ReactNode
  tools?: ReactNode
  /** At the bottom of a phone. */
  foot?: ReactNode
  /** The foot is grown into a tray. */
  grown?: boolean
  box?: RefObject<HTMLElement | null>
  onShut?: (() => void) | undefined
  style?: CSSProperties | undefined
  children: ReactNode
}) {
  const page = useReadTo()
  const own: RefObject<HTMLElement | null> = { current: null }
  useTray(page, box ?? own, !!grown && !pane)
  useEscape(grown ? onShut : undefined)
  const [over, setOver] = useState(false)
  useEffect(() => {
    const el = page.current
    if (!el || pane) return
    const read = () => setOver(el.scrollTop > PAST)
    read()
    el.addEventListener('scroll', read, { passive: true })
    return () => el.removeEventListener('scroll', read)
  }, [page, pane])
  if (pane)
    return (
      <div className="so-stand" style={style}>
        {(pane.onBack || title || tools) && (
          <header>
            {pane.onBack && (
              <button type="button" className="sc-back" aria-label={t`Back`} onClick={pane.onBack}>
                <ArrowLeft size={22} />
              </button>
            )}
            <b>{title}</b>
            {tools}
          </header>
        )}
        {children}
      </div>
    )
  return (
    <main
      ref={page}
      className="sc cp so"
      data-past={over || undefined}
      data-tray={grown || undefined}
      style={style}
    >
      <header className="cp-head">
        <Back onBack={grown && onShut ? onShut : onBack} />
        <div className="so-past" data-stays={title ? '' : undefined}>
          {title ? <h1>{title}</h1> : past}
        </div>
        {tools}
      </header>
      <div className="cp-both">
        <div className="cp-main so-stand">{children}</div>
      </div>
      {foot && (
        <footer ref={box} className="cp-foot" data-tray={grown ? '' : undefined}>
          {foot}
        </footer>
      )}
      <Note />
    </main>
  )
}

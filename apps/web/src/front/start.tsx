/** The way into the wallet. */
import { t } from '@lingui/core/macro'
import { DOCS } from '@stillmine/core/config/links'
import type { MouseEvent, ReactNode } from 'react'
import { Link, useLocation } from 'wouter'
import chrome from './logos/chrome.svg'
import { still } from './moves.ts'

const wallet = () => import('../pages/wallet.tsx')
const over = () => import('./over.ts')
/** Fetched as soon as somebody reaches for it, so it's there when they press. */
export const ready = () => void Promise.all([wallet(), over()]).catch(() => undefined)

export function useStart() {
  const [, go] = useLocation()
  return async (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || still() || !document.startViewTransition) return
    e.preventDefault()
    const open = () => go('/app')
    try {
      const { goesOver } = await over()
      await goesOver(wallet(), open)
    } catch {
      open()
    }
  }
}

export function Start({ small, children }: { small?: boolean; children?: ReactNode }) {
  const start = useStart()
  return (
    <Link
      href="/app"
      className="fr-btn"
      data-small={small}
      onClick={start}
      onPointerEnter={ready}
      onFocus={ready}
    >
      {children ?? t`Open wallet`}
    </Link>
  )
}

/** It can't go on a phone, so there it isn't shown. */
export const Extension = () => (
  <a className="fr-btn" data-quiet href={`${DOCS}/use/extension`}>
    <img src={chrome} alt="" width={22} height={22} />
    {t`Get the extension`}
  </a>
)

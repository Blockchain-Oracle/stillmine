/** The way into the wallet. */
import { t } from '@lingui/core/macro'
import { DOCS } from '@stillmine/core/config/links'
import type { MouseEvent, ReactNode } from 'react'
import { preconnect } from 'react-dom'
import { useLocation } from 'wouter'
import { isElsewhere, wallet } from '../at.ts'
import chrome from './logos/chrome.svg'
import { still } from './moves.ts'

const page = () => import('../pages/wallet.tsx')
const over = () => import('./over.ts')
/** Fetched as soon as somebody reaches for it, so it's there when they press. At another address, the way there is open. */
export const ready = () =>
  isElsewhere ? preconnect(wallet) : void Promise.all([page(), over()]).catch(() => undefined)

export function useStart() {
  const [, go] = useLocation()
  return async (e: MouseEvent) => {
    if (isElsewhere) return
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button || still() || !document.startViewTransition) return
    e.preventDefault()
    const open = () => go(wallet)
    try {
      const { goesOver } = await over()
      await goesOver(page(), open)
    } catch {
      open()
    }
  }
}

export function Start({ small, children }: { small?: boolean; children?: ReactNode }) {
  const start = useStart()
  return (
    <a
      href={wallet}
      className="fr-btn"
      data-small={small}
      onClick={start}
      onPointerEnter={ready}
      onFocus={ready}
    >
      {children ?? t`Open wallet`}
    </a>
  )
}

/** It can't go on a phone, so there it isn't shown. */
export const Extension = () => (
  <a className="fr-btn" data-quiet href={`${DOCS}/use/extension`}>
    <img src={chrome} alt="" width={22} height={22} />
    {t`Get the extension`}
  </a>
)

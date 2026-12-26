/** What only the extension shows: the way to its next bigger place, and what can't be done in a small one. */
import { t } from '@lingui/core/macro'
import { useEffect } from 'react'
import { useLocation } from 'wouter'
import { ArrowsOut, LayoutRight } from '../icons/more.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useWallet } from '../wallet/bindings.tsx'
import { Toast } from '../wallet/frame.tsx'
import { Scene } from '../wallet/scene.tsx'

/** From the popup, which closes at the first click elsewhere, to beside the page. */
export function Beside() {
  const { extension } = useAroundWallet()
  return (
    <button
      type="button"
      className="sc-back"
      aria-label={t`Keep it open beside the page`}
      onClick={() => extension?.panel()}
    >
      <LayoutRight size={24} />
    </button>
  )
}

/** The same page, with all the room there is. */
export function Fuller() {
  const { extension } = useAroundWallet()
  const [at] = useLocation()
  return (
    <button
      type="button"
      className="sc-back"
      aria-label={t`Open in a full tab`}
      onClick={() => extension?.tab(at)}
    >
      <ArrowsOut size={24} />
    </button>
  )
}

/** Between two looks at whether there's a wallet by now. */
const LOOK = 1_500
/**
 * A wallet is made, opened and typed in where nothing closes it by accident. The popup goes there by itself. The others
 * stay, and go on once there is one.
 */
export function Elsewhere() {
  const { wallet, extension } = useAroundWallet()
  const { adding } = useWallet()
  const [at, go] = useLocation()
  const popup = extension?.place === 'popup'
  const types = at === '/bring'
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for what brought them here
  useEffect(() => {
    if (types) {
      extension?.tab('/bring')
      go('/', { replace: true })
    } else if (adding) {
      extension?.tab('/new')
      void wallet.back()
    } else if (popup) extension?.tab()
  }, [])
  useEffect(() => {
    const id = setInterval(() => void wallet.back(), LOOK)
    return () => clearInterval(id)
  }, [wallet])
  if (popup || types || adding) return null
  const { who } = extension ?? {}
  return (
    <Scene>
      <h1 className="sc-title">{who ? t`${who} is waiting for you` : t`You don’t have a wallet here yet`}</h1>
      <p className="sc-say">
        {who
          ? t`Make your wallet or open it, in a full tab. Then you answer here.`
          : t`Make your wallet or open it, in a full tab. Then it shows up here.`}
      </p>
      <div className="sc-foot">
        <Button onClick={() => extension?.tab()}>{t`Open the tab`}</Button>
      </div>
    </Scene>
  )
}

/** Some browsers never show their question in a popup, or show it where nobody sees it. A full tab always does. */
export const Slow = ({ onTab, onClose }: { onTab: () => void; onClose: () => void }) => (
  <Toast onOpen={onTab} onClose={onClose}>
    <span>
      {t`Nothing asks for your face or finger?`}
      <small>{t`Try it in a full tab`}</small>
    </span>
  </Toast>
)

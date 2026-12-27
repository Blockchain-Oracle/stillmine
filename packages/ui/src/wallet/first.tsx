/** The first line of a page: whose wallet it is and how it stands, the eye, and a code to scan. */
import { t } from '@lingui/core/macro'
import { useLocation } from 'wouter'
import { Caret, Eye, EyeOff, Scan, Search } from '../icons/bold.tsx'
import { ArrowLeft } from '../icons.tsx'
import { useStanding } from './balance.tsx'
import { useAroundWallet, useSaved, useWallet } from './bindings.tsx'
import { aboutMoney } from './draft.ts'
import { Face } from './face.tsx'
import { useBack, useOpen } from './frame.tsx'
import { inDrawer } from './swap/over.ts'

export function First({
  isNew,
  open,
  onOpen,
}: {
  /** Stellar said it's quantum-safe a moment ago. */
  isNew: boolean
  /** The other wallets are on screen. */
  open: boolean
  onOpen: () => void
}) {
  const { id, name, owner } = useSaved()
  const { hidden } = useWallet().prefs
  const { wallet, extension } = useAroundWallet()
  const [, go] = useLocation()
  const [Mark, words] = useStanding(isNew)
  const { Next } = extension ?? {}
  return (
    <>
      <button type="button" className="sc-who" aria-haspopup="dialog" aria-expanded={open} onClick={onOpen}>
        <Face of={owner} name={name} size={38} />
        <span className="sc-whose">
          <b>
            <span>{name}</span>
            <Caret size={12} />
          </b>
          <small>
            {Mark && <Mark size={14} />}
            <span>{words}</span>
          </small>
        </span>
      </button>
      <span className="sc-tools">
        <Find />
        <button
          type="button"
          className="sc-back"
          aria-label={hidden ? t`Show amounts` : t`Hide amounts`}
          onClick={() => void wallet.prefer({ hidden: !hidden })}
        >
          {hidden ? <EyeOff size={22} /> : <Eye size={22} />}
        </button>
        {Next ? (
          <Next />
        ) : (
          <button
            type="button"
            className="sc-back"
            aria-label={t`Scan a code`}
            onClick={() => [aboutMoney(id), go('/send', { state: 'scan' })]}
          >
            <Scan size={22} />
          </button>
        )}
      </span>
    </>
  )
}

/** On a computer there's no bar at the bottom, so what a phone has in it is opened from Home and closed again. */
export function Away() {
  const back = useBack()
  return (
    <>
      <button type="button" onClick={back} aria-label={t`Back`} className="sc-back">
        <ArrowLeft size={24} />
      </button>
      <Find />
    </>
  )
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iP/.test(navigator.platform)
/** `/`, or ⌘K, which is Ctrl K where there's no ⌘. On a Mac, Ctrl K rubs out the rest of a line. */
export function asksToFind(e: KeyboardEvent): 'keys' | 'slash' | undefined {
  if (e.altKey || e.isComposing) return undefined
  const [mine, other] = IS_MAC ? [e.metaKey, e.ctrlKey] : [e.ctrlKey, e.metaKey]
  // Where the keys have other letters on them, it's the one in the same place.
  const k = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === 'k' : e.code === 'KeyK'
  if (k && mine && !other && !e.shiftKey) return 'keys'
  const typing = e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')
  return e.key === '/' && !mine && !other && !typing ? 'slash' : undefined
}

/** Opens the search over whatever page this is. With a keyboard at hand it says which keys do the same. */
function Find() {
  const open = useOpen()
  if (!inDrawer) return null
  return (
    <button type="button" className="sc-back sc-find" aria-label={t`Search`} onClick={() => open('/find')}>
      <Search size={22} />
      <span aria-hidden="true">
        {t`Search`} <kbd dir="ltr">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
      </span>
    </button>
  )
}

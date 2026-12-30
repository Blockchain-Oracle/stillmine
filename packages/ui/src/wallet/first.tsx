/** What stands in the first line of every place: whose wallet it is and how it stands, the search, Activity and a scanner. */
import { t } from '@lingui/core/macro'
import { isRunning } from '@stillmine/core/flow'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Caret, Clock, Scan, Seal, Search } from '../icons/bold.tsx'
import { useBalance, useStanding } from './balance.tsx'
import { useAroundWallet, useHide, useHome, useMoney, useSaved, useWallet } from './bindings.tsx'
import { aboutMoney } from './draft.ts'
import { Face } from './face.tsx'
import { Busy, useOpen } from './frame.tsx'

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
  const { actions } = useWallet()
  const { extension } = useAroundWallet()
  const [, go] = useLocation()
  const opens = useOpen()
  const { data, isError } = useHome()
  const { online } = useAround()
  const { total } = useBalance(data, !data && (isError || !online))
  const { money } = useMoney()
  const hide = useHide()
  const [Mark, words] = useStanding(isNew)
  const { Next } = extension ?? {}
  return (
    <>
      <button
        type="button"
        className="sc-who"
        data-is="me"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onOpen}
      >
        <Face of={owner} name={name} size={40} />
        <span className="sc-whose">
          <b>
            <span>{name}</span>
            <Caret size={14} />
          </b>
          {/* Anything but "quantum-safe" is worth saying everywhere. The rest makes room for how much they have. */}
          {(words || !data) && (
            <small data-stays={Mark !== Seal || total === undefined || undefined}>
              <span>
                {Mark && <Mark size={15} />}
                <span>{words}</span>
              </span>
              <span>{total === undefined ? '' : hide(money(total))}</span>
            </small>
          )}
        </span>
      </button>
      <span className="sc-tools">
        <Find />
        <button
          type="button"
          className="sc-back"
          data-is="activity"
          aria-label={t`Activity`}
          onClick={() => opens('/activity')}
        >
          <Clock size={24} />
          {actions.some(isRunning) && <Busy />}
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
            <Scan size={23} />
          </button>
        )}
      </span>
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
  return (
    <button type="button" className="sc-back sc-find" aria-label={t`Search`} onClick={() => open('/find')}>
      <Search size={23} />
      <span aria-hidden="true">
        {t`Search`} <kbd dir="ltr">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
      </span>
    </button>
  )
}

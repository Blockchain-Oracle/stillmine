/** Behind the wallet's name: every wallet on this device, one more, and what they chose. It opens over the page. */
import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import { type Saved, walletId } from '@stillmine/core/wallet'
import { short } from '@stillmine/core/words'
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { ArrowsOut, Settings } from '../icons/more.tsx'
import { Check, Lock, Plus } from '../icons.tsx'
import { useAroundWallet, useHide, useMoney, useSaved, useWallet } from './bindings.tsx'
import { Face } from './face.tsx'
import { useOpen } from './frame.tsx'
import { useTheirs } from './theirs-money.tsx'

export default function WalletMenu({ onClose }: { onClose: () => void }) {
  const { wallet, extension } = useAroundWallet()
  const { wallets, looking } = useWallet()
  const { id } = useSaved()
  const [at, go] = useLocation()
  const open = useOpen()
  const menu = useRef<HTMLDivElement>(null)
  /** It's closing by itself and giving the keyboard back, so nobody walked out of it. */
  const over = useRef(false)
  // The keyboard goes into it, and back to the name once it's closed.
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null
    over.current = false
    menu.current?.focus({ preventScroll: true })
    return () => {
      over.current = true
      from?.focus?.({ preventScroll: true })
    }
  }, [])
  const home = () => at !== '/' && go('/')
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose()
  }
  return (
    <div className="wl-over">
      <button type="button" className="wl-away" tabIndex={-1} aria-label={t`Close`} onClick={onClose} />
      <div
        ref={menu}
        className="wl-menu"
        role="dialog"
        aria-modal="true"
        aria-label={t`Wallets`}
        tabIndex={-1}
        onKeyDown={keys}
        // The keyboard went on to the page behind it.
        onBlur={(e) => {
          const to = e.relatedTarget
          if (to && !over.current && !e.currentTarget.contains(to)) onClose()
        }}
      >
        <ul>
          {wallets.map((w) => (
            <li key={walletId(w)}>
              <One
                of={w}
                here={walletId(w) === id}
                mixed={wallets.some((x) => x.network !== w.network)}
                onPress={() => {
                  onClose()
                  if (walletId(w) !== id) void wallet.pick(w).then(home)
                }}
              />
            </li>
          ))}
          {looking && (
            <Do
              mark={<Face of={looking.owner} size={38} />}
              name={short(looking.owner)}
              note={t`Not quantum-safe yet`}
              onPress={() => [onClose(), void wallet.lookAgain().then(home)]}
            />
          )}
          <Do
            mark={
              <span className="sc-mark">
                <Plus size={20} />
              </span>
            }
            name={t`Add a wallet`}
            onPress={() => [onClose(), home(), wallet.add()]}
          />
        </ul>
        <ul>
          <Do
            mark={<Mark Icon={Settings} />}
            name={t`Settings`}
            onPress={() => [onClose(), open('/settings')]}
          />
          {extension && extension.place !== 'tab' && (
            <Do
              mark={<Mark Icon={ArrowsOut} />}
              name={t`Open in a full tab`}
              onPress={() => [onClose(), extension.tab()]}
            />
          )}
          <Do
            mark={<Mark Icon={Lock} />}
            name={t`Lock now`}
            onPress={() => [onClose(), void wallet.lock()]}
          />
        </ul>
      </div>
    </div>
  )
}

const Mark = ({ Icon }: { Icon: typeof Lock }) => (
  <span className="sc-mark">
    <Icon size={20} />
  </span>
)
const Do = ({
  mark,
  name,
  note,
  onPress,
}: {
  mark: ReactNode
  name: string
  note?: string
  onPress: () => void
}) => (
  <li>
    <button type="button" onClick={onPress}>
      {mark}
      <span className="sc-what">
        <b>{name}</b>
        {note && <small>{note}</small>}
      </span>
    </button>
  </li>
)

function One({
  of: w,
  here,
  mixed,
  onPress,
}: {
  of: Saved
  here: boolean
  /** They aren't all on one network, so each says which. */
  mixed: boolean
  onPress: () => void
}) {
  const { money } = useMoney()
  const hide = useHide()
  const { data, total } = useTheirs(w)
  const holds = total === undefined ? data && '—' : hide(money(total))
  const kind = mixed && NETWORKS[w.network].name
  return (
    <button type="button" aria-current={here || undefined} onClick={onPress}>
      <Face of={w.owner} name={w.name} size={38} />
      <span className="sc-what">
        <span className="wl-called">
          <b>{w.name}</b>
          {w.brought && <i>{t`Imported`}</i>}
        </span>
        <small>{[kind, holds].filter(Boolean).join(' · ') || '\u00a0'}</small>
      </span>
      {here && <Check size={20} className="flex-none" />}
    </button>
  )
}

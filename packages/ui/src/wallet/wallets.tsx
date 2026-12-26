/** Behind the wallet's name: every wallet on this device, one more, and what they chose. */
import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import { type Saved, walletId } from '@stillmine/core/wallet'
import { short } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { useLocation } from 'wouter'
import { ArrowsOut, Settings } from '../icons/more.tsx'
import { Check, Plus } from '../icons.tsx'
import { useAroundWallet, useMoney, useSaved, useWallet } from './bindings.tsx'
import { Title, useBack, useOpen } from './frame.tsx'
import { Letter, TextButton } from './pieces.tsx'
import { Own } from './protection/own.tsx'
import { useTheirs } from './theirs-money.tsx'

export default function WalletsPage() {
  const { wallet, extension } = useAroundWallet()
  const { wallets, looking } = useWallet()
  const { id } = useSaved()
  const [, go] = useLocation()
  const open = useOpen()
  const back = useBack()
  const home = () => go('/', { replace: true })
  return (
    <Own step="wallets" onBack={back}>
      <Title className="sc-title">{t`Wallets`}</Title>
      <ul className="sc-list">
        {wallets.map((w) => (
          <li key={walletId(w)}>
            <One
              of={w}
              here={walletId(w) === id}
              mixed={wallets.some((x) => x.network !== w.network)}
              onPress={() => (walletId(w) === id ? back() : void wallet.pick(w).then(home))}
            />
          </li>
        ))}
        {looking && (
          <Do
            mark={<Letter of={looking.by.name} />}
            name={short(looking.owner)}
            note={t`Not quantum-safe yet`}
            onPress={() => void wallet.lookAgain().then(home)}
          />
        )}
        <Do
          mark={
            <span className="sc-mark">
              <Plus size={20} />
            </span>
          }
          name={t`Add a wallet`}
          onPress={() => [home(), wallet.add()]}
        />
      </ul>
      <ul className="sc-list sc-apart">
        <Do
          mark={
            <span className="sc-mark">
              <Settings size={20} />
            </span>
          }
          name={t`Settings`}
          onPress={() => open('/settings')}
        />
        {extension && extension.place !== 'tab' && (
          <Do
            mark={
              <span className="sc-mark">
                <ArrowsOut size={20} />
              </span>
            }
            name={t`Open in a full tab`}
            onPress={() => extension.tab()}
          />
        )}
      </ul>
      <div className="sc-foot">
        <TextButton onClick={() => void wallet.lock()}>{t`Lock now`}</TextButton>
      </div>
    </Own>
  )
}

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
    <button type="button" className="sc-row" onClick={onPress}>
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
  /** Some hold real money and some don't, so each says which. */
  mixed: boolean
  onPress: () => void
}) {
  const { money } = useMoney()
  const { data, total } = useTheirs(w)
  const test = NETWORKS[w.network].friendbot
  return (
    <button type="button" className="sc-row" aria-current={here || undefined} onClick={onPress}>
      <Letter of={w.name} />
      <span className="sc-what">
        <b>{w.name}</b>
        <small>
          {mixed && `${test ? t`Test` : t`Real money`} · `}
          <span className="whitespace-nowrap">{short(w.owner)}</span>
        </small>
      </span>
      {here && <Check size={20} className="flex-none" />}
      <b>{total === undefined ? (data ? '—' : ' ') : money(total)}</b>
    </button>
  )
}

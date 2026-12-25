/** The drawer behind the wallet's name: this one's quick things, every other one, and one more. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS } from '@stillmine/core/config'
import { holdings, worth } from '@stillmine/core/read/holdings'
import type { Home } from '@stillmine/core/read/home'
import { homeQuery } from '@stillmine/core/read/query'
import { type Saved, walletId } from '@stillmine/core/wallet'
import { short } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'wouter'
import { CheckCircle, Copy, LinkExternal, Plus, QrCode, Settings } from '../icons.tsx'
import { useAroundWallet, useMoney, useSaved, useWallet } from './bindings.tsx'
import { SheetTitle } from './drawer.tsx'
import { Letter, Round, Rounds, TextButton, useCopy } from './pieces.tsx'
import type { In } from './sheets.tsx'

export function Wallets({ close }: In) {
  const { wallet } = useAroundWallet()
  const { wallets, looking } = useWallet()
  const { id, name, owner, place } = useSaved()
  const { copy, is } = useCopy()
  const [, go] = useLocation()
  const to = (page: string) => {
    close()
    go(page)
  }
  return (
    <>
      <Letter of={name} big />
      <SheetTitle>{name}</SheetTitle>
      <p className="wl-say">{[place.friendbot && t`Test money`, short(owner)].filter(Boolean).join(' · ')}</p>
      <Rounds>
        <Round mark={<QrCode size={20} />} onPress={() => to('/receive')}>
          {t`QR code`}
        </Round>
        <Round mark={<Copy size={20} />} onPress={() => void copy(owner)}>
          {is === 'copied' ? t`Copied` : is === 'refused' ? t`Couldn’t` : t`Copy`}
        </Round>
        <Round mark={<LinkExternal size={20} />} href={`${place.explorer}/account/${owner}`}>
          {t`Record`}
        </Round>
        <Round mark={<Settings size={20} />} onPress={() => to('/settings')}>
          {t`Settings`}
        </Round>
      </Rounds>
      <ul className="mt-3">
        {(wallets.length > 1 ? wallets : []).map((w) => (
          <li key={walletId(w)}>
            <One
              of={w}
              here={walletId(w) === id}
              mixed={wallets.some((x) => x.network !== w.network)}
              onPress={() => {
                close()
                if (walletId(w) !== id) void wallet.pick(w).then(() => go('/', { replace: true }))
              }}
            />
          </li>
        ))}
        {looking && (
          <li>
            <button
              type="button"
              className="wl-row"
              onClick={() => {
                close()
                void wallet.lookAgain().then(() => go('/', { replace: true }))
              }}
            >
              <Letter of={looking.by.name} />
              <span className="wl-name">
                {short(looking.owner)}
                <small>{t`Not quantum-safe yet`}</small>
              </span>
            </button>
          </li>
        )}
        <li>
          <button
            type="button"
            className="wl-row"
            onClick={() => {
              go('/', { replace: true })
              wallet.add()
            }}
          >
            <span className="wl-mark">
              <Plus size={22} />
            </span>
            <span className="wl-name">
              <Trans>Add a wallet</Trans>
            </span>
          </button>
        </li>
      </ul>
      <div className="wl-dock grid">
        <TextButton
          onClick={() => {
            close()
            void wallet.lock()
          }}
        >
          {t`Lock now`}
        </TextButton>
      </div>
    </>
  )
}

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
  const { server } = useAroundWallet()
  const { money } = useMoney()
  const cache = useQueryClient()
  const { data } = useQuery(
    homeQuery(server, w.network, w.owner, () => cache.getQueryData<Home>([w.network, w.owner, 'home'])),
  )
  const total = data && worth(holdings(data, []))
  const test = NETWORKS[w.network].friendbot
  return (
    <button type="button" className="wl-row" aria-current={here || undefined} onClick={onPress}>
      <Letter of={w.name} />
      <span className="wl-name">
        {w.name}
        <small>
          {/* Which money it is always shows. On a narrow screen the address gives way. */}
          {mixed ? (test ? t`Test` : t`Real money`) : short(w.owner)}
          {mixed && <span className="wl-same"> · {short(w.owner)}</span>}
        </small>
      </span>
      <span className="wl-sum">{total === undefined ? (data ? '—' : ' ') : money(total)}</span>
      {here && <CheckCircle size={20} />}
    </button>
  )
}

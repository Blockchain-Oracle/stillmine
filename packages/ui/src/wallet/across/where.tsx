/** Where their money is now. They know that. Which way it takes from there is ours to know. */

import { t } from '@lingui/core/macro'
import { OTHERS, USDC } from '@stillmine/core/config'
import { FIRST } from '@stillmine/core/config/others'
import { type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { Bank, Wallet } from '../../icons/more.tsx'
import { ChevronRight, Globe, type Icon } from '../../icons.tsx'
import { TestMoney } from '../add.tsx'
import { useHome, useNews, useSaved } from '../bindings.tsx'
import { aboutMoney, writeDraft } from '../draft.ts'
import { Title } from '../frame.tsx'
import { TextButton } from '../pieces-more.tsx'
import { Own } from '../protection/own.tsx'

const Way = ({
  Icon,
  name,
  children,
  onPress,
}: {
  Icon: Icon
  name: string
  children: ReactNode
  onPress: () => void
}) => (
  <li>
    <button type="button" className="sc-row" onClick={onPress}>
      <span className="sc-mark">
        <Icon size={20} />
      </span>
      <span className="sc-what">
        <b>{name}</b>
        <small>{children}</small>
      </span>
      <ChevronRight size={22} />
    </button>
  </li>
)

export function WherePage() {
  const { place } = useSaved()
  const [, go] = useLocation()
  const { data } = useHome()
  const news = useNews()
  const [came, setCame] = useState(false)
  // Home says what came, and from whom.
  useEffect(() => {
    if (news || came) go('/')
  }, [news, came, go])
  const [one = '', two = '', three = ''] = FIRST.map((p) => OTHERS[p].name)
  return (
    <Own step="where" onBack={() => go('/')}>
      <Title className="sc-title">{t`Where is your money now?`}</Title>
      <ul className="sc-list">
        <Way
          Icon={Wallet}
          name={t`Exchange or Stellar wallet`}
          onPress={() => go('/receive', { state: { from: '/add' } })}
        >
          {t`Send it to your address`}
        </Way>
        <Way Icon={Globe} name={t`Another network`} onPress={() => go('/add/from')}>
          {t`Dollars on ${one}, ${two}, ${three} and more`}
        </Way>
      </ul>
      <div className="sc-foot">
        {place.friendbot && <TestMoney onCame={() => setCame(true)} />}
        {!!data?.opened && <TextButton onClick={() => go('/add/out')}>{t`Take money out`}</TextButton>}
      </div>
    </Own>
  )
}

/** Everything that leaves goes through Pay. This only says that it can, and how. */
export function OutPage() {
  const { id, network } = useSaved()
  const [, go] = useLocation()
  const pay = (coin?: string) => {
    aboutMoney(id)
    writeDraft(id)
    if (coin) writeDraft(id, { coin })
    go('/send')
  }
  const [one = '', two = '', three = ''] = FIRST.map((p) => OTHERS[p].name)
  return (
    <Own step="out" onBack={() => go('/add')}>
      <Title className="sc-title">{t`Where should it go?`}</Title>
      <ul className="sc-list">
        <Way Icon={Wallet} name={t`Exchange or Stellar wallet`} onPress={() => pay()}>
          {t`Pay the address they show you`}
        </Way>
        <Way Icon={Globe} name={t`Another network`} onPress={() => pay(USDC[network])}>
          {t`Dollars to ${one}, ${two}, ${three} and more`}
        </Way>
        <Way Icon={Bank} name={t`Your bank`} onPress={() => pay()}>
          {t`Pay your own address at an exchange, and cash out there`}
        </Way>
      </ul>
    </Own>
  )
}

/**
 * What an exchange asks on its own withdraw page, in its order, with each answer beside it. XLM leaves nearly all of them.
 * USDC leaves only a few on Stellar, so it's named as something to look for and not as something to count on.
 */
import { t } from '@lingui/core/macro'
import { USDC } from '@stillmine/core/config'
import type { ReactNode } from 'react'
import { useHome, useSaved } from '../bindings.tsx'
import { Logo } from '../pieces.tsx'
import { CopyButton } from '../pieces-more.tsx'
import { Address, Foot } from '../swap/deal.tsx'

const Ask = ({ asks, more, children }: { asks: string; more?: string; children: ReactNode }) => (
  <div>
    <dt>{asks}</dt>
    <dd>
      {children}
      {more && <small>{more}</small>}
    </dd>
  </div>
)

export function Exchange() {
  const { owner, network } = useSaved()
  const { data } = useHome()
  /** Stellar has to open an address before anything but XLM can land on it. */
  const closed = data?.opened === false
  const holds = data?.coins.some((c) => c.id === USDC[network])
  return (
    <div className="ck">
      <p className="ck-says">{t`On their withdraw page, fill in:`}</p>
      <dl className="ck-lines tu-asks">
        <Ask
          asks={t`Coin`}
          {...(closed
            ? { more: t`The first time it has to be XLM` }
            : holds && { more: t`Or USDC, if they list Stellar for it` })}
        >
          <span className="tu-coin">
            <Logo id="native" code="XLM" />
            <bdi>XLM</bdi>
          </span>
        </Ask>
        <Ask asks={t`Network`} more={t`Some call it XLM`}>
          <bdi>Stellar</bdi>
        </Ask>
        <Ask asks={t`Address`}>
          <Address of={owner} />
        </Ask>
        <Ask asks={t`Memo`} more={t`You don’t need one here`}>
          {t`Leave it empty`}
        </Ask>
      </dl>
      <Foot>
        <CopyButton text={owner} />
        <p className="tu-waits">{t`It shows here the moment it lands.`}</p>
      </Foot>
    </div>
  )
}

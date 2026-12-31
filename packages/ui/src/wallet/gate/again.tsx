/** The wallet they were switching with has let go. It has to be the same address again. */
import { t } from '@lingui/core/macro'
import { either } from '@stillmine/core/say'
import { opening } from '@stillmine/core/server'
import type { TheirWallet } from '@stillmine/core/wallet'
import type { ReactNode } from 'react'
import { Button, ButtonLink } from '../../parts.tsx'
import { useNetwork } from '../bindings.tsx'
import { Code } from '../code.tsx'
import { Scan, TheirLogo, troubleOnPhone, usePhone } from '../connect.tsx'
import { inHand } from '../device.ts'
import { Wrong } from '../pieces-more.tsx'
import { usePhoneApps } from './connect.tsx'
import { Figure } from './figure.tsx'
import { Gate } from './gate.tsx'

export default function ConnectAgain({
  by,
  of,
  under,
  onBack,
}: {
  by: TheirWallet & { link?: string }
  of?: string | undefined
  under: ReactNode
  onBack: () => void
}) {
  const network = useNetwork()
  const { data: apps = [] } = usePhoneApps(true)
  const { uri, ...phone } = usePhone(true)
  const title = t`Connect ${by.name} again`
  const trouble = troubleOnPhone(phone, by.name, network)
  if (!inHand() || !by.link)
    return (
      <Gate
        of={of}
        art={
          <div className="gt-code">
            {uri ? (
              <Code text={uri} name={t`A code your wallet can scan`} />
            ) : (
              <span className="wl-code ghost" />
            )}
          </div>
        }
        under={under}
        title={title}
        onBack={onBack}
        says={t`Use the scanner in ${either([...apps.filter((a) => a.known).map((a) => a.name), t`another Stellar wallet`])}. We only see your address.`}
        acts={<Scan link uri={uri} trouble={trouble} wallets="" />}
      />
    )
  return (
    <Gate
      of={of}
      art={<Figure of={of} badge={<TheirLogo of={by} />} />}
      under={under}
      title={title}
      says={t`Say yes there, then come back here.`}
      onBack={onBack}
      acts={
        <>
          <Wrong>{trouble}</Wrong>
          {uri ? (
            <ButtonLink href={opening(by.link, uri)}>{t`Open ${by.name}`}</ButtonLink>
          ) : (
            <Button busy>{t`Open ${by.name}`}</Button>
          )}
        </>
      }
    />
  )
}

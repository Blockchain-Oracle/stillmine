/**
 * What the widget on the home screen may know. It's drawn while the app is closed and asks our server for prices by
 * itself, so the app leaves it which coins they watch, in which language and money. Never an address or a balance: a home
 * screen is seen by everybody nearby.
 */
import { t } from '@lingui/core/macro'
import { isRight, locale } from '@stillmine/core/say'
import { useWallet } from '@stillmine/ui/wallet'
import { requireOptionalNativeModule } from 'expo'
import { useEffect } from 'react'
import { useMarket, useMoney, useStars } from '../../../packages/ui/src/wallet/bindings.tsx'
import { nameOf } from '../../../packages/ui/src/wallet/thing-names.ts'

const widget = requireOptionalNativeModule<{ share(says: string): void }>('StillmineGlance')

export function Glances({ server }: { server: string }) {
  const { phase } = useWallet()
  const [stars] = useStars()
  const { data } = useMarket()
  const { currency: money } = useMoney()
  const says = JSON.stringify({
    ...{ server, money, locale: locale(), right: isRight() },
    stars: stars.map((id) => {
      const of = data?.things.find((it) => it.id === id)
      return { id, ...(of && { name: nameOf(of) }) }
    }),
    none: t`No prices yet`,
    later: t`They come when you’re back online.`,
    pick: t`Coin`,
  })
  useEffect(() => {
    if (phase !== 'starting') widget?.share(says)
  }, [phase, says])
  return null
}

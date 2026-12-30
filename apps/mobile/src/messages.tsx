/**
 * What the phone says while the app is closed: money came, a price was reached, a loan is close to being sold, a site asks
 * for something. Our server sends it through Apple or Google. Here the phone is registered for that, and a pressed one
 * finds its page.
 */
import { t } from '@lingui/core/macro'
import { walletId } from '@stillmine/core/wallet'
import { type Around, type PhoneTells, useAroundWallet, useWallet } from '@stillmine/ui/wallet'
import * as Phone from 'expo-notifications'
import { useEffect } from 'react'
import { AppState, Linking, Platform } from 'react-native'
import { inside, isInSight } from '../../../packages/ui/src/wallet/messages/inside.ts'
import { goNext } from '../../../packages/ui/src/wallet/messages/next.tsx'
import { tellsWith } from '../../../packages/ui/src/wallet/messages/tells.ts'

const about = (wallet: Around['wallet'], n: Phone.Notification) => inside(wallet, n.request.content.data)

export function phoneTells(around: Pick<Around, 'wallet' | 'server'>): PhoneTells {
  const kind = Platform.OS === 'ios' ? 'ios' : 'android'
  const allowed = async () => {
    const { granted, canAskAgain } = await Phone.getPermissionsAsync()
    return granted ? 'yes' : canAskAgain ? 'unasked' : 'no'
  }
  Phone.setNotificationHandler({
    handleNotification: async (n) => {
      const it = await about(around.wallet, n)
      const says = !it || !(await isInSight(around.wallet, it))
      return { shouldShowBanner: says, shouldShowList: says, shouldPlaySound: says, shouldSetBadge: false }
    },
  })
  return tellsWith(
    {
      kind,
      allowed,
      async ask() {
        // Android asks only once there's something to ask about.
        if (kind === 'android')
          await Phone.setNotificationChannelAsync('default', {
            ...{ name: t`Notifications`, importance: Phone.AndroidImportance.HIGH },
          })
        const ask = { ios: { allowAlert: true, allowSound: true, allowBadge: false } }
        return (await Phone.requestPermissionsAsync(ask)).granted
      },
      // The phone knows its own number whether we may say anything or not.
      token: async (known) =>
        known || (await allowed()) === 'yes'
          ? String((await Phone.getDevicePushTokenAsync()).data)
          : undefined,
      settings: () => void Linking.openSettings(),
    },
    around,
  )
}

/** Takes them where a pressed message leads, and clears the phone's own list of what's on the screen now. */
export function Pressed() {
  const { wallet: has } = useAroundWallet()
  const { phase, wallet } = useWallet()
  const pressed = Phone.useLastNotificationResponse()
  useEffect(() => {
    if (!pressed) return
    Phone.clearLastNotificationResponse()
    void about(has, pressed.notification).then((go) => go && goNext(go))
  }, [pressed, has])

  const shown = phase === 'open' && wallet ? walletId(wallet) : undefined
  useEffect(() => {
    if (!shown) return
    const tidy = async () => {
      for (const n of await Phone.getPresentedNotificationsAsync()) {
        const it = await about(has, n)
        if (it?.of && walletId(it.of) === shown) await Phone.dismissNotificationAsync(n.request.identifier)
      }
    }
    const look = () => void tidy().catch(() => undefined)
    look()
    const back = AppState.addEventListener('change', (is) => is === 'active' && look())
    return () => back.remove()
  }, [shown, has])
  return null
}

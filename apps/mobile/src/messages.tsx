/**
 * What the phone says while the app is closed: money came, a loan is close to being sold, a site asks for something. Our
 * server sends it through Apple or Google. Here the phone is registered for that, and a pressed one finds its page.
 */
import { t } from '@lingui/core/macro'
import { language } from '@stillmine/core/say'
import { type Saved, walletId } from '@stillmine/core/wallet'
import { type Around, type PhoneTells, useAroundWallet, useWallet } from '@stillmine/ui/wallet'
import * as Phone from 'expo-notifications'
import { useEffect } from 'react'
import { AppState, Linking, Platform } from 'react-native'
import { goNext } from './next.tsx'

/** What a message leads to. */
interface Inside {
  of: Pick<Saved, 'network' | 'owner'>
  to: string
  hash?: string
}
/** What our server put inside, looked at before any of it is used. It names nothing: only this phone knows its marks. */
async function inside(wallet: Around['wallet'], n: Phone.Notification): Promise<Inside | undefined> {
  const { mark, opens, hash } = (n.request.content.data ?? {}) as Record<string, unknown>
  const it = typeof mark === 'string' ? await wallet.heard(mark).catch(() => undefined) : undefined
  if (!it) return undefined
  const { site, ...of } = it
  const to =
    opens === 'site' && site ? `/sites/${site}` : opens === 'activity' || opens === 'earn' ? `/${opens}` : ''
  return to ? { of, to, ...(typeof hash === 'string' && { hash }) } : undefined
}

export function phoneTells({ wallet, server }: Pick<Around, 'wallet' | 'server'>): PhoneTells {
  const kind = Platform.OS === 'ios' ? 'ios' : 'android'
  const allowed = async () => {
    const { granted, canAskAgain } = await Phone.getPermissionsAsync()
    return granted ? 'yes' : canAskAgain ? 'unasked' : 'no'
  }
  // An open wallet shows by itself what happens to it. Another one on this phone doesn't.
  Phone.setNotificationHandler({
    handleNotification: async (n) => {
      const about = await inside(wallet, n)
      const { phase, wallet: shown } = wallet.get()
      const says = !(phase === 'open' && shown && about && walletId(shown) === walletId(about.of))
      return { shouldShowBanner: says, shouldShowList: says, shouldPlaySound: says, shouldSetBadge: false }
    },
  })
  const tellNow = async (on: boolean) => {
    try {
      // A phone that keeps us quiet has nothing to hear, so our server needn't know what it would have been.
      const hears = on && (await allowed()) === 'yes'
      const about = hears ? await wallet.hears() : { addresses: [], sites: [] }
      const { data: token } = await Phone.getDevicePushTokenAsync()
      return await server.tellPhone({ ...about, kind, token, language: language() })
    } catch {
      return false
    }
  }
  /** One after the other, so the last thing they chose is also the last thing our server hears. */
  let last: Promise<unknown> = Promise.resolve()
  return {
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
    tell(on) {
      const now = last.then(() => tellNow(on))
      last = now
      return now
    },
    settings: () => void Linking.openSettings(),
  }
}

const HOUR = 3_600_000
/** Keeps our server right about this phone, and takes them where a pressed message leads. Beside every page. */
export function Told() {
  const { tells, wallet: has } = useAroundWallet()
  const { phase, prefs, wallets, wallet, sites } = useWallet()
  const on = phase !== 'starting' && prefs.told === 'on'
  // Another address, another site or another language: our server has to know. Which ones they are, the wallet says.
  const about =
    on && [prefs.language, ...wallets.map(walletId), ...(sites?.all ?? []).map((s) => s.id)].join()
  useEffect(() => {
    if (!about || !tells) return
    let told = 0
    let was: string | undefined
    const tell = async () => {
      const may = await tells.allowed().catch(() => undefined)
      if (may === was && Date.now() - told < HOUR) return
      was = may
      told = Date.now()
      if (!(await tells.tell(true))) told = 0
    }
    void tell()
    // They may have changed it in the phone's settings just now, and the phone's own number changes now and then.
    const back = AppState.addEventListener('change', (is) => is === 'active' && void tell())
    return () => back.remove()
  }, [about, tells])

  const pressed = Phone.useLastNotificationResponse()
  useEffect(() => {
    if (!pressed) return
    Phone.clearLastNotificationResponse()
    void inside(has, pressed.notification).then((go) => go && goNext(go))
  }, [pressed, has])

  // What's on the screen now needn't wait in the phone's list as well.
  const shown = phase === 'open' && wallet ? walletId(wallet) : undefined
  useEffect(() => {
    if (!shown) return
    const tidy = async () => {
      for (const n of await Phone.getPresentedNotificationsAsync()) {
        const about = await inside(has, n)
        if (about && walletId(about.of) === shown) await Phone.dismissNotificationAsync(n.request.identifier)
      }
    }
    const look = () => void tidy().catch(() => undefined)
    look()
    const back = AppState.addEventListener('change', (is) => is === 'active' && look())
    return () => back.remove()
  }, [shown, has])
  return null
}

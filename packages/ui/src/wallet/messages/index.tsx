/** Beside every page: keeps our server right about this device, and takes them where a pressed message leads. */
import { wants } from '@stillmine/core/alerts'
import { walletId } from '@stillmine/core/wallet'
import { useEffect } from 'react'
import { useAroundWallet, useWallet } from '../bindings.tsx'
import { Goes } from './next.tsx'

const HOUR = 3_600_000

export function Heard() {
  const { tells } = useAroundWallet()
  const { phase, prefs, wallets, sites } = useWallet()
  const what = (['money', 'loan', 'round', 'trade', 'site'] as const).filter((w) => wants(prefs, w))
  // Another address, another site or another language: our server has to know. Which ones they are, the wallet says.
  const about =
    phase !== 'starting' &&
    what.length > 0 &&
    [prefs.language, ...what, ...wallets.map(walletId), ...(sites?.all ?? []).map((s) => s.id)].join()
  useEffect(() => {
    if (!about || !tells) return
    let told = 0
    let was: string | undefined
    const tell = async () => {
      const may = await tells.allowed().catch(() => undefined)
      if (may === was && Date.now() - told < HOUR) return
      was = may
      told = Date.now()
      if (!(await tells.tell())) told = 0
    }
    void tell()
    // They may have changed it in the phone's settings just now, and its own number changes now and then.
    const back = () => document.visibilityState === 'visible' && void tell()
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [about, tells])
  return <Goes />
}

/** Dollars from a round that their address couldn't take. They wait under its name in the contract, for as long as it takes. */
import { t } from '@lingui/core/macro'
import { USDC } from '@stillmine/core/config'
import type { Mine } from '@stillmine/core/rounds/query'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useState, useSyncExternalStore } from 'react'
import { useAround } from '../../data.tsx'
import { useAroundWallet, useHide, useHome, useMoney, useSaved } from '../bindings.tsx'
import { useOpen } from '../frame.tsx'
import type { Need } from '../need.tsx'
import { Logo } from '../pieces.tsx'
import { usdOf } from './slips.ts'

export function useCollect(): Need | undefined {
  const { server } = useAroundWallet()
  const { network, owner } = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const cache = useQueryClient()
  const open = useOpen()
  const { money } = useMoney()
  const hide = useHide()
  const [is, setIs] = useState<'busy' | 'failed'>()
  // Whoever watches their rounds asks for it. This only looks at the answer.
  const data = useSyncExternalStore(
    useCallback((tell) => cache.getQueryCache().subscribe(tell), [cache]),
    () => cache.getQueryData<Mine>([network, owner, 'rounds']),
  )
  const waits = data?.unpaid ?? 0n
  if (!waits) return undefined
  const [amount, dollar] = [hide(money(usdOf(waits))), USDC[network]]
  const has = home?.coins.some((c) => c.id === dollar)
  const collect = async () => {
    setIs('busy')
    const ok = await server.collectRounds(network, owner).catch(() => false)
    setIs(ok ? undefined : 'failed')
    for (const what of ['rounds', 'home']) void cache.invalidateQueries({ queryKey: [network, owner, what] })
  }
  return {
    id: 'unpaid',
    mark: <Logo id={dollar} code="USDC" />,
    title: t`${amount} from Up or Down waits for you`,
    text: has
      ? is === 'failed'
        ? t`It didn’t go through. Try again`
        : t`Your address couldn’t take it before`
      : t`Add ${'USDC'} to let it in`,
    ...(!has
      ? { go: () => open('/protection/coin', { typed: dollar, meant: dollar }) }
      : online && { go: () => void collect(), does: t`Collect`, busy: is === 'busy' }),
  }
}

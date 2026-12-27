/** Paying somebody they picked: it goes straight to how much, or to the last look when that's said already. */
import { useLocation } from 'wouter'
import { useSaved, useWallet } from '../bindings.tsx'
import { withMemo, writeWho } from '../draft.ts'

export function usePays() {
  const { id, network } = useSaved()
  const { people } = useWallet()
  const [, go] = useLocation()
  return (of: string, what: { amount?: string; coin?: string } = {}) => {
    const saved = people.find((p) => p.network === network && p.address === of)
    // How much, and of what, was meant for whoever it was written for.
    const clean = { amount: '', coin: 'native', item: undefined, ...what }
    // A name is looked up again. An address goes straight on.
    if (saved?.star) writeWho(id, '', { typed: saved.star, ...clean })
    else writeWho(id, of, { ...withMemo(saved?.memo), ...clean })
    go('/send', { state: 'on' })
  }
}

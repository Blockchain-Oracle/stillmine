import { isRunning } from '@stillmine/core/flow'
import { mineQuery } from '@stillmine/core/rounds/query'
import { useQuery } from '@tanstack/react-query'
import { useSaved, useWallet } from '../bindings.tsx'

/** Every round their money is in. Read again when one of them turns, by whoever keeps the app fresh. */
export function useMine() {
  const { actions } = useWallet()
  const { network, owner, guard } = useSaved()
  const q = mineQuery(network, owner, guard ?? '')
  // In the middle of a bet an answer could have it or not. Its end brings a new one.
  const moving = actions.some((a) => a.what.kind === 'bet' && a.owner === owner && isRunning(a))
  return useQuery({
    ...q,
    ...{ staleTime: 5_000, refetchInterval: moving ? false : 60_000 },
  })
}

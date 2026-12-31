/** Hearing about it while the app is closed. */
import { useQuery } from '@tanstack/react-query'
import { type PhoneTells, useAroundWallet } from './bindings.tsx'

/** Whether this device can be reached at all: it takes messages, and our server has what whoever brings them wants from it. */
export function useCanTell(when = true): PhoneTells | undefined {
  const { tells, server } = useAroundWallet()
  const { data } = useQuery({
    ...{ queryKey: ['reaches'], queryFn: () => server.reaches(), enabled: when && !!tells },
    ...{ staleTime: 3_600_000, refetchInterval: false, meta: { passing: true } },
  })
  return tells && data?.includes(tells.kind) ? tells : undefined
}

/** What its owner lets us do. Asked again when they come back, because it's changed in the phone's own settings, or the browser's. */
export function useAllowed() {
  const { tells } = useAroundWallet()
  const { data } = useQuery({
    ...{ queryKey: ['allowed'], queryFn: () => tells?.allowed() ?? 'no', enabled: !!tells },
    ...{ staleTime: 0, refetchInterval: false, refetchOnWindowFocus: 'always', meta: { passing: true } },
  })
  return data
}

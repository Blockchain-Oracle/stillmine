/** The pages of history somebody has read so far. They outlive the page, so coming back doesn't start over. */
import { joined, type Pages } from '@stillmine/core/read/activity'
import { olderHistory } from '@stillmine/core/read/query'
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useAroundWallet, useHome, useSaved } from './bindings.tsx'

export function useHistory() {
  const { server } = useAroundWallet()
  const { network, owner, guard } = useSaved()
  const client = useQueryClient()
  const first = useHome().data?.history
  const { data: kept } = useQuery<Pages>({
    queryKey: [network, owner, 'pages'],
    queryFn: skipToken,
    meta: { passing: true },
  })
  const pages = useMemo(() => first && joined(kept, first), [kept, first])
  const [is, setIs] = useState<'idle' | 'busy' | 'failed'>('idle')
  const busy = useRef(false)

  const older = useCallback(async () => {
    if (!pages?.more || busy.current) return
    busy.current = true
    setIs('busy')
    try {
      const next = await olderHistory(server, network, owner, pages.more, undefined, guard)
      const has = new Set(pages.rows.map((r) => r.id))
      client.setQueryData<Pages>([network, owner, 'pages'], {
        rows: [...pages.rows, ...next.rows.filter((r) => !has.has(r.id))],
        ...(next.more && { more: next.more }),
      })
      setIs('idle')
    } catch {
      setIs('failed')
    }
    busy.current = false
  }, [pages, client, server, network, owner, guard])
  return { pages, older, is }
}

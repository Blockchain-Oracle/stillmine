/** Wallets for other networks on somebody's phone: the ones that can be opened from here, and waiting for one. */
import { type Connecting, connectThere } from '@stillmine/core/across/phone'
import type { Shows } from '@stillmine/core/config'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import type { Their } from './here.ts'

/** None when our server can't reach them. Nothing until it has said so. */
export function useApps() {
  const { network } = useSaved()
  const { server } = useAroundWallet()
  const q = useQuery({
    queryKey: ['phone-apps', network, 'other'],
    queryFn: () => server.phones.apps(network, 'other'),
    ...{ staleTime: 3_600_000, retry: 1, refetchInterval: false },
  })
  return q.isError ? [] : q.data
}

const NAME = 'stillmine-phone'
/** A phone throws our page away while they're in their wallet. Back here, it's the same connection. */
const kept = (network: string) => ({
  get: () => {
    const [of, id] = (sessionStorage.getItem(NAME) ?? '').split(' ')
    return of === network ? id : undefined
  },
  set: (id?: string) =>
    id ? sessionStorage.setItem(NAME, `${network} ${id}`) : sessionStorage.removeItem(NAME),
})

/** Waits for one, for as long as this is on screen. */
export function usePhoneThere(on: boolean, came: (their: Their, at: Shows) => void): Connecting {
  const { network } = useSaved()
  const { server } = useAroundWallet()
  const [now, setNow] = useState<Connecting>({})
  const then = useRef(came)
  then.current = came
  useEffect(() => {
    if (!on) return
    const stop = new AbortController()
    const mine = kept(network)
    void connectThere({ server, network, kept: mine, tell: setNow, signal: stop.signal }).then((c) => {
      if (!c) return
      const { phone: id, link, places, name, app = '' } = c
      then.current({ id: app, name, phone: { id, link } }, places)
    })
    return () => {
      stop.abort()
      setNow({})
      const id = mine.get()
      mine.set()
      if (id) void server.phones.end(network, id).catch(() => undefined)
    }
  }, [on, network, server])
  return now
}

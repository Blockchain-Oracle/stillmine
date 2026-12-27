/** The money behind a link: how it stands, and taking it. Whatever draws it, this is where it's decided. */
import { TIME } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import { readTake } from '@stillmine/core/people/links'
import { ltr } from '@stillmine/core/say'
import type { Held } from '@stillmine/core/send/link'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAroundWallet, useSaved, useWaited } from './bindings.tsx'
import { tap } from './landing.ts'
import { emptied, saw, wipe } from './link.ts'
import { exact } from './pieces.tsx'

/** Straight after it's sent, Stellar's public record can take this long to know it. */
const NEW = 12_000

export function useBehind(text: string) {
  const { wallet } = useAroundWallet()
  const from = useMemo(() => readTake(text), [text])
  const waited = useWaited(NEW)
  const q = useQuery({
    queryKey: ['behind', text],
    queryFn: async ({ signal }) => (from && (await wallet.behind(from, signal))) ?? null,
    // Somebody else can take it while they're reading.
    refetchInterval: ({ state: { data } }) =>
      data === null
        ? waited
          ? 10_000
          : 2_000
        : data?.state === 'open'
          ? 10_000
          : // The history says who took it a few seconds after it's gone.
            data?.state === 'gone' && 3_000,
    // Its name holds the key, so it never goes to the disk.
    ...{ gcTime: 0, staleTime: 0, retry: false, meta: { passing: true } },
  })
  const { data } = q
  useEffect(() => {
    if (data) saw(text, data)
  }, [data, text])
  return { ...q, from, looking: data === null && !waited }
}

export const amountOf = (h: Pick<Held, 'amount' | 'coin'>) =>
  ltr(`${exact(toUnits(h.amount))}\u00a0${h.coin.code}`)

type Now = 'taking' | 'taken' | 'unsent' | { still: string | undefined } | { gone: Held }

/**
 * From the press until the money is in. Nothing is called failed before Stellar shows that it's still there and that our
 * try can't land any more.
 */
export function useTake(h: Held, text: string) {
  const { wallet } = useAroundWallet()
  const { owner, network } = useSaved()
  const cache = useQueryClient()
  const [is, setIs] = useState<Now>('taking')
  const slow = useWaited(TIME.slow, is === 'taking')
  const begun = useRef(false)
  const start = async () => {
    const from = readTake(text)
    if (!from) return
    setIs('taking')
    // Our live line can hear of it before Stellar has answered us.
    emptied.add(h.address)
    try {
      const end = await wallet.take(from, h)
      if (end.type === 'still-there') {
        emptied.delete(h.address)
        return setIs({ still: end.why })
      }
      // The link holds nothing now, so it leaves this device before anything else happens.
      wipe(text)
      void cache.invalidateQueries({ queryKey: [network, owner, 'home'] })
      if (end.type === 'gone') return setIs({ gone: end.now })
      tap()
      setIs('taken')
    } catch {
      // It only fails like this before anything was sent, and then nobody knows how the link stands.
      emptied.delete(h.address)
      setIs('unsent')
    }
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the page comes up
  useEffect(() => {
    if (begun.current) return
    begun.current = true
    void start()
  }, [])
  return { is, slow, start }
}

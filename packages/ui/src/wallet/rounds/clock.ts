/** Stellar's time, and what's left of it. Light enough for Home. */
import { t } from '@lingui/core/macro'
import { closesAt, nextRound } from '@stillmine/core/rounds/check'
import { ltr } from '@stillmine/core/say'
import { useEffect, useRef, useState } from 'react'
import { useAroundWallet } from '../bindings.tsx'

/** Now on Stellar's clock as our server has it, in seconds, moving with each whole one. */
export function useClock(): number {
  const { wallet } = useAroundWallet()
  const [now, set] = useState(() => wallet.rooms.now())
  useSeconds(set)
  return Math.max(now, wallet.rooms.now())
}
/** Something that follows from the time. Whoever asks is only drawn again when it's another one. */
export function useWhen<T extends string | number | boolean | undefined>(read: (now: number) => T): T {
  const { wallet } = useAroundWallet()
  const reads = useRef(read)
  reads.current = read
  const [, set] = useState<T>()
  useSeconds((now) => set(reads.current(now)))
  return read(wallet.rooms.now())
}
function useSeconds(each: (now: number) => void) {
  const { wallet } = useAroundWallet()
  const says = useRef(each)
  says.current = each
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>
    const go = () => {
      const now = wallet.rooms.now()
      says.current(now)
      id = setTimeout(go, 1_005 - ((now * 1_000) % 1_000))
    }
    go()
    return () => clearTimeout(id)
  }, [wallet])
}

/** What's left of a time: "6:38", and from an hour on "2h 5m". */
export function leftOf(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds - 0.05))
  const [h, m] = [Math.floor(s / 3_600), Math.floor((s % 3_600) / 60)]
  if (!h) return ltr(`${m}:${`${s % 60}`.padStart(2, '0')}`)
  return m ? t`${h}h ${m}m` : t`${h}h`
}
/** When the next one can still be joined until. All five coins have the same clock. */
export function NextIn({ minutes = 5 }: { minutes?: number }) {
  const until = leftOf(useWhen((now) => Math.ceil(closesAt(nextRound('BTC', minutes, now)) - now)))
  return t`Next round in ${until}`
}
/** The same where there's hardly any room: the hours alone. */
export function briefly(seconds: number): string {
  const h = Math.floor(seconds / 3_600)
  return h ? t`${h}h` : leftOf(seconds)
}

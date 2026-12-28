/** A picture of the wallet, in the light or in the dark, whichever the page is in. */
import { isDark } from '@stillmine/ui/theme'
import { useSyncExternalStore } from 'react'

export type Pics = readonly [light: string, dark: string]

const watch = (tell: () => void) => {
  const w = new MutationObserver(tell)
  w.observe(document.documentElement, { attributeFilter: ['data-theme'] })
  return () => w.disconnect()
}
export const useDark = () => useSyncExternalStore(watch, isDark)

/** `now`: it's in the first thing they see. Everything else waits until they come near it. */
export function Pic({
  of,
  now,
  alt = '',
  className,
}: {
  of: Pics
  now?: boolean
  alt?: string
  className?: string
}) {
  const dark = useDark()
  return (
    <img
      loading={now ? 'eager' : 'lazy'}
      decoding="async"
      src={of[dark ? 1 : 0]}
      alt={alt}
      className={className}
    />
  )
}

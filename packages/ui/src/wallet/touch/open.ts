/** What the pages say to the part that holds phones together: what's asked for, and that somebody pressed its button. */
import { useEffect, useSyncExternalStore } from 'react'

/** The link whoever pays is after, and what it asks for. */
export interface Gives {
  link: string
  asks?: Sum | undefined
}
/** How much, as it's shown, and of what. */
export interface Sum {
  coin: string
  sum: string
}
interface Wants {
  gives?: Gives | undefined
  /** They pressed the button. `pays`: on the page where they pay somebody. `onCode`: the other way, that always works. */
  asked?: { pays: boolean; onCode?: () => void } | undefined
  /** The payment that followed, while its own drawer says how it goes. */
  paying?: string | undefined
}
let wants: Wants = {}
const watchers = new Set<() => void>()
const change = (now: Wants) => {
  wants = { ...wants, ...now }
  for (const w of watchers) w()
}
const watch = (f: () => void) => {
  watchers.add(f)
  return () => watchers.delete(f)
}
export const useWants = () => useSyncExternalStore(watch, () => wants)

export const holdTogether = (pays: boolean, onCode?: () => void) =>
  change({ asked: { pays, ...(onCode && { onCode }) } })
export const letGo = () => change({ asked: undefined })
export const follow = (paying: string) => {
  change({ paying })
  return () => change({ paying: undefined })
}
/** As long as the page with their code is open, that's what a phone held to this one gets. */
export function useGives(link: string, coin: string, sum: string | undefined) {
  useEffect(() => {
    change({ gives: { link, asks: sum ? { coin, sum } : undefined } })
    return () => change({ gives: undefined })
  }, [link, coin, sum])
}

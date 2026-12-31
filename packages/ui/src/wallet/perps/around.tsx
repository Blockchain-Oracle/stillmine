/** What an open long or short does on every other page: the ring's colour, its row in the plus's menu, and a short note when the market closed it. */
import { t } from '@lingui/core/macro'
import { type Open, thingIdOf, wonAt } from '@stillmine/core/trade/check'
import { byItself, type Ended, wonBy } from '@stillmine/core/trade/ended'
import { wayLeft } from '@stillmine/core/trade/sums'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useWhole } from '../amount/rows.tsx'
import { useHide, useMoney, useSaved } from '../bindings.tsx'
import { isShown, useOpen } from '../frame.tsx'
import { note } from '../note.tsx'
import { usdOf } from '../rounds/slips.ts'
import { TimeRing } from '../rounds/time-ring.tsx'
import { ThingLogo } from '../thing.tsx'
import { outOfPlus } from '../travel.ts'
import { perpAt } from './at.ts'
import { usePricesNow } from './live.ts'
import { useEnded, useTrades } from './mine.ts'
import { howOf } from './slip.tsx'
import { timesNow } from './sums.ts'
import { nameOf, signed, titleOf } from './words.ts'

/** Milliseconds between two looks at the price, where nobody came for it. */
const LOOKS = 10_000
/** Milliseconds one that's gone may take to be known at our server, before nobody waits for it anymore. */
const KNOWN = 180_000

export interface Standing {
  o: Open
  /** Dollars, below zero when it's behind. Nothing while nobody knows the price. */
  won: number | undefined
  how: 'ahead' | 'behind' | 'waits'
}
/** Every open one, the closest to its end first. */
export function useStanding(): Standing[] {
  const { data } = useTrades()
  const open = data?.open
  const prices = usePricesNow(!!open?.length, LOOKS)
  return useMemo(
    () =>
      (open ?? [])
        .map((o) => {
          const now = prices?.[o.on]
          const won = now === undefined ? undefined : usdOf(wonAt(o, now))
          const even = won === undefined || Math.abs(won) < 0.005
          const how = even ? ('waits' as const) : won > 0 ? ('ahead' as const) : ('behind' as const)
          return { o, won, how, left: (now ? wayLeft(o, now) : undefined) ?? Number.POSITIVE_INFINITY }
        })
        .sort((a, b) => a.left - b.left),
    [open, prices],
  )
}

/** `at`: the page under the menu. */
export function TradeRow({ of: { o, won, how }, at }: { of: Standing; at: string }) {
  const [, go] = useLocation()
  const { money } = useMoney()
  const whole = useWhole()
  const hide = useHide()
  const put = hide(whole(Math.round(usdOf(o.put) * 100) / 100))
  return (
    <button
      type="button"
      className="wl-start-row"
      data-start="perps"
      onClick={() => outOfPlus(() => go(perpAt(o.on), { replace: true, state: { from: at, trade: o.id } }))}
    >
      <span className="wl-rung">
        <ThingLogo of={{ id: thingIdOf(o.on), code: o.on }} plain />
        <TimeRing part={1} how={how} />
      </span>
      <span className="sc-what">
        <b>{titleOf({ ...o, times: timesNow(o) })}</b>
        <small>{t`${put} put in`}</small>
      </span>
      {won !== undefined && (
        <b className="wl-left" data-tone={how === 'waits' ? undefined : won > 0 ? 'in' : 'out'}>
          {hide(signed(won, money))}
        </b>
      )}
    </button>
  )
}

/** The short note about how one ended. `on`: the network it was on, when that isn't the one they look at. */
export function useTellsTrade() {
  const { money } = useMoney()
  const hide = useHide()
  return (e: Ended, { on, onPress }: { on?: string; onPress: () => void }) => {
    const won = usdOf(wonBy(e))
    const [coin, by] = [nameOf(e.on), hide(signed(won, money))]
    const name = on ? t`${on}, ${coin}` : coin
    note(
      <>
        {t`${name}: ${howOf(e)}.`} <b data-tone={won < 0 ? undefined : 'in'}>{by}</b>
      </>,
      {
        mark: <ThingLogo of={{ id: thingIdOf(e.on), code: e.on }} plain />,
        tone: won > 0 ? 'won' : undefined,
        onPress,
      },
    )
  }
}

/** Says when one was closed by its stop, its profit or the market, wherever they are in the app. Its own page says it by itself. */
export function TradesWatched() {
  const { data } = useTrades()
  const { network, owner } = useSaved()
  const cache = useQueryClient()
  const open = useOpen()
  const were = useRef<readonly Open[]>(undefined)
  const [gone, setGone] = useState<readonly { o: Open; at: number }[]>([])
  const { data: ended } = useEnded(gone.length > 0, true)
  useEffect(() => {
    if (!data) return
    const lost = (were.current ?? []).filter((x) => !data.open.some((o) => o.id === x.id && o.by === x.by))
    were.current = data.open
    if (!lost.length) return
    setGone((was) => [...was, ...lost.map((o) => ({ o, at: Date.now() }))])
    for (const what of ['ended', 'home']) void cache.invalidateQueries({ queryKey: [network, owner, what] })
  }, [data, cache, network, owner])

  const told = useTellsTrade()
  const tell = (e: Ended) => told(e, { onPress: () => open(perpAt(e.on), { slip: e.hash }) })
  const says = useRef(tell)
  says.current = tell
  useEffect(() => {
    if (!gone.length) return
    const known = gone.flatMap(({ o }) => ended?.find((e) => e.id === o.id && e.by === o.by && !e.left) ?? [])
    for (const e of known) if (byItself(e) && !isShown(perpAt(e.on))) says.current(e)
    const now = Date.now()
    const waits = gone.filter(({ o, at }) => now - at < KNOWN && !known.some((e) => e.id === o.id))
    if (waits.length !== gone.length) setGone(waits)
  }, [gone, ended])
  return null
}

/**
 * The prices they wait for. This device keeps them, and our server holds them against the market while everything here is
 * closed. It only believes what our server has really taken, so an alert on the list is one that will go off.
 */
import {
  type Alert,
  isThere,
  newId,
  saidOf,
  type Went,
  wants,
  withAlert,
  without,
} from '@stillmine/core/alerts'
import { thingOf } from '@stillmine/core/market'
import { language, locale, ltr } from '@stillmine/core/say'
import { useCallback, useEffect, useRef, useState } from 'react'
import { type Around, useAroundWallet, useMarket, useWallet } from './bindings.tsx'

const NONE: Alert[] = []
type Hands = Pick<Around, 'wallet' | 'server' | 'tells'>

/** One after the other: our server keeps whatever it heard last. */
let last: Promise<unknown> = Promise.resolve()
const inTurn = <T>(does: () => Promise<T>): Promise<T> => {
  const now = last.then(does)
  last = now.catch(() => undefined)
  return now
}
/** Hands over the whole list, with one more if there is one, and takes off what has gone off. */
const hand = ({ wallet, server, tells }: Hands, plus?: Alert) =>
  inTurn(async () => {
    const { prefs } = wallet.get()
    const device = prefs.bell ?? newId()
    const all = plus ? withAlert(prefs.alerts, plus) : (prefs.alerts ?? NONE)
    const token = wants(prefs, 'price') ? await tells?.token().catch(() => undefined) : undefined
    const went = await server.waits({
      ...{ device, language: language(), all },
      ...(tells && token && { to: { kind: tells.kind, token } }),
    })
    await wallet.prefer((p) => ({
      bell: device,
      alerts: without(plus ? withAlert(p.alerts, plus) : p.alerts, Object.keys(went)),
    }))
    return all.flatMap((a) => (went[a.id] ? [{ ...a, went: went[a.id] as Went }] : []))
  })

/** Those of one coin, or all of them. */
export function useAlerts(coin?: string) {
  const around = useAroundWallet()
  const { alerts = NONE } = useWallet().prefs
  return {
    all: alerts,
    its: coin ? alerts.filter((a) => a.coin === coin) : alerts,
    /** Fails when our server doesn't take it, and then nothing has changed. */
    set: (one: Alert) => hand(around, one),
    /** Gone at once here. Our server hears of it with the next word from this device. */
    drop: (id: string) => around.wallet.prefer((p) => ({ alerts: without(p.alerts, [id]) })),
  }
}

/** An alert that went off, for the slip that says so. */
export type Rang = Alert & { went: Went }

/** A message came while the app is in sight, so our server is asked. `false`: nobody in here would say it. */
const asks = new Set<() => void>()
export const askAlerts = () => {
  for (const ask of asks) ask()
  return asks.size > 0
}
/** Our server is asked at least this often while the app is in sight, and at most this often about one price. */
const [OFTEN, AGAIN] = [5 * 60_000, 20_000]
/** Between what our server's clock says and ours. */
const APART = 3_000

/** Keeps our server's list the same as this one, and hears what went off. Once, beside every page. */
export function useRang(): [Rang | undefined, () => void] {
  const around = useAroundWallet()
  const { phase, prefs } = useWallet()
  const { data: market } = useMarket()
  const [rang, setRang] = useState<Rang[]>([])
  const { alerts = NONE, bell } = prefs
  const on = phase !== 'starting' && (alerts.length > 0 || !!bell)
  const now = useRef({ around, alerts })
  now.current = { around, alerts }
  /** Since when the app is in sight. */
  const since = useRef(Date.now())
  const asked = useRef(0)

  const ask = useCallback(async () => {
    if (document.visibilityState !== 'visible') return
    asked.current = Date.now()
    const went = await hand(now.current.around).catch(() => NONE as Rang[])
    // A message has said it already, unless they were in here when it came.
    const news = went.filter((a) => !a.went.told || a.went.at > since.current - APART)
    if (news.length) setRang((r) => [...r, ...news])
  }, [])

  // Anything that changes the list, the language or where a message goes, and our server hears of it.
  const what = on && [prefs.language, wants(prefs, 'price'), ...alerts.map((a) => a.id + a.usd)].join()
  useEffect(() => {
    if (!what) return
    void ask()
    const seen = () => {
      if (document.visibilityState !== 'visible') return
      since.current = Date.now()
      void ask()
    }
    const often = setInterval(() => now.current.alerts.length && void ask(), OFTEN)
    asks.add(ask)
    document.addEventListener('visibilitychange', seen)
    return () => {
      clearInterval(often)
      asks.delete(ask)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [what, ask])

  // The market is on this screen too, so it's known here when one should have gone off.
  useEffect(() => {
    const there = now.current.alerts.some((a) => {
      const usd = thingOf(market?.things ?? [], a.coin)?.usd
      return usd !== undefined && isThere(a, usd)
    })
    if (there && Date.now() - asked.current > AGAIN) void ask()
  }, [market, ask])

  return [rang[0], useCallback(() => setRang((r) => r.slice(1)), [])]
}

/** The price they asked for, as they wrote it. */
export const saidHere = (a: Pick<Alert, 'said' | 'in'>) =>
  ltr(saidOf(a, locale()).replace(/[\u200e\u200f\u061c]/g, ''))

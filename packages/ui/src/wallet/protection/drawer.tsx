/**
 * What opens from Safety, in the drawer over whatever page they're on: one key and cutting it off, a lost device, a new one,
 * renewals, and a change on its way. All but the frame is only fetched when it's opened.
 */
import { t } from '@lingui/core/macro'
import type { ChangeNow } from '@stillmine/core/wallet'
import { changeStopped, mayLeave } from '@stillmine/core/words'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { way } from '../above.ts'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'
import { readEarn } from '../earn/draft.ts'
import { plain } from '../link.ts'
import type { Shown } from '../sheet.tsx'
import { readSwap } from '../swap/draft.ts'
import { coinIn, onlyA } from './says.ts'

const inside = () => import('./inside.tsx')
const Inside = lazy(inside)
/** Safety is open, so one of them is likely to be pressed. */
export const ahead = () => void inside().catch(() => undefined)

export type Guarding =
  | { is: 'key' | 'cut'; key: string }
  | { is: 'old' | 'add' | 'lost' | 'shared' | 'rest' | 'renewals' | 'change' }
export const CHANGE = '/protection/change'
const PLACE =
  /^\/protection\/(?:key\/([^/]+)(\/cut)?|(old|add|lost|lost\/shared|lost\/rest|renewals|change))$/
export function guarding(at: string): Guarding | undefined {
  const [, key, cut, is] = PLACE.exec(at) ?? []
  if (key) return { is: cut ? 'cut' : 'key', key: plain(key) }
  return is ? { is: is.replace('lost/', '') as Exclude<Guarding['is'], 'key' | 'cut'> } : undefined
}
/** A coin or a collection that only stopped is told where it was asked for. */
export const isBig = (c: ChangeNow) => !onlyA('coin', c) && !onlyA('collection', c)

/** Until the account opens, nothing has happened, so closing it would only mean starting again. */
export const early = (c: ChangeNow) => c.step === 'reading' || c.step === 'storing' || !!c.alone

/** How they leave a change, and where that leads. */
export function useEnough(c: ChangeNow | undefined) {
  const { wallet } = useAroundWallet()
  const { id } = useSaved()
  const [, go] = useLocation()
  const coin = c?.want.kind === 'coin' ? c.want.coin : undefined
  /** The coin they wanted to swap into, or to borrow, can arrive now. */
  const swaps = !!coin && readSwap(id).into === coin
  const earn = readEarn(id)
  const earns = coin && earn.coin === coin ? earn.does : undefined
  /** They still have something in the pool, and it can't come along. */
  const inPool = c?.stopped?.detail === 'in-pool'
  const left = c?.want.kind === 'leave' && c.step === 'done'
  const home = left || !!coinIn(c?.want) || c?.want.kind === 'collection'
  const seen = () => {
    const to = earns ? `/earn/${earns}` : inPool ? '/earn' : swaps ? '/swap' : home ? '/' : '/protection'
    void wallet.seen().then(() => go(to, { replace: true }))
  }
  /** What's still going on, or has to be finished, isn't over because they looked away. */
  const away = () => {
    const stopped = c?.stopped && changeStopped(c.stopped, mayLeave(c))
    const over = c?.step === 'done' || (stopped && !stopped.over && !c?.stopped?.open && !mayLeave(c))
    if (over) seen()
    else go('/', { replace: true })
  }
  return { seen, away, inPool, next: earns ? ('earn' as const) : swaps ? ('swap' as const) : undefined }
}

export function useGuarding(at: string, onClose: () => void): Shown | undefined {
  const of = guarding(at)
  const { change } = useWallet()
  const [, go] = useLocation()
  /** `lost`: they came to this key from "I lost a device". `only`: there was no list to choose from. */
  const { lost, only } = useHistoryState<{ lost?: boolean; only?: boolean } | null>() ?? {}
  /** A passkey is being asked for, or somebody let in. */
  const [held, hold] = useState(false)
  const { away } = useEnough(change)
  const big = !!change && isBig(change)
  const [starts, ends] = [!!of && of.is !== 'change' && big, of?.is === 'change' && !change]
  useEffect(() => {
    if (starts) go(CHANGE, { replace: true, state: way() })
    else if (ends) go('/protection', { replace: true })
  }, [starts, ends, go])
  if (!of) return undefined

  const to = (path: string, more = {}) => go(path, { replace: true, state: { ...way(), ...more } })
  const names: Record<Guarding['is'], string> = {
    key: t`What opens it`,
    cut: t`Cut it off`,
    old: t`The old key`,
    add: t`Add a device`,
    lost: t`I lost a device`,
    shared: t`I lost a device`,
    rest: t`I lost a device`,
    renewals: t`Renewals`,
    change: t`Safety`,
  }
  const back =
    of.is === 'cut'
      ? () => to(lost ? '/protection/lost' : `/protection/key/${encodeURIComponent(of.key)}`)
      : (of.is === 'shared' && !only) || of.is === 'rest'
        ? () => to('/protection/lost')
        : undefined
  const going = of.is === 'change' && !!change && !change.stopped && change.step !== 'done'
  return {
    ...{ name: names[of.is], view: 'key' in of ? `${of.is} ${of.key}` : of.is },
    ...(['key', 'old', 'change', 'cut'].includes(of.is) && { plain: true }),
    ...(back && !held && { onBack: back }),
    stays: held || (going && early(change)),
    ...(of.is === 'change' && { last: true, onShut: away }),
    children: (
      <Suspense fallback={<div className="ck ck-waits" />}>
        <Inside {...{ of, to, onClose, hold }} />
      </Suspense>
    ),
  }
}

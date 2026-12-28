/**
 * A site, in the drawer over whatever page they're on: connecting it, who it is, what it asks for, and what came of that.
 * All but the frame is only fetched when it's opened.
 */
import { t } from '@lingui/core/macro'
import { lazy, Suspense, useState } from 'react'
import { useLocation } from 'wouter'
import { way } from '../above.ts'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'
import { keeps } from '../frame.tsx'
import { plain } from '../link.ts'
import type { Shown } from '../sheet.tsx'
import { placeOf } from './places.ts'
import { siteName } from './visit.tsx'

const inside = () => import('./inside.tsx')
const Inside = lazy(inside)
/** The page is open, so one of them is likely to be pressed. */
export const ahead = () => void inside().catch(() => undefined)

export function useSiting(at: string, onClose: () => void): Shown | undefined {
  const { wallet } = useAroundWallet()
  const { sites } = useWallet()
  const { network } = useSaved()
  const [, go] = useLocation()
  /** Something in it is being answered. */
  const [held, hold] = useState(false)
  const [, part] = /^\/sites\/([^/]+)$/.exec(at) ?? []
  if (!part) return undefined
  const id = plain(part)
  const s = sites?.all?.find((x) => x.id === id)
  const yes = sites?.yes
  const over = !!(yes?.end || yes?.no || yes?.stopped)
  const connects = id === 'connect'
  const place = connects && placeOf(network, keeps().place)
  /** They've seen how it ended, so Home doesn't have to say it. */
  const shut = () => {
    if (yes?.site === id && over) wallet.seenYes()
    onClose()
  }
  return {
    name: place
      ? t`Connect ${place.name}`
      : connects
        ? t`Connect a site`
        : s && 'who' in s && s.who
          ? siteName(s.who)
          : t`Other sites`,
    ...{ view: connects ? 'connect' : `site ${id}`, plain: !connects, stays: held, onShut: shut },
    children: (
      <Suspense fallback={<div className="ck ck-waits" />}>
        <Inside {...{ id, hold }} leave={shut} to={(path) => go(path, { replace: true, state: way() })} />
      </Suspense>
    ),
  }
}

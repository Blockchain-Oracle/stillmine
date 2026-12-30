/** What opens from Settings, in the drawer over whatever page they're on. Its insides are only fetched when it's opened. */
import { t } from '@lingui/core/macro'
import { lazy, Suspense } from 'react'
import { useSaved } from '../bindings.tsx'
import type { Shown } from '../sheet.tsx'

const inside = () => import('./inside.tsx')
const Inside = lazy(inside)
/** Settings is open, so one of them is likely to be pressed. */
export const ahead = () => void inside().catch(() => undefined)

export type Setting = 'currency' | 'language' | 'hidden' | 'messages' | 'network' | 'remove'
const is = (at: string) =>
  /^\/settings\/(currency|language|hidden|messages|network|remove)$/.exec(at)?.[1] as Setting

export function useSetting(at: string, onClose: () => void): Shown | undefined {
  const { name } = useSaved()
  const of = is(at)
  if (!of) return undefined
  const names: Record<Setting, string> = {
    currency: t`Currency`,
    language: t`Language`,
    hidden: t`Shown on Home`,
    messages: t`Messages`,
    network: t`Your own server`,
    remove: t`Remove ${name}?`,
  }
  return {
    ...{ name: names[of], view: of },
    children: (
      <Suspense fallback={<div className="ck ck-waits" />}>
        <Inside {...{ of, onClose }} />
      </Suspense>
    ),
  }
}

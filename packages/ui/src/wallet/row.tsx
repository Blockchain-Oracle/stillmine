/** On a computer, the five places are always in sight at the top, and a pill slides to the one they're in. */
import { t } from '@lingui/core/macro'
import { useLayoutEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { useSaved } from './bindings.tsx'
import { Busy, onlyUp } from './frame.tsx'
import { useSwapDraft, writeSwap } from './swap/draft.ts'
import { USUAL } from './swap/usual.ts'

/** The pages it stands on. Whoever is in the middle of paying or approving isn't led away. */
export const ROW = /^\/(swap|earn|activity|people|settings(\/about)?|sites|protection(\/devices)?|coin\/.+)?$/

export function Row({ at, busy }: { at: string; busy: boolean }) {
  const { id } = useSaved()
  const [, go] = useLocation()
  const { giveAt, intoAt } = useSwapDraft(id)
  const row = useRef<HTMLElement>(null)
  const is = at === '/swap' && (giveAt || intoAt) ? 'bridge' : at
  const names = {
    '/': t`Home`,
    '/swap': t`Swap`,
    bridge: t`Bridge`,
    '/earn': t`Earn`,
    '/activity': t`Activity`,
  }
  const words = Object.values(names).join()
  // The words are as long as their language makes them, so the pill is measured.
  // biome-ignore lint/correctness/useExhaustiveDependencies: when they move, or their words change
  useLayoutEffect(() => {
    const [bar, now] = [row.current, row.current?.querySelector<HTMLElement>('[aria-current]')]
    bar?.style.setProperty('--x', `${now?.offsetLeft ?? 0}px`)
    bar?.style.setProperty('--w', `${now?.offsetWidth ?? 0}px`)
    // Here none of the five is open, so there's nothing for it to stand under.
    bar?.toggleAttribute('data-none', !now)
  }, [is, words])
  const open = (to: string) => {
    // Pressing Swap means a swap, also when a bridge was written there. What they typed stays with its own kind.
    if (to === 'bridge')
      writeSwap(id, { giveAt: USUAL, intoAt: undefined, amount: '', of: undefined, onto: undefined })
    else if (to === '/swap' && (giveAt || intoAt))
      writeSwap(id, { giveAt: undefined, intoAt: undefined, amount: '', of: undefined, onto: undefined })
    if (to !== 'bridge') return go(to)
    // The page opens as a swap unless it's told. When it's open already, what was just written turns it.
    if (at !== '/swap') go('/swap', { state: 'bridge' })
  }
  return (
    <nav className="wl-row-top" aria-label={t`Wallet`} ref={row}>
      <i />
      {Object.entries(names).map(([to, name]) => (
        <button
          type="button"
          key={to}
          data-is={to.replace('/', '') || 'home'}
          aria-current={to === is ? 'page' : undefined}
          onClick={(e) => (to === is ? onlyUp(e) : open(to))}
        >
          {name}
          {busy && to === '/activity' && <Busy />}
        </button>
      ))}
    </nav>
  )
}

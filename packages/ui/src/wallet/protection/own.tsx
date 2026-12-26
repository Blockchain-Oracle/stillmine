/** This wallet's own money, over work that's about the wallet itself. */
import type { ReactNode } from 'react'
import { useHealth, useHome, useSaved, useWallet } from '../bindings.tsx'
import { Scene } from '../scene.tsx'
import { MoneyAt } from '../theirs-money.tsx'

/**
 * Nothing we know of speaks against its guard. Until somebody has looked, that's all it is. A device that was cut off
 * changes nothing about that: the wallet is as safe as before, only not theirs to open from here. Home says the same.
 */
export function useSure() {
  const { data: h, isError } = useHealth()
  return h ? h.stands === 'fine' || h.stands === 'renews' : !isError
}

/** It's open for another site right now, from this device or from another one of theirs. */
export function useOpened(): boolean {
  const { sites } = useWallet()
  const { data: h } = useHealth(false)
  return !!sites?.visit || !!h?.visit
}

/** What may be said about this wallet, and whether its light is on. Nothing, until Stellar has been read. */
export function useStands(): 'safe' | 'not-yet' | 'open' | undefined {
  const { data: home } = useHome()
  const sure = useSure()
  const opened = useOpened()
  if (!home?.opened) return undefined
  return home.oldKey ? 'not-yet' : opened ? 'open' : sure ? 'safe' : undefined
}

/**
 * `step`: which part of the way this is. The money stays where it is, and the sheet starts again from its top. `top`: on
 * a tab, the wallet's name and the tabs.
 */
export function Own({
  step,
  onBack,
  top,
  children,
}: {
  step: string
  onBack?: () => void
  top?: ReactNode
  children: ReactNode
}) {
  const { network, owner, name } = useSaved()
  const state = useStands()
  return (
    <Scene
      {...{ state, step, onBack, top }}
      above={top ? '' : name}
      held={<MoneyAt {...{ network, owner }} />}
      // The room for it is there before the words are.
      says={state ? undefined : ''}
    >
      {children}
    </Scene>
  )
}

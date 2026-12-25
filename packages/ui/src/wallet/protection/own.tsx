/** This wallet's own money, over work that's about the wallet itself. */
import type { ReactNode } from 'react'
import { useHealth, useHome, useSaved } from '../bindings.tsx'
import { Scene } from '../scene.tsx'
import { MoneyAt } from '../theirs-money.tsx'

/** Nothing we know of speaks against its guard. Until somebody has looked, that's all it is. */
export function useSure() {
  const { key } = useSaved()
  const { data: h, isError } = useHealth()
  return h ? (h.stands === 'fine' || h.stands === 'renews') && h.keys.includes(key) : !isError
}

/** What may be said about this wallet, and whether its light is on. Nothing, until Stellar has been read. */
export function useStands(): 'safe' | 'not-yet' | undefined {
  const { data: home } = useHome()
  const sure = useSure()
  return !home?.opened ? undefined : home.oldKey ? 'not-yet' : sure ? 'safe' : undefined
}

/** `step`: which part of the way this is. The money stays where it is, and the sheet starts again from its top. */
export function Own({ step, onBack, children }: { step: string; onBack?: () => void; children: ReactNode }) {
  const { network, owner, name } = useSaved()
  return (
    <Scene state={useStands()} above={name} held={<MoneyAt {...{ network, owner }} />} {...{ step, onBack }}>
      {children}
    </Scene>
  )
}

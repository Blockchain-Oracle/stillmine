/**
 * The switch between Testnet and Mainnet. Its pill stretches over both names and lets go of the first, and the page goes
 * with it: the wallet's colour closes into the pill, and the other network's opens out of it.
 */
import { t } from '@lingui/core/macro'
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { type CSSProperties, type MouseEvent, useCallback, useEffect, useState } from 'react'
import { useAroundWallet, useOpenOn, useSaved } from './bindings.tsx'
import { middleOf } from './middle.ts'
import { goesDark } from './scene.tsx'

const SIDES: readonly NetworkId[] = ['testnet', 'mainnet']
export const otherOf = (network: NetworkId): NetworkId => (network === 'testnet' ? 'mainnet' : 'testnet')

/** Where the pill was on the page before this one, so it still slides when another wallet takes over the page. */
let stood: NetworkId | undefined

export function NetworkSwitch({ now, onPress }: { now: NetworkId; onPress: (pressed: HTMLElement) => void }) {
  const [at, setAt] = useState(stood ?? now)
  useEffect(() => {
    stood = now
    const frame = requestAnimationFrame(() => setAt(now))
    return () => cancelAnimationFrame(frame)
  }, [now])
  const names = SIDES.map((n) => <span key={n}>{NETWORKS[n].name}</span>)
  return (
    <button
      type="button"
      role="switch"
      className="nw"
      data-at={at}
      aria-checked={now === 'mainnet'}
      aria-label={NETWORKS.mainnet.name}
      onClick={(e: MouseEvent<HTMLElement>) => onPress(e.currentTarget)}
    >
      <span aria-hidden="true">{names}</span>
      {/* The same names on the pill, cut to its shape, so a letter changes as the pill gets to it. */}
      <span aria-hidden="true" className="nw-pill">
        {names}
      </span>
    </button>
  )
}

export interface Over {
  /** The network the switch is on. */
  on: NetworkId
  /** They went over to one that has nothing to show: it isn't open, or nobody has said yet that it is. */
  shut?: 'closed' | 'asking'
  /** Where the colour closes and opens again: the pill, on the page. */
  from?: CSSProperties
  press: (pressed: HTMLElement) => void
  back: () => void
}
/** What pressing the switch does. It always moves. Where there's no wallet to show, the page says why. */
export function useOver(): Over {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const other = otherOf(network)
  const open = useOpenOn(other)
  const [gone, setGone] = useState(false)
  const [from, setFrom] = useState<CSSProperties>()
  const turn = useCallback(() => {
    goesDark()
    void wallet.turn(other)
  }, [wallet, other])
  // Our server said it's open while they were waiting there.
  useEffect(() => {
    if (gone && open) turn()
  }, [gone, open, turn])
  return {
    on: gone ? other : network,
    ...(gone && !open && { shut: open === false ? 'closed' : 'asking' }),
    ...(from && { from }),
    press: (el) => {
      setFrom(middleOf(el, gone ? network : other))
      if (gone) setGone(false)
      else if (open) turn()
      else setGone(true)
    },
    back: () => setGone(false),
  }
}
/** What a network says when there's nothing to show on it. */
export const shutSays = () => ({
  title: t`Not open yet`,
  why: t`Mainnet opens once someone outside has checked our contract. Until then, Stillmine works on Testnet, with free coins.`,
})

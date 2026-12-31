/**
 * The switch between Testnet and Mainnet. Its pill stretches over both names and lets go of the first, and the page goes
 * with it: the wallet's colour closes into the pill, and the other network's opens out of it.
 */
import { NETWORKS, type NetworkId } from '@stillmine/core/config'
import { type CSSProperties, type MouseEvent, useEffect, useState } from 'react'
import { useAroundWallet, useSaved } from './bindings.tsx'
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
  /** Where the colour closes and opens again: the pill, on the page. */
  from?: CSSProperties
  press: (pressed: HTMLElement) => void
}
/** Where it was pressed. Another wallet takes over the page, and its colour opens there. */
let pressed: CSSProperties | undefined
/** What pressing the switch does. The other network opens with their wallet there, or to look around without one. */
export function useOver(): Over {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const other = otherOf(network)
  const [from, setFrom] = useState(pressed)
  useEffect(() => {
    pressed = undefined
  }, [])
  return {
    on: network,
    ...(from && { from }),
    press: (el) => {
      pressed = middleOf(el, other)
      setFrom(pressed)
      goesDark()
      void wallet.turn(other)
    },
  }
}

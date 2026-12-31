/**
 * Somebody without a wallet, who was sent a coin. They see its whole page, and Explore around it. They can search it, and
 * ask to be told at a price. Everything that needs a wallet leads to making one, and then back to what they came for.
 */
import { t } from '@lingui/core/macro'
import { useEffect } from 'react'
import { useLocation } from 'wouter'
import { Button } from '../parts.tsx'
import { Name } from './name.tsx'

/** What can be looked at without a wallet. */
export const LOOKS = /^\/(find|explore(\/.+)?|social(\/(?!me$).+)?|(coin|round|perp|way)\/.+)$/

const KEPT = 'stillmine-came-for'
/** The page they were on when they went to make a wallet. */
export const cameFor = () => sessionStorage.getItem(KEPT) ?? undefined
export const cameHome = () => sessionStorage.removeItem(KEPT)
/** Kept while they look around. A coin or a round is what they came for, and Explore is only on the way to one. */
export function useComesFor(at: string | undefined) {
  useEffect(() => {
    if (at && /^\/(coin|round)\//.test(at)) sessionStorage.setItem(KEPT, at)
  }, [at])
}

/** What stands where a wallet's name and money would. */
export function StrangerTop() {
  const [, go] = useLocation()
  return (
    <>
      <Name />
      <span className="sc-tools">
        <Button quiet onClick={() => go('/')}>{t`Make a wallet`}</Button>
      </span>
    </>
  )
}

/** Where buying and selling would be: who made this page, and the one thing to do next. */
export function StrangerFoot() {
  const [, go] = useLocation()
  return (
    <>
      <span className="cp-not cp-ours">
        <Name />
        <small>{t`Quantum-safe wallet for Stellar`}</small>
      </span>
      <Button onClick={() => go('/')}>{t`Make a wallet`}</Button>
    </>
  )
}

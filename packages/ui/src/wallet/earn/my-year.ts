/** What their money earned, as far as both of the lists it's worked out from know the same. */
import { isBetween } from '@stillmine/core/read/mine'
import { readTo } from '@stillmine/core/read/moves'
import { useMemo } from 'react'
import { useHome, usePool, useSaved, useSteady, useWallet } from '../bindings.tsx'
import { useMoves } from '../over-time.ts'
import type { Place } from './places.ts'
import { type Year, yearOf } from './year.ts'

const MINUTE = 60_000

/**
 * What's in there, less what they put in. The first changes with "You put in $50", and the second with the record of it
 * a moment later. In between it would look as if they had earned those $50, so what was there before stands.
 */
export function useYear(theirs: readonly Place[], now: number): Year | undefined {
  const { network, owner, guard } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { data: moves } = useMoves(home)
  const block = usePool().data?.block
  const minute = Math.floor(now / MINUTE) * MINUTE
  const mine = actions.filter((a) => a.owner === owner && a.network === network)
  const between = isBetween(mine, { home: readTo(moves), earn: block })
  const says = theirs.map((p) => `${p.id} ${p.units} ${p.usd} ${p.rate}`).join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: `theirs` is a new list each time, and `says` what's in it
  const year = useMemo(
    () => (guard && theirs.length && !between ? yearOf(theirs, moves, guard, minute) : undefined),
    [guard, says, moves, minute, between],
  )
  return useSteady(year, between)
}

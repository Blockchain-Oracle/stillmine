/** Zenex fills an order a moment after it has it. Whether it did, and what's said until then. */
import { t } from '@lingui/core/macro'
import type { Action, Trade } from '@stillmine/core/flow'
import type { Waiting } from '@stillmine/core/trade/read'
import { useTrades } from './mine.ts'
import { NAME } from './words.ts'

/** Zenex needs four or five seconds. After so many the price has most likely moved past what they agreed to. */
const LATE = 15
/** Whether an order has waited longer than it should. `now` in milliseconds. */
export const isLate = (w: Pick<Waiting, 'since'>, now: number) => now / 1_000 - w.since > LATE

/** An older one the same way may still lie there, never taken. Its last block was over before this one was even sent. */
export const orderOf = ({ what: w, end }: Pick<Action, 'what' | 'end'>, all: readonly Waiting[] = []) =>
  w.kind === 'trade'
    ? all.find((x) => x.does === w.does && x.long === w.long && x.until >= (end?.block ?? 0))
    : undefined

/**
 * Zenex has the order and fills it a few seconds later, so until that's read it isn't done. `never`: its time is over,
 * and the money that lies there can be taken back.
 */
export function useFills(a: Action, now: number): 'soon' | 'late' | 'never' | undefined {
  const { data, late } = useTrades()
  const { what: w, state } = a
  if (w.kind !== 'trade' || w.by !== 'zenex' || w.does === 'set' || w.does === 'undo') return undefined
  if (state !== 'done') return undefined
  if (!data || late) return 'soon'
  const its = orderOf(a, data.waiting)
  return its && (its.until < data.block ? 'never' : isLate(its, now) ? 'late' : 'soon')
}

/** An order is with Zenex. `late`: longer than it needs, so they hear when it's over at the latest. */
export const waitsFor = (does: Trade['does'], late: boolean) =>
  !late
    ? t`${NAME.zenex} has it. A few seconds more`
    : does === 'close'
      ? t`${NAME.zenex} hasn’t taken it yet. After 3 minutes you can close it again.`
      : t`${NAME.zenex} hasn’t taken it yet. After 3 minutes your money can come back.`

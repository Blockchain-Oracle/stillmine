/**
 * Doing what somebody else did: what it costs now beside what they paid, and how much more it may still get before
 * nothing happens. The limit that stands here is the one that's signed.
 */
import { t } from '@lingui/core/macro'
import { ltr, percent } from '@stillmine/core/say'
import { Minus, Plus } from '../../icons/bold.tsx'
import { useMoney } from '../bindings.tsx'

export interface Theirs {
  /** Whose it is, by the name everybody sees. */
  name: string
  /** What it cost them, in dollars. */
  from: number
}
/** How far it may still move against them, in hundredths of a percent, and what it is until they change it. */
const STEPS = [50, 100, 200, 300, 500, 1_000]
export const [COPIES_COIN, COPIES_TRADE] = [200, 100]
/** So much dearer than theirs, and it's red. */
const DEAR = 0.03
const SAME = 0.0005

/** "0.5% lower". `than`: with whose it's held against. */
export function farSaid(part: number, than = false) {
  const off = Math.abs(part)
  const by = ltr(percent(off, off < 0.1 ? 1 : 0))
  if (Math.abs(part) < SAME) return than ? t`the same as theirs` : t`the same`
  if (part > 0) return than ? t`${by} higher than theirs` : t`${by} higher`
  return than ? t`${by} lower than theirs` : t`${by} lower`
}
/** What it costs now. `buys`: a higher price is a worse one. */
export function NowRow({
  usd,
  from,
  buys,
  than,
}: {
  usd: number | undefined
  from: number
  buys: boolean
  than?: boolean
}) {
  const { price } = useMoney()
  const far = usd ? usd / from - 1 : 0
  const worse = buys ? far : -far
  return (
    <div>
      <dt>{t`Now`}</dt>
      <dd data-bad={worse > DEAR || undefined}>{usd ? `${price(usd)}, ${farSaid(far, than)}` : '…'}</dd>
    </div>
  )
}
export function LimitRow({
  usd,
  buys,
  moves,
  onMoves,
}: {
  /** The worst price that's still taken. */
  usd: number | undefined
  buys: boolean
  moves: number
  onMoves: (moves: number) => void
}) {
  const { price } = useMoney()
  const at = STEPS.indexOf(moves)
  const [less, more] = [STEPS[at - 1], STEPS[at + 1]]
  const step = (to: number | undefined, up: boolean) => (
    <button
      type="button"
      disabled={!to}
      aria-label={up ? t`A higher limit` : t`A lower limit`}
      onClick={() => to && onMoves(to)}
    >
      {up ? <Plus size={15} /> : <Minus size={15} />}
    </button>
  )
  // Plus is always the higher price, also where the limit is under it.
  return (
    <div>
      <dt>{buys ? t`Not above` : t`Not below`}</dt>
      <dd className="or-limit" dir="ltr">
        {step(buys ? less : more, false)}
        <b>{usd ? price(usd) : '…'}</b>
        {step(buys ? more : less, true)}
      </dd>
    </div>
  )
}

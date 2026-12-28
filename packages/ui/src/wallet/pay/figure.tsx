/** The number they write, wherever a payment is written: on the note, in the drawer after a touch, and to ask for one. */
import { t } from '@lingui/core/macro'
import { fromUnits } from '@stillmine/core/money'
import { ltr, percent } from '@stillmine/core/say'
import { Turn } from '../../icons/bold-more.tsx'
import { useMoney } from '../bindings.tsx'
import type { useCash } from '../cash.ts'
import { exact } from '../pieces.tsx'
import { fit } from '../swap/note.tsx'
import { TypedInput } from './typed.tsx'

type Cash = ReturnType<typeof useCash>

export const Figure = ({
  of: { typed, sign, money },
  code,
  wrong = false,
  keys,
}: {
  of: Cash
  code: string
  wrong?: boolean
  keys: boolean
}) => (
  // biome-ignore lint/a11y/noLabelWithoutControl: the input is inside it
  <label className="sw-amount py-amount">
    <span style={fit((typed.shown.length || 1) + (sign ? 0.9 : 0) + 0.3)} dir="ltr">
      {sign && <i aria-hidden="true">{sign}</i>}
      <span className="py-typed">
        <span aria-hidden="true">{typed.shown || '0'}</span>
        <TypedInput of={typed} code={sign ? money : code} {...{ keys, wrong }} />
      </span>
    </span>
  </label>
)

/** The same amount the other way: in their money, or in the coin. Pressing it turns the two round. */
export function Worth({
  of: cash,
  units,
  code,
  usd,
}: {
  of: Cash
  units: bigint
  code: string
  usd: number | undefined
}) {
  const { money } = useMoney()
  if (!cash.each || !cash.typed.value) return null
  return (
    <button
      type="button"
      className="sw-worth"
      aria-label={t`Type it in ${cash.sign ? code : cash.money}`}
      onClick={() => cash.turn(units)}
    >
      {cash.sign
        ? ltr(`${exact(units)}\u00a0${code}`)
        : usd !== undefined && money(Number(fromUnits(units)) * usd)}
      <Turn size={13} />
    </button>
  )
}

const PARTS = [25, 50, 75, 100] as const
/** Parts of what they have, one press each. Once there's a number, only all of it. */
export const Parts = ({ of: cash, free }: { of: Cash; free: bigint }) =>
  (cash.typed.value ? ([100] as const) : PARTS).map((n) => (
    <button
      key={n}
      type="button"
      className="sw-pill"
      disabled={!free}
      onClick={() => cash.put(fromUnits((free * BigInt(n)) / 100n))}
    >
      {n === 100 ? t`Max` : percent(n / 100, 0)}
    </button>
  ))

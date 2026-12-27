/** Whose address this is about, and what's on it. Right under its face. */
import { short } from '@stillmine/core/words'
import { useHide, useMoney, useNetwork } from '../bindings.tsx'
import { useTheirs } from '../theirs-money.tsx'

export function Whose({ owner }: { owner: string }) {
  const { total } = useTheirs({ network: useNetwork(), owner })
  const { money } = useMoney()
  const hide = useHide()
  return (
    <>
      <span dir="ltr">{short(owner)}</span>
      {total !== undefined && <b>{hide(money(total))}</b>}
    </>
  )
}

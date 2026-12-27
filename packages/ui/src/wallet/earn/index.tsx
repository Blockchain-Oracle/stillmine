/** Lending, borrowing and the rest, in the one drawer over whatever page it was opened from. */
import { useState } from 'react'
import { useLocation } from 'wouter'
import { leave, pageUnder } from '../above.ts'
import { useSaved, useWallet } from '../bindings.tsx'
import type { Shown } from '../sheet.tsx'
import { useTap } from '../swap/going.tsx'
import { Amount } from './amount.tsx'
import { Check, Collect } from './check.tsx'
import { writeEarn } from './draft.ts'
import { Follow } from './going.tsx'
import { DO, type Does } from './words.ts'
import './earn.css'

const AT = /^\/earn\/(lend|take-out|borrow|pay-back|put-down|take-back|collect)(\/check)?$/

/** `one`: something that was approved already, wherever it's opened from. */
export function useEarning(at: string, one: string | undefined, onClose: () => void): Shown | undefined {
  const { id } = useSaved()
  const { actions } = useWallet()
  const [, go] = useLocation()
  const [busy, onBusy] = useState(false)
  const a = one ? actions.find((x) => x.id === one) : undefined
  const its = a?.what.kind === 'earn' ? a.what : undefined
  useTap(!!its && a?.state === 'done')
  if (a && its)
    return {
      ...{ name: DO[its.does], view: 'deal', last: true },
      children: <Follow key={a.id} of={a} what={its} onClose={onClose} />,
    }
  const [, is, checks] = AT.exec(at) ?? []
  if (!is) return undefined
  const does = is as Does
  const onSee = (made: string) => {
    onBusy(false)
    go(`/payment/${made}`, { replace: true, state: window.history.state })
    writeEarn(id)
  }
  const back = () => {
    if (checks && history.state?.deep) return window.history.back()
    if (checks) go(`/earn/${does}`, { replace: true })
    else if (!leave()) go(pageUnder(at), { replace: true })
  }
  if (does === 'collect' || checks) {
    const how = { onBusy, onSee, onBack: back }
    return {
      ...{ name: DO[does], view: 'deal', stays: busy, ...(checks && { onBack: () => !busy && back() }) },
      children: does === 'collect' ? <Collect {...how} /> : <Check key={does} does={does} {...how} />,
    }
  }
  return { name: DO[does], view: 'earn', children: <Amount key={does} does={does} onClose={onClose} /> }
}

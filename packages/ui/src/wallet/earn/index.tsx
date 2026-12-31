/** What the pool pays on top, in a coin they never had: said first, in the drawer over the page. */
import { useState } from 'react'
import { useLocation } from 'wouter'
import { leave, pageUnder } from '../above.ts'
import type { Shown } from '../sheet.tsx'
import { Collect } from './collect.tsx'
import { DO } from './words.ts'
import './earn.css'

export function useEarning(at: string): Shown | undefined {
  const [, go] = useLocation()
  const [busy, onBusy] = useState(false)
  if (at !== '/earn/collect') return undefined
  const onSee = (made: string) => {
    onBusy(false)
    go(`/payment/${made}`, { replace: true })
  }
  const back = () => {
    if (!leave()) go(pageUnder(at), { replace: true })
  }
  return {
    ...{ name: DO.collect, view: 'deal', stays: busy },
    children: <Collect {...{ onBusy, onSee }} onBack={back} />,
  }
}

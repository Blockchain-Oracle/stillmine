/** Getting to know a wallet for other networks: one in this browser, or one on a phone. */
import { t } from '@lingui/core/macro'
import type { OtherId, Shows } from '@stillmine/core/config'
import type { PhoneApp } from '@stillmine/core/server'
import { useRef, useState } from 'react'
import { useHome, useSaved } from '../bindings.tsx'
import { inHand } from '../device.ts'
import { opens, type Their, useHere } from './here.ts'
import { useApps, usePhoneThere } from './phone.ts'
import { whyNot } from './says.ts'

/** Whether it can be on that network. One for Solana is only for Solana. */
const fits = (w: Their, there: OtherId) => (there === 'solana' ? !!w.sol : !!w.kin)

export function useConnecting(
  came: (their: Their, at: Shows) => void,
  /** `others`: they asked for one that isn't in this browser. `there`: only the ones for this network. */
  { others, there }: { others: boolean; there?: OtherId },
) {
  const { network } = useSaved()
  const { data: home } = useHome()
  const all = useHere()
  const here = there ? all?.filter((w) => fits(w, there)) : all
  const apps = useApps()
  const [open, setOpen] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const [asked, setAsked] = useState<{ app: PhoneApp; nos?: number }>()
  const press = useRef(0)

  const hand = inHand()
  const closed = !!home && !home.opened
  /** With no wallet in a computer's browser, a phone is the only way there is. */
  const scans = !hand && !!apps?.length && (others || here?.length === 0)
  const phone = usePhoneThere(!closed && !!apps?.length && (hand || scans), (their, at) => {
    press.current++
    came(their, at)
  })
  const waits = asked?.nos === phone.nos ? asked?.app : undefined
  const name = asked?.app.name ?? t`your wallet`

  const connect = async (their: Their) => {
    press.current++
    const mine = press.current
    setOpen(their.id)
    setProblem(undefined)
    try {
      const at = await opens(network, their)
      if (press.current !== mine) return
      setOpen(undefined)
      came(their, at)
    } catch (e) {
      if (press.current !== mine) return
      setProblem(whyNot(e, their.name))
      setOpen(undefined)
    }
  }
  return {
    ...{ here, apps, open, closed, scans, phone, waits, name, connect },
    trouble: phone.silent
      ? t`No answer from our server. Trying again.`
      : phone.nos && !waits
        ? t`You said no in ${name}. Nothing was sent.`
        : problem,
    /** They pressed one on their phone. Nothing: they're looking for another. */
    ask: (app?: PhoneApp) => {
      if (app) setProblem(undefined)
      setAsked(app && { app, nos: phone.nos })
    },
    stop: () => {
      press.current++
      setOpen(undefined)
    },
  }
}

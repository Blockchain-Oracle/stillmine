/** After the slide: on its way, done and what came of it, or not done and why. In the place the tray was in. */
import { t } from '@lingui/core/macro'
import {
  type Action,
  cameHome,
  type Earn,
  goesIn,
  look,
  moved,
  needsLastLook,
  whyFailed,
} from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { ON_ITS_WAY } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { useOnline } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useWhole } from '../amount/rows.tsx'
import { useHide, useMoney, useNow, useSaved } from '../bindings.tsx'
import { useShows } from '../frame.tsx'
import { End, useTook } from '../market/after.tsx'
import { brief, Logo } from '../pieces.tsx'
import { recordOf } from '../pieces-more.tsx'
import { usdOf } from '../rounds/slips.ts'
import { useTap } from '../swap/going.tsx'
import { namesOf } from './names.ts'
import { fixEarn, whyEarn } from './says.ts'
import type { Said } from './trays.tsx'
import { WayLogo } from './way-logo.tsx'

/** How far the ring is after each step. */
const [CHECKS, SENDS] = [0.45, 0.85]
const XLM = 'native'
const many = (units: bigint) => ltr(`${brief(fromUnits(units))}\u00a0XLM`)

export interface AfterOf {
  a: Action
  what: Earn
  /** What was slid for. Missing after the page was opened again. */
  said: Said
  /** What they owe now, in dollars, once Stellar has said so. */
  owed: number | undefined
  onAgain: () => void
  onDone: () => void
  onClose: (() => void) | undefined
}

export function After({ a, what: w, said, owed, onAgain, onDone, onClose }: AfterOf) {
  const online = useOnline()
  const { money } = useMoney()
  const { network } = useSaved()
  const hide = useHide()
  const now = useNow(500)
  useShows(a.id)
  const over = a.state === 'done'
  useTap(over)
  const took = useTook(a, over)
  const says = useWords(w, said, over ? a.end?.got : undefined, owed)
  const lends = w.does === 'lend' || w.does === 'take-out'
  const logo = lends && said.way ? <WayLogo id={said.way} /> : <Logo id={w.coin.id} code={w.coin.code} />

  if (a.state === 'failed') {
    const why = whyFailed(a)
    const no = a.no ?? { code: why }
    return (
      <End
        logo={logo}
        title={needsLastLook(a) ? ON_ITS_WAY.unsent.title : t`Didn’t go through`}
        says={[
          `${whyEarn(no)}.`,
          needsLastLook(a) ? t`Your money hasn’t moved.` : t`Your money didn’t move.`,
          a.no && fixEarn(a.no),
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="or-two">
          <Button quiet onClick={onDone}>{t`Not now`}</Button>
          <Button onClick={onAgain}>{t`Try again`}</Button>
        </div>
      </End>
    )
  }
  if (over)
    return (
      <End
        logo={logo}
        good
        title={says.done}
        says={says.after ? (took ? t`${says.after}, in ${took} seconds` : says.after) : (says.alone ?? '')}
      >
        <dl className="or-lines">
          {w.does === 'lend' && said.year !== undefined && said.year > 0 && (
            <Line name={t`In a year`}>{t`about ${ltr(`+${money(said.year)}`)}`}</Line>
          )}
          {!!said.ends && !said.all && (
            <Line name={network === 'mainnet' ? t`Ends if Lumens falls to` : t`Ends at`}>{said.ends}</Line>
          )}
          {w.does === 'borrow' && !!w.down && (
            <Line name={t`Behind your loan`}>
              {said.more ? t`${hide(many(BigInt(w.down.amount)))} more` : hide(many(BigInt(w.down.amount)))}
            </Line>
          )}
          {a.end?.hash && (
            <Line name={t`Public record`}>
              <a href={recordOf(a.network, a.end.hash)} target="_blank" rel="noreferrer">
                {t`See it on Stellar`}
              </a>
            </Line>
          )}
        </dl>
        <Button onClick={onDone}>{t`Done`}</Button>
      </End>
    )
  const seen = look(a, now, online)
  const waits = seen !== 'slow' && ['offline', 'unsent', 'still'].includes(seen)
  return (
    <End
      logo={logo}
      done={a.sent ? SENDS : CHECKS}
      title={waits ? ON_ITS_WAY[seen].title : says.goes}
      says={waits ? (ON_ITS_WAY[seen].note ?? '') : says.about}
      onClose={onClose}
    >
      {seen === 'slow' && <p className="or-step">{t`Taking longer than usual`}</p>}
    </End>
  )
}
const Line = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
)

interface Words {
  goes: string
  about: string
  done: string
  /** Said with the seconds it took. */
  after?: string | undefined
  alone?: string
}
function useWords(w: Earn, said: Said, got: string | undefined, owed: number | undefined): Words {
  const { network } = useSaved()
  const { money } = useMoney()
  const whole = useWhole()
  const hide = useHide()
  const units = moved(w, got)
  /** What was slid for. Afterwards it's what Stellar says moved, where nobody could know it before. */
  const much =
    w.coin.id === XLM && said.usd === undefined
      ? many(units)
      : whole(said.usd !== undefined && !(got && !goesIn(w.does)) ? said.usd : (said.usd ?? usdOf(units)))
  const way = said.way ?? (w.vault || (w.coin.id === XLM ? 'blend-xlm' : 'blend'))
  const { at, name } = namesOf(way, network)
  const back = w.home ? cameHome(w, XLM) : 0n
  switch (w.does) {
    case 'lend':
      return {
        ...{ goes: t`Putting in ${much}`, about: at },
        ...{ done: t`You put in ${much}`, after: at.charAt(0).toUpperCase() + at.slice(1) },
      }
    case 'take-out':
      return {
        ...{ goes: t`Taking out ${much}`, about: t`of ${name}` },
        ...{ done: t`You took out ${much}`, after: t`It’s in your wallet` },
      }
    case 'borrow':
      return {
        ...{ goes: t`Borrowing ${much}`, about: at },
        ...{ done: t`You borrowed ${much}`, after: t`It’s in your wallet` },
      }
    case 'pay-back':
      return {
        ...{ goes: t`Paying back ${much}`, about: at },
        done: w.all ? t`Your loan is paid: ${much}` : t`You paid back ${much}`,
        alone:
          back > 0n
            ? t`${hide(many(back))} are in your wallet again`
            : w.all
              ? t`You owe nothing now`
              : owed === undefined
                ? t`You owe less now`
                : owed < 0.005
                  ? t`You still owe less than ${money(0.01)}`
                  : t`You still owe ${hide(money(owed))}`,
      }
    case 'put-down':
      return {
        ...{ goes: t`Adding ${much}`, about: t`to your loan` },
        ...{ done: t`You added ${much}`, after: t`To your loan` },
      }
    case 'take-back':
      return {
        ...{ goes: t`Taking back ${much}`, about: at },
        ...{ done: t`You took back ${much}`, after: t`It’s in your wallet` },
      }
    default:
      return {
        ...{ goes: t`Collecting ${ltr(`${brief(fromUnits(units))}\u00a0${w.coin.code}`)}`, about: at },
        ...{ done: t`You collected ${ltr(`${brief(fromUnits(units))}\u00a0${w.coin.code}`)}` },
        after: t`It’s in your wallet`,
      }
  }
}

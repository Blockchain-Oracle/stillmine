/** What can be done with it, always in reach: at the bottom of a phone, and beside the graph on a computer. */
import { t } from '@lingui/core/macro'
import type { Alert } from '@stillmine/core/alerts'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import type { ReactNode, RefObject } from 'react'
import { Bell } from '../../icons/bold.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHide, useMoney, useStranger } from '../bindings.tsx'
import { brief } from '../pieces.tsx'
import { goesDark } from '../scene.tsx'
import { StrangerFoot } from '../stranger.tsx'
import type { Aiming } from './aim.ts'
import { AlertTray } from './alert.tsx'
import type { Subject } from './subject.ts'
import { Trade, type Way } from './trade.tsx'

export interface FootOf {
  of: Subject
  name: string
  code: string
  /** Dollars. */
  worth: number
  /** What a phone's foot is grown into. */
  trade: Way | undefined
  /** Which side stands beside the graph. */
  way: Way
  made: string | undefined
  holds: RefObject<boolean>
  /** Without a wallet on this network. */
  visits: boolean
  onTrade: (way: Way) => void
  onWay: (way: Way) => void
  onMade: (id?: string) => void
  onShut: () => void
  onMine: () => void
  onReal?: (() => void) | undefined
  aim: Aiming
  /** They're choosing a price to be told at: a new one, or one they have already. */
  alert: { edit?: Alert | undefined } | undefined
  /** Missing where nobody can say what it costs. */
  onAlert: (() => void) | undefined
}

/** What they have of it. A press says more: what's on its way, what's lent, and what happened with it. */
function Has({ of: { mine, priced }, code, worth, onMine }: FootOf) {
  const { money } = useMoney()
  const hide = useHide()
  if (!mine) return null
  const units = hide(ltr(`${brief(fromUnits(mine.units))} ${code}`))
  return (
    <button type="button" className="cp-has" onClick={onMine}>
      <b>{priced ? hide(money(worth)) : units}</b>
      {priced && <small>{units}</small>}
    </button>
  )
}

function Does(p: FootOf) {
  const { here, elsewhere, mine } = p.of
  const { wallet } = useAroundWallet()
  if (useStranger()) return <StrangerFoot />
  if (here)
    return (
      <>
        {!!mine?.free && <Button quiet onClick={() => p.onTrade('sell')}>{t`Sell`}</Button>}
        <Button onClick={() => p.onTrade('buy')}>{mine?.free ? t`Buy` : t`Buy ${p.code}`}</Button>
      </>
    )
  if (elsewhere)
    return (
      <>
        <span className="cp-not">{t`Not on Testnet`}</span>
        <Button onClick={() => [goesDark(), void wallet.turn('mainnet')]}>{t`Switch to Mainnet`}</Button>
      </>
    )
  return (
    p.onAlert && (
      <Button onClick={p.onAlert}>
        <Bell size={20} />
        {t`Set an alert`}
      </Button>
    )
  )
}

const tradeOf = (p: FootOf, coin: string) => ({
  ...{ of: p.of, name: p.name, coin, made: p.made, holds: p.holds },
  ...{ onWay: p.onWay, onMade: p.onMade, onReal: p.onReal, onAlert: p.onAlert },
})
const alertOf = (p: FootOf) => ({
  ...{ coin: p.of.it.id, name: p.name, usd: p.of.it.usd, aim: p.aim, edit: p.alert?.edit },
  onShut: p.onShut,
})

export function Foot({ box, ...p }: FootOf & { box: RefObject<HTMLElement | null> }) {
  const { here, mine } = p.of
  const grown = p.alert || (p.trade && here)
  return (
    <footer ref={box} className="cp-foot" data-tray={grown ? '' : undefined}>
      {p.alert ? (
        <AlertTray {...alertOf(p)} />
      ) : grown && here && p.trade ? (
        <Trade {...tradeOf(p, here)} way={p.trade} onClose={p.onShut} />
      ) : (
        <>
          {mine && mine.units > 0n && <Has {...p} />}
          <Does {...p} />
        </>
      )}
    </footer>
  )
}

export function Side({ children, ...p }: FootOf & { children?: ReactNode }) {
  const { here, elsewhere, mine } = p.of
  const stranger = useStranger()
  return (
    <aside className="cp-side">
      <div className="cp-card">
        {p.alert ? (
          <AlertTray {...alertOf(p)} stands />
        ) : here && !p.visits ? (
          <Trade {...tradeOf(p, here)} way={p.way} />
        ) : (
          <>
            {!here && !elsewhere && !stranger && <h3 className="cp-when">{t`Know when it moves`}</h3>}
            <div className="cp-does">
              <Does {...p} />
            </div>
          </>
        )}
      </div>
      {mine && mine.units > 0n && (
        <div className="cp-card">
          <small>{t`You have`}</small>
          <Has {...p} />
        </div>
      )}
      {children}
    </aside>
  )
}

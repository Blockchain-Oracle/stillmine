/** What can be done with it, always in reach: at the bottom of a phone, and beside the graph on a computer. */
import { t } from '@lingui/core/macro'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import type { ReactNode, RefObject } from 'react'
import { Star, Starred } from '../../icons/bold-market.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHide, useMoney, useStars } from '../bindings.tsx'
import { brief } from '../pieces.tsx'
import { goesDark } from '../scene.tsx'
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
  const { it, here, elsewhere, mine } = p.of
  const { wallet } = useAroundWallet()
  const [stars, press] = useStars()
  const starred = stars.includes(it.id)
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
    <Button quiet={starred} onClick={() => press(it.id)}>
      {starred ? <Starred size={20} /> : <Star size={20} />}
      {starred ? t`On your watchlist` : t`Add to watchlist`}
    </Button>
  )
}

const tradeOf = (p: FootOf, coin: string) => ({
  ...{ of: p.of, name: p.name, coin, made: p.made, holds: p.holds },
  ...{ onWay: p.onWay, onMade: p.onMade, onReal: p.onReal },
})

export function Foot({ box, ...p }: FootOf & { box: RefObject<HTMLElement | null> }) {
  const { here, mine } = p.of
  const grown = p.trade && here
  return (
    <footer ref={box} className="cp-foot" data-tray={grown ? '' : undefined}>
      {grown && p.trade ? (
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
  const { here, mine } = p.of
  return (
    <aside className="cp-side">
      <div className="cp-card">
        {here && !p.visits ? (
          <Trade {...tradeOf(p, here)} way={p.way} />
        ) : (
          <div className="cp-does">
            <Does {...p} />
          </div>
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

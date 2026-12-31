/**
 * Doing the same as somebody else, once. On a phone the foot grows into it, and on a computer it stands under the graph.
 * There's no way to when theirs is over, and it's never offered for a sale or a round.
 */
import { t } from '@lingui/core/macro'
import type { Copy } from '@stillmine/core/prefs'
import { marketsFor, openAt } from '@stillmine/core/trade/sums'
import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { useOnline } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useWhole } from '../amount/rows.tsx'
import {
  useAroundWallet,
  useHide,
  useMoney,
  useSaved,
  useStranger,
  useVisits,
  useWallet,
} from '../bindings.tsx'
import { useOpen } from '../frame.tsx'
import type { Pull } from '../market/drawing.ts'
import type { Subject } from '../market/subject.ts'
import type { Theirs } from '../market/theirs.tsx'
import { Trade, type Way } from '../market/trade.tsx'
import { note } from '../note.tsx'
import type { Said } from '../perps/add.tsx'
import { After } from '../perps/after.tsx'
import { perpAt, perpOf } from '../perps/at.ts'
import { priceOf, usePricesNow } from '../perps/live.ts'
import { useTrades } from '../perps/mine.ts'
import { OpenTray } from '../perps/open.tsx'
import type { Pen } from '../perps/pins.ts'
import { NAME } from '../perps/words.ts'
import { goesOn } from '../rounds/bet.tsx'
import { goesDark } from '../scene.tsx'
import { StrangerFoot } from '../stranger.tsx'
import type { Copied } from './one.tsx'
import { calledOf } from './words.tsx'
import '../swap/swap.css'
import '../market/graph.css'
import '../market/trade.css'
import '../perps/perps.css'

/** Most times somebody is brought into by pressing Copy. More is on the coin's own page. */
const MOST = 3
/** So many of them are remembered. */
const KEPT = 50

export function useCopy({
  of: x,
  subject,
  mine,
  its,
  pane,
}: {
  of: Copied
  subject: Subject
  mine: boolean
  /** They've done it already. */
  its: Copy | undefined
  pane: boolean
}): {
  foot: ReactNode
  /** What always stands under the graph on a computer. */
  stands: ReactNode
  grown: boolean
  box: RefObject<HTMLElement | null>
  onShut: (() => void) | undefined
  /** Theirs is over, and this one's isn't. */
  kept: boolean
} {
  const { wallet, server } = useAroundWallet()
  const client = useQueryClient()
  const { network } = useSaved()
  const { actions } = useWallet()
  const visits = useVisits()
  const stranger = useStranger()
  const open = useOpen()
  const { money } = useMoney()
  const hide = useHide()
  const box = useRef<HTMLElement>(null)
  const holds = useRef(false)
  const [way, setWay] = useState<Way>()
  const [made, setMade] = useState<{ id: string; said: Said }>()
  const { it, here, elsewhere, mine: has } = subject
  const perp = x.kind === 'perp' ? perpOf(network, it) : undefined
  const trades = useTrades(!!perp && !visits)
  const kept = !!its && x.over && (perp ? !!trades.data?.open.some((o) => o.on === perp) : !!has?.free)
  const may = !mine && !x.over && x.kind !== 'round' && !!x.from
  const theirs: Theirs | undefined = x.from ? { name: calledOf(x.who, x.name), from: x.from } : undefined

  // Written down once Stellar has it, and never before.
  const landed = actions.find((a) => a.id === made?.id && a.state === 'done')
  const hash = landed?.end?.hash
  const told = useRef<string>(undefined)
  useEffect(() => {
    if (!hash || told.current === hash || way === 'sell') return
    told.current = hash
    const one: Copy = { network, person: x.who, trade: x.id, put: x.put, from: x.from ?? 0, at: Date.now() }
    void wallet.prefer((p) => ({
      copies: [...(p.copies ?? []).filter((c) => c.trade !== x.id || c.person !== x.who), one].slice(-KEPT),
    }))
    if (x.trade)
      void server.people
        .copied(network, { person: x.who, trade: x.id, hash })
        .then(() => client.invalidateQueries({ queryKey: ['social', network, 'person', x.who] }))
        .catch(() => undefined)
  }, [hash, way, network, server, wallet, client, x])

  const shut = () => {
    if (holds.current) return note(t`Keep this page open until it’s done`)
    if (goesOn(actions, made?.id)) note(t`It goes on. We’ll tell you`)
    setWay(undefined)
    setMade(undefined)
  }
  const starts = (to: Way) => (visits ? open('/swap') : setWay(to))
  const tray = (to: Way, stands: boolean) =>
    perp ? (
      <CopyTrade
        {...{ x, theirs, holds, made, trades }}
        on={perp}
        listed={it.usd}
        onMade={(id, said) => setMade(id ? { id, said } : undefined)}
        onClose={stands ? undefined : shut}
      />
    ) : (
      here && (
        <Trade
          {...{ of: subject, name: it.name, coin: here, way: to, holds }}
          onWay={setWay}
          onClose={stands ? undefined : shut}
          made={made?.id}
          onMade={(id) => setMade(id ? { id, said: {} } : undefined)}
          onAlert={undefined}
          theirs={to === 'buy' ? theirs : undefined}
          follows={kept}
        />
      )
    )
  const there = perp ? marketsFor(network, perp).length > 0 : !!here
  const not = x.kind === 'perp' || elsewhere
  const asks = stranger ? (
    <StrangerFoot />
  ) : !there && not ? (
    <>
      <span className="cp-not">{t`Not on Testnet`}</span>
      <Button onClick={() => [goesDark(), void wallet.turn('mainnet')]}>{t`Switch to Mainnet`}</Button>
    </>
  ) : (
    <Button onClick={() => starts('buy')}>{its ? t`Copy again` : t`Copy`}</Button>
  )
  const worth = has ? (Number(has.units) / 1e7) * it.usd : 0
  const sells = kept && (
    <>
      <span className="cp-has">
        <b>{hide(perp ? t`Yours is open` : money(worth))}</b>
        <small>{perp ? t`Theirs is closed` : t`yours`}</small>
      </span>
      <Button onClick={() => (perp ? open(perpAt(perp)) : starts('sell'))}>
        {perp ? t`See yours` : t`Sell`}
      </Button>
    </>
  )
  const none = { foot: null, stands: null, grown: false, box, onShut: undefined, kept }
  if (!may && !kept && !way) return none
  if (pane)
    return {
      ...none,
      stands: (
        <div className="so-does">
          {kept && !way ? (
            <div className="cp-does">{sells}</div>
          ) : way === 'sell' ? (
            tray('sell', false)
          ) : there && !visits ? (
            tray('buy', true)
          ) : (
            <div className="cp-does">{asks}</div>
          )}
        </div>
      ),
      onShut: way ? shut : undefined,
    }
  return { ...none, foot: way ? tray(way, false) : kept ? sells : asks, grown: !!way, onShut: shut }
}

/** A long or a short like theirs. */
function CopyTrade({
  x,
  on,
  listed,
  theirs,
  holds,
  made,
  trades,
  onMade,
  onClose,
}: {
  x: Copied
  on: NonNullable<ReturnType<typeof perpOf>>
  listed: number
  theirs: Theirs | undefined
  holds: RefObject<boolean>
  made: { id: string; said: Said } | undefined
  trades: ReturnType<typeof useTrades>
  onMade: (id: string | undefined, said: Said) => void
  onClose: (() => void) | undefined
}) {
  const { network } = useSaved()
  const { actions } = useWallet()
  const open = useOpen()
  const { rate, price } = useMoney()
  const whole = useWhole()
  const online = useOnline()
  const now = priceOf(usePricesNow()?.[on], listed)
  const markets = marketsFor(network, on)
  const place = openAt(markets, on, trades.data)
  const fills = place?.by === 'zenex' && trades.data?.waiting?.some((w) => w.does !== 'close')
  const most = Math.min(MOST, place?.most ?? 1)
  const [times, setTimes] = useState(Math.max(1, Math.min(most, Math.round(x.times ?? 1))))
  const pulled = useRef<((p: Pull) => void) | undefined>(undefined)
  const pen: Pen = { rate, price, whole }
  const action = actions.find((a) => a.id === made?.id)
  const its = action?.what.kind === 'trade' ? action.what : undefined
  useEffect(() => {
    if (its) holds.current = false
  }, [its, holds])
  const done = () => [onMade(undefined, {}), onClose?.()]
  if (action && its)
    return (
      <After
        {...{ a: action, what: its, said: made?.said ?? {}, now, onClose, theirs }}
        open={trades.data?.open.find((o) => o.on === on && o.long === its.long)}
        onAgain={() => onMade(undefined, {})}
        onDone={done}
        onSee={() => open(perpAt(on))}
      />
    )
  if (!place || !online || fills)
    return (
      <p className="so-soft">
        {!online
          ? t`No connection`
          : fills
            ? t`${NAME.zenex} still has your last one. It’s on its page.`
            : t`No new trades right now. They open again later.`}
      </p>
    )
  return (
    <OpenTray
      {...{ on, by: place.by, most, now, times, holds, pen, pulled, onClose, theirs }}
      long={x.up}
      open={trades.data?.open ?? []}
      made={!!trades.data?.made}
      onLong={() => undefined}
      onTimes={setTimes}
      onUse={() => undefined}
      pins={undefined}
      rests={!!made}
      onMade={onMade}
    />
  )
}

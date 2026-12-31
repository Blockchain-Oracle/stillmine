/**
 * Earn, and Borrow behind the switch on top. Money growing in fine lines: a way is twelve of them, one for a month, and a
 * year of what was earned is a bar for each week. Everything is done at the foot of a phone, or in the card beside it.
 */
import { t } from '@lingui/core/macro'
import { LEND, USDC } from '@stillmine/core/config'
import { BESIDE, type WayId } from '@stillmine/core/earn/ways'
import type { Earn } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { holdings } from '@stillmine/core/read/holdings'
import { clock } from '@stillmine/core/read/view'
import { ltr, percent } from '@stillmine/core/say'
import { WouldFail } from '@stillmine/core/wallet'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround, useOnline } from '../../data.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { Globe } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useWhole } from '../amount/rows.tsx'
import {
  useAroundWallet,
  useHide,
  useHome,
  useMoney,
  useSaved,
  useStranger,
  useVisits,
  useWallet,
} from '../bindings.tsx'
import { Face } from '../face.tsx'
import { keeps, Top, useKept, useOpen, useReadTo, useWhileHere, useWide } from '../frame.tsx'
import { usePinning } from '../market/aim.ts'
import { useMoves } from '../over-time.ts'
import { approving } from '../pay/explain.ts'
import { brief, codeOf, Logo, Unread } from '../pieces.tsx'
import { Wrong } from '../pieces-more.tsx'
import { usdOf } from '../rounds/slips.ts'
import { StrangerFoot } from '../stranger.tsx'
import { useBorrowing } from './borrowing.ts'
import { Columns, type Pick } from './columns.tsx'
import { Earned } from './earned.tsx'
import { Facts } from './facts.tsx'
import { useRewards } from './loan.ts'
import { Loaned } from './loaned.tsx'
import { namesOf } from './names.ts'
import { ELSEWHERE, inThere, NOTHING, type Place, usePlaces } from './places.ts'
import { fixEarn, whyEarn } from './says.ts'
import type { Task } from './trays.tsx'
import { Two } from './trays.tsx'
import { useTrays } from './trays-open.tsx'
import { Sum } from './turning.tsx'
import { WayLogo } from './way-logo.tsx'
import { yearOf } from './year.ts'
import '../swap/swap.css'
import '../market/page.css'
import '../market/trade.css'
import '../perps/perps.css'
import './places.css'

type Half = 'earn' | 'borrow'
type Money = 'usd' | 'xlm'
/** What brought them here: from Home's warning, from search, from a message, or from a swap that lacks what's lent. */
interface Came {
  half?: Half
  task?: Task
  way?: WayId
  made?: string
}
/** What it could bring somebody who has nothing yet, in dollars. */
const SAMPLES = [100, 1_000, 10_000] as const

export function EarnPage({ top }: { top: ReactNode }) {
  const { network, owner, guard } = useSaved()
  const { online, now } = useAround()
  const { actions } = useWallet()
  const visits = useVisits()
  const stranger = useStranger()
  const { money } = useMoney()
  const whole = useWhole()
  const hide = useHide()
  const wide = useWide()
  const open = useOpen()
  const page = useReadTo()
  const foot = useRef<HTMLElement>(null)
  const { data: home } = useHome()
  const [came] = useState(() => keeps() as Came)
  const [half, setHalf] = useKept<Half>('half', 'earn')
  const { places, known, mine, at, silent, busy: reading, again } = usePlaces()
  const b = useBorrowing()

  /* ---- What they have, and what lies still ---- */
  const theirs = inThere(places)
  const has = home ? holdings(home, actions) : []
  const free = (id: string) => usdOf(has.find((h) => h.id === id)?.free ?? 0n)
  const dollars = [...new Set([USDC[network], places.blend.coin, places.pot.coin])]
  const still: Record<Money, number> = {
    usd: dollars.reduce((sum, id) => sum + free(id), 0),
    xlm: free('native') * (b.usd ?? 0),
  }
  const lies = still.usd + still.xlm
  /** There's nothing to put in anywhere: then it's shown with a round sum. */
  const empty = !visits && !!home && lies < 1 && !theirs.length
  const looks = stranger || visits || empty
  const [sample, setSample] = useState<number>(1_000)
  const [of, setOf] = useKept<Money | ''>('of', '')
  const coin: Money = of || (still.usd < 1 && still.xlm >= 1 ? 'xlm' : 'usd')
  const [picks, setPicks] = useState<Partial<Record<Money, Pick>>>(came.way ? { [coin]: came.way } : {})
  // One whose rate nobody could read isn't here, and the others stand.
  const ways = BESIDE[coin === 'usd' ? 'dollars' : 'lumens'].filter(
    (id) => !known || places[id].rate !== undefined,
  )
  // Never the one that brings the most: the one that keeps it in their own name, or the one that brings anything.
  const own: WayId = coin === 'usd' ? 'blend' : network === 'mainnet' ? 'gami-xlm' : 'blend-xlm'
  const pick: Pick = picks[coin] ?? ((ways as WayId[]).includes(own) ? own : (ways[0] ?? 'now'))
  const place = pick === 'now' ? undefined : places[pick]

  /* ---- What they do ---- */
  /** The one a tray is about, which isn't always the one that's picked. */
  const [about, setAbout] = useState<WayId | undefined>(came.way)
  const inTray = places[about ?? (place ? place.id : 'blend')]
  const rests: Task | undefined =
    half === 'borrow'
      ? b.loan.owed > 0n
        ? 'back'
        : 'borrow'
      : place && (place.how === 'pool' || place.how === 'vault') && (place.rate ?? 0) > NOTHING
        ? 'in'
        : undefined
  const trays = useTrays({
    ...{ page, foot, b, rests },
    place: inTray,
    first: came.task,
    made: came.made,
  })
  const pins = usePinning()
  const task = (to: Task, p?: Place) => {
    setAbout(p?.id)
    trays.change(to)
  }
  // A drawer over this page can send them here too, and then the page is already open.
  const asked = useHistoryState() as (Came & { asks?: number }) | null
  const last = useRef(asked?.asks)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each time they were sent
  useEffect(() => {
    if (!asked?.asks || asked.asks === last.current) return
    last.current = asked.asks
    if (asked.half) setHalf(asked.half)
    if (asked.way) setAbout(asked.way)
    if (asked.task) trays.change(asked.task)
    if (asked.made) trays.follow(asked.made)
  }, [asked?.asks])
  const choose = (to: Pick) => {
    setPicks({ ...picks, [coin]: to })
    setAbout(undefined)
  }
  const turn = (to: Half) => {
    trays.shut()
    setHalf(to)
  }
  const toWay = (p: Place) => open(`/way/${p.id}`)
  const add = () => open('/add')

  /* ---- The year ---- */
  const moves = useMoves(home)
  const minute = Math.floor(now / 60_000) * 60_000
  // biome-ignore lint/correctness/useExhaustiveDependencies: `theirs` is a new list each time, and says the same
  const year = useMemo(
    () => (guard && theirs.length ? yearOf(theirs, moves.data, guard, minute) : undefined),
    [guard, places, moves.data, minute],
  )
  const read = (b.pool?.at ?? 0) * 1_000

  /* ---- Earn's half ---- */
  const typed = trays.typed || undefined
  // With none of that money, the other pays: the tray changes it on the way in.
  const some = still[coin] >= 1
  const base = typed ?? (looks ? sample : some ? still[coin] : lies)
  const shown = ways.map((id) => places[id])
  const best = Math.max(0.001, ...shown.map((p) => p.rate ?? 0))
  const rate = place?.rate
  const brings = pick === 'now' ? 0 : rate === undefined ? undefined : base * Math.max(0, rate)
  const about2 = whole(base >= 100 ? Math.round(base) : Math.round(base * 100) / 100)
  const sums = (n: number) => (n >= 100 ? whole(Math.round(n)) : money(n))
  const cap = looks
    ? t`${about2} could bring`
    : coin === 'usd' || !some
      ? t`Your ${hide(money(base))} could bring`
      : t`Your ${hide(money(base))} of Lumens could bring`
  const columns = (
    <>
      <div className="ea-pills">
        {looks
          ? SAMPLES.map((n) => (
              <button key={n} type="button" aria-pressed={sample === n} onClick={() => setSample(n)}>
                {whole(n)}
              </button>
            ))
          : (['usd', 'xlm'] as const).map((is) => (
              <button
                key={is}
                type="button"
                aria-pressed={coin === is}
                onClick={() => [setOf(is), setAbout(undefined)]}
              >
                <Logo id={is === 'usd' ? USDC[network] : 'native'} code={is === 'usd' ? 'USDC' : 'XLM'} />
                {is === 'usd' ? t`Dollars` : t`Lumens`}
                {theirs.length > 0 && <span>{hide(money(still[is]))}</span>}
              </button>
            ))}
        {looks && (
          <button
            type="button"
            className="ea-turns"
            aria-label={coin === 'usd' ? t`Show it for Lumens` : t`Show it for dollars`}
            onClick={() => setOf(coin === 'usd' ? 'xlm' : 'usd')}
          >
            <Logo id={coin === 'usd' ? USDC[network] : 'native'} code={coin === 'usd' ? 'USDC' : 'XLM'} />
            {coin === 'usd' ? t`Dollars` : t`Lumens`}
          </button>
        )}
      </div>
      <Columns
        of={ways}
        {...{ places, best, base }}
        now={pick}
        waits={!known}
        me={
          stranger || visits ? (
            <Logo id={coin === 'usd' ? USDC[network] : 'native'} code={coin === 'usd' ? 'USDC' : 'XLM'} />
          ) : (
            <span className="ea-me">
              <Face of={owner} size={38} />
            </span>
          )
        }
        stays={trays.does !== 'out' && !trays.busy}
        onPick={choose}
      />
      {place ? (
        <Facts
          place={place}
          empty={empty}
          acts={!wide}
          onOpen={() => toWay(place)}
          onIn={() => (place.how === 'coin' ? open(`/coin/${place.way.holds}`) : task('in', place))}
          onAdd={add}
        />
      ) : (
        <div className="ea-pick">
          <p className="ea-nil">{t`It’s safe here, and it doesn’t grow.`}</p>
        </div>
      )}
    </>
  )
  const elsewhere = ELSEWHERE.map((id) => places[id]).filter((p) => p.rate !== undefined)
  const { pot } = places
  const earn = (
    <>
      {theirs.length > 0 ? (
        <>
          <Earned
            {...{ theirs, year, now }}
            read={read || now}
            acts={!wide}
            stays={trays.does === 'out' && !trays.busy}
            onOpen={toWay}
            onTask={(to, p) => (p.how === 'coin' ? open(`/coin/${p.way.holds}`) : task(to, p))}
          />
          <Extra />
          <section className="ea-still">
            <h2>{t`${hide(money(lies))} lies still`}</h2>
            {columns}
          </section>
        </>
      ) : (
        <>
          <section className="ea-could">
            <p className="ea-cap">{cap}</p>
            <Sum
              quiet={pick === 'now'}
              says={brings === undefined ? '—' : brings ? hide(ltr(`+${sums(brings)}`)) : hide(whole(0))}
            />
            <p className="ea-say">
              {pick === 'now'
                ? t`a year, while it lies still`
                : rate === undefined
                  ? ' '
                  : t`a year ${namesOf(pick, network).at}, if ${ltr(percent(Math.max(0, rate)))} stays`}
            </p>
            {columns}
          </section>
          <Extra />
        </>
      )}
      {coin === 'usd' && elsewhere.length > 0 && (
        <section className="ea-others">
          <h2>{t`In other money`}</h2>
          <p>{t`These also rise and fall with that money.`}</p>
          {elsewhere.map((p) => (
            <Other key={p.id} place={p} onOpen={() => toWay(p)} />
          ))}
        </section>
      )}
      {coin === 'usd' && (pot.rate !== undefined || pot.how === 'vault') && (
        <section className="ea-others">
          <h2>{t`You can lose in this one`}</h2>
          <Other place={pot} onOpen={() => toWay(pot)} />
        </section>
      )}
    </>
  )
  const quiet = silent && !b.pool && !visits
  const old = !online && at > 0
  const chosen = useMemo(
    () => (trays.chosen === undefined ? undefined : { at: trays.chosen, pulls: trays.does === 'borrow' }),
    [trays.chosen, trays.does],
  )
  return (
    <main
      ref={page}
      className="sc cp ea"
      data-half={half}
      data-tray={trays.tray || undefined}
      aria-busy={!known || undefined}
    >
      <Top>{top}</Top>
      <div className="cp-both">
        <div className="cp-main">
          <div className="ea-halves">
            <Two
              now={half}
              of={[
                ['earn', t`Earn`],
                ['borrow', t({ message: 'Borrow', context: 'The half of the page' })],
              ]}
              off={false}
              onPick={turn}
            />
          </div>
          {old && <p className="ea-old">{t`No connection. Rates from ${clock(at, now)}`}.</p>}
          {quiet ? (
            <Unread online={online} busy={reading} onAgain={again} />
          ) : half === 'earn' ? (
            <div key="earn" className="ea-half">
              {(mine || visits || stranger || !guard) && (known || home) ? earn : <Reading />}
            </div>
          ) : (
            <div key="borrow" className="ea-half" data-second="">
              <Loaned
                of={b}
                read={read || now}
                acts={!wide}
                {...{ chosen, pins }}
                onStep={trays.setStep}
                onTask={(to) => task(to)}
                onAdd={add}
              />
            </div>
          )}
          <button type="button" className="ea-row ea-sites" onClick={() => open('/sites')}>
            <i>
              <Globe size={20} />
            </i>
            <span>
              <b>{t`Use another Stellar site`}</b>
              <small>{t`With this same address`}</small>
            </span>
            <Onward size={18} />
          </button>
          <p className="ea-foot">
            {network === 'testnet'
              ? half === 'earn'
                ? t`You’re on Testnet. What works here has its own rates, and the others are Mainnet’s.`
                : b.price === undefined
                  ? t`You’re on Testnet.`
                  : t`You’re on Testnet. Blend’s pool here keeps Lumens at ${money(b.price)}, and a loan ends by that.`
              : t`Rates change all the time. What you see is today’s.`}
          </p>
        </div>
        {wide && (
          <aside className="cp-side">
            <div className="cp-card">
              {stranger || visits ? (
                <StrangerFoot />
              ) : (
                (trays.form ??
                (place && place.rate !== undefined && place.rate > NOTHING ? (
                  <Facts
                    place={place}
                    empty={empty}
                    onOpen={() => toWay(place)}
                    onIn={() => open(`/coin/${place.way.holds}`)}
                    onAdd={add}
                  />
                ) : (
                  <p className="ea-nil">{t`Pick a way, and choose here how much goes in.`}</p>
                )))
              )}
            </div>
          </aside>
        )}
      </div>
      {!wide && (
        <footer
          ref={foot}
          className="cp-foot"
          data-tray={trays.tray || trays.leaves || undefined}
          data-leaves={trays.leaves || undefined}
        >
          {trays.form}
        </footer>
      )}
    </main>
  )
}

function Other({ place: p, onOpen }: { place: Place; onOpen: () => void }) {
  const { network } = useSaved()
  const names = namesOf(p.id, network)
  const loses = (p.rate ?? 0) < 0
  return (
    <button type="button" className="ea-row" onClick={onOpen}>
      <WayLogo id={p.id} />
      <span>
        <b>{names.name}</b>
        <small>{p.id === 'pot' ? t`You earn when traders lose` : names.does}</small>
      </span>
      {p.rate !== undefined && (
        <b className="ea-much" data-tone={loses ? 'out' : undefined}>
          {ltr(percent(p.rate).replace('-', '−'))}
        </b>
      )}
      <Onward size={18} />
    </button>
  )
}

/** The room of what isn't read yet, so nothing moves when it is. */
const Reading = () => (
  <section className="ea-could">
    <span role="status" className="sr-only">{t`Reading what it brings`}</span>
    <span className="ghost" style={{ width: 168, height: 16 }} />
    <span className="ghost" style={{ width: 210, height: 44 }} />
    <span className="ghost" style={{ width: 190, height: 14 }} />
  </section>
)

/** What the pool pays on top. Collecting it is one press, unless they never had that coin. */
function Extra() {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  const online = useOnline()
  const { data: home } = useHome()
  const { ids, units } = useRewards()
  const open = useOpen()
  const here = useWhileHere()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const { reward } = LEND[network]
  if (!units || !home) return null
  const collect = async () => {
    // A coin this wallet has never held is said first, in the drawer.
    if (!home.coins.some((c) => c.id === reward)) return open('/earn/collect')
    const page = here()
    setBusy(true)
    setProblem(undefined)
    const coin = { id: reward, code: codeOf(reward) }
    const what: Earn = { kind: 'earn', does: 'collect', coin, amount: `${units}`, ids }
    try {
      const made = await wallet.pay(await wallet.prepare(what), page)
      if (!page.aborted) open(`/payment/${made}`)
    } catch (e) {
      if (!page.aborted)
        setProblem(e instanceof WouldFail ? `${whyEarn(e.reason)}. ${fixEarn(e.reason) ?? ''}` : approving(e))
    }
    setBusy(false)
  }
  return (
    <section className="ea-extra">
      <div>
        <Logo id={reward} code={codeOf(reward)} />
        <span>
          <b>{ltr(`${brief(fromUnits(units))}\u00a0${codeOf(reward)}`)}</b>
          <small>{t`The pool pays this on top`}</small>
        </span>
        <Button busy={busy} disabled={!online} onClick={() => void collect()}>{t`Collect`}</Button>
      </div>
      <Wrong>{problem}</Wrong>
    </section>
  )
}

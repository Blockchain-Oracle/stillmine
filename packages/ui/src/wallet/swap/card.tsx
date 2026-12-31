/**
 * Swap and Bridge are one card. A side in this wallet has the wallet's own colour, and a side on another network has that
 * network's. Which coin, the last look and the way there all open in the same drawer over it, so the card stays.
 */
import { t } from '@lingui/core/macro'
import { toCircle, toStellar, whole } from '@stillmine/core/across/circle'
import { OTHERS, type OtherId, SWAP, USDC } from '@stillmine/core/config'
import { ACROSS, placeAt } from '@stillmine/core/config/others'
import { type Out, openLike, type Swap } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { ltr, percent } from '@stillmine/core/say'
import { checkAmount } from '@stillmine/core/send/check'
import { atLeast, isFair } from '@stillmine/core/swap/check'
import { FIX, WHY } from '@stillmine/core/words'
import { sendProblem } from '@stillmine/core/words/more'
import { useQueryClient } from '@tanstack/react-query'
import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../../data.tsx'
import { Caret } from '../../icons/bold.tsx'
import { Purse, Turn } from '../../icons/bold-more.tsx'
import { AlertCircle } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { isWritten, useMost, useSwitched, useThere, type Written } from '../across/bringing.ts'
import { useFlow, writeFlow } from '../across/flow.ts'
import { inAbout, nearly } from '../across/says.ts'
import { useAroundWallet, useHide, useMoney, useSaved, useWallet } from '../bindings.tsx'
import { useCash } from '../cash.ts'
import { Digits } from '../digits.tsx'
import { earnOn, lentAt } from '../earn/at.ts'
import { useAlsoLent } from '../earn/loan.ts'
import { Top, useFor, useReadTo } from '../frame.tsx'
import { Keys } from '../pay/keys.tsx'
import { TypedInput, useKeys } from '../pay/typed.tsx'
import { brief, codeOf } from '../pieces.tsx'
import { Sheet, type Shown } from '../sheet.tsx'
import { Address, Line, Lines, many } from './deal.tsx'
import { readSwap, writeSwap } from './draft.ts'
import { Wallets, Where } from './elsewhere.tsx'
import { ComingIn, Going } from './going.tsx'
import { CoinButton, fit, Note } from './note.tsx'
import { Picker } from './picker.tsx'
import { useQuote } from './quote.ts'
import { BridgeIn, BridgeOut, HeldSwap, leaving, NewSwap } from './review.tsx'
import { costs, trying } from './says.ts'
import { ends, nameOf, pickSide, type Side, type Sides, turnSides, USUAL, useSides } from './sides.ts'
import './swap.css'

/** Our own keys only where the tabs under them leave the room. In pixels. */
const ROOM = 780
/** Parts of what they have, one press each. */
const PARTS = [25, 50, 75, 100] as const
/** Where a bridge starts, until they pick another one. */
const TURNS = 560

/** What they chose, as it stood when they went to look it over. Money that comes or goes doesn't change it then. */
type Deal = { sides: Sides } & (
  | { is: 'held'; what: Swap; of?: string }
  | { is: 'new'; what: Swap }
  | { is: 'out'; what: Out; of?: string }
  | { is: 'in'; f: Written; from: OtherId; by: string; units: bigint }
)

type View = 'give' | 'get' | 'wallets' | 'where'

export function Card({ top, step, on }: { top: ReactNode; step?: string; on?: string }) {
  const { wallet } = useAroundWallet()
  const { id, network, owner } = useSaved()
  const { actions } = useWallet()
  const { online } = useAround()
  const cache = useQueryClient()
  const [, go] = useLocation()
  const hide = useHide()
  const { money } = useMoney()
  const page = useReadTo()
  const keys = useKeys(ROOM)
  const dollar = USDC[network]
  const s = useSides()
  const { draft, home, list, give: swaps, into, units: parsed = 0n, of, sides } = s
  const { give, get } = sides
  /** What's open is kept with the page's own history, so Back closes it and stays here. */
  const view = useHistoryState<{ view?: View } | null>()?.view
  const setView = (to?: View) => {
    if (to) go('/swap', { state: { view: to }, replace: !!step || !!view })
    else if (view) window.history.back()
  }
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)

  /** Home has a button for it. The tab always opens as a swap, unless something is still written on it. */
  const bridges = useFor('bridge')
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the page opens
  useLayoutEffect(() => {
    const d = readSwap(id)
    if (f.asked && f.from)
      // Their phone threw this page away while they were in their wallet.
      writeSwap(id, { giveAt: f.from, intoAt: undefined, amount: f.amount })
    else if (bridges && !d.giveAt && !d.intoAt) writeSwap(id, { giveAt: USUAL, amount: '' })
    else if (!bridges && !d.amount && !step)
      writeSwap(id, { giveAt: undefined, intoAt: undefined, onto: undefined })
    if (f.asked && f.from && step !== 'check') go('/swap/check', { state: { over: true } })
  }, [])

  /* ---- Where the money is ---- */
  const from = give.at === 'stellar' ? undefined : give.at
  const there = get.at === 'stellar' ? undefined : get.at
  const crosses = !!from || !!there
  // The seventh place would stay behind.
  const units = crosses ? whole(parsed) : parsed
  const f = useFlow(id)
  const their = isWritten(f) ? f : undefined
  const by = from && their?.at[from]
  const far = useThere(their?.at ?? {})
  useSwitched(step === 'check' ? {} : f, id)
  const its = far.has.find((h) => h.id === from)
  const { fuel, stays, most, waits, dry } = useMost(from, its)
  const mine = list.find((h) => h.id === give.coin)
  const got = list.find((h) => h.id === get.coin)
  const free = from ? (waits ? 0n : toStellar(most)) : (mine?.free ?? 0n)
  /** What they can give, so it's the same number that Max writes. Nothing: that isn't known. */
  const has = from ? its && toStellar(its.units) : home && free

  const q = useQuote(sides, units, draft.to)
  const [a, b] = [codeOf(give.coin), codeOf(get.coin)]
  const least = q.gets === undefined ? undefined : crosses ? q.gets : atLeast(q.gets, draft.moves)

  /* ---- The amount, in the coin or in their own money ---- */
  const usd = home?.prices[give.coin]?.usd
  const cash = useCash({
    ...{ amount: draft.amount, usd, write: (amount) => writeSwap(id, { amount }) },
    ...(crosses && { keep: whole }),
  })
  const { typed, each, put } = cash
  /** Turned back with nothing typed since: it's what they wrote, and not that amount priced twice. */
  const last = useRef<{ was: string; now: string }>(undefined)
  const part = (n: number) => {
    const some = (free * BigInt(n)) / 100n
    put(some ? fromUnits(crosses ? whole(some) : some) : '')
  }
  const inMoney = (of: bigint, at?: number) =>
    at === undefined ? undefined : money(Number(fromUnits(of)) * at)

  /* ---- What's wrong, and what's next ---- */
  const problem = from
    ? undefined
    : mine
      ? checkAmount({ amount: units ? fromUnits(units) : draft.amount, coin: mine })
      : units
        ? 'too-much'
        : 'no-amount'
  const lent = useAlsoLent(from ? undefined : give.coin)
  const says = problem ? sendProblem(problem, a) : undefined
  const place = from ? OTHERS[from].name : there ? OTHERS[there].name : ''
  const circle = toCircle(units)
  const unread = !!by && far.silent.some((x) => x.id === from)
  const wrongThere =
    !from || !units
      ? undefined
      : its && circle > its.units
        ? t`You don’t have that much there.`
        : its && !waits && circle > most
          ? t`Leave ${nearly(toStellar(stays))} for the fee.`
          : circle < ACROSS.least
            ? t`Bring at least ${nearly(toStellar(ACROSS.least))}.`
            : undefined
  const none = !crosses && !!q.none
  const wrong = !online
    ? undefined
    : (problem === 'too-much' && lent) ||
      says?.text ||
      wrongThere ||
      (dry && t`You need a little ${fuel} on ${place} for its own fee.`) ||
      (unread && t`Couldn’t look on ${place}.`) ||
      (none && `${WHY['no-route']}. ${FIX['no-route']}`) ||
      (q.eaten && q.fee !== undefined && t`It costs ${nearly(q.fee)}. Send more.`) ||
      (q.failed && !q.sure && (crosses ? t`Couldn’t read what it costs.` : t`Couldn’t get a price.`)) ||
      (q.tells && t`You’d lose about ${percent(q.lost ?? 0, 0)} on this swap.`) ||
      undefined

  /** Dollars are going to another network, and there are none here. Another coin of theirs can become some first. */
  const bare = !!there && !!home && !free && !mine?.leaving
  const first = bare ? (s.spendable.find((h) => h.id === s.giveId) ?? s.spendable[0]) : undefined
  /** Before they type anything: why the card is as it is, when that isn't plain. */
  const hint = units
    ? undefined
    : there && home
      ? t`Only USDC goes to other networks.`
      : draft.onto && !crosses && get.coin === dollar
        ? t`Only USDC goes to other networks. Swap first, then it goes on to ${nameOf(draft.onto)}.`
        : undefined

  const code = { id: give.coin, code: a }
  const deal = ((): Deal | undefined => {
    if (!units || problem || wrongThere) return undefined
    if (from) return their && by ? { is: 'in', sides, f: their, from, by, units: circle } : undefined
    if (there)
      return draft.to && !q.eaten
        ? {
            ...{ is: 'out', sides, of: openLike(actions, 'out', draft.of)?.id },
            what: { kind: 'out', coin: code, amount: `${units}`, fee: '0', there, to: draft.to },
          }
        : undefined
    if (s.what) return { is: 'held', sides, what: s.what, of }
    return swaps && !into.held
      ? {
          ...{ is: 'new', sides },
          what: {
            ...{ kind: 'swap', coin: code, amount: `${units}`, into: { id: into.id, code: into.code } },
            ...{ gets: '0', least: '0', route: '', moves: draft.moves },
          },
        }
      : undefined
  })()

  /* ---- The drawer. What's asked and what follows have an address of their own, so Back closes them. ---- */
  const [chosen, choose] = useState<Deal>()
  if (step === 'check' && !chosen && deal && home) choose(deal)
  if (step !== 'check' && chosen) choose(undefined)
  const lost =
    (step === 'check' && !chosen && !deal && !!home && !f.asked) || (!!step && step !== 'check' && !on)
  useEffect(() => {
    if (lost) go('/swap', { replace: true })
  }, [lost, go])
  const shut = () => {
    setBusy(false)
    const was: { over?: boolean; from?: unknown; home?: boolean } | null = window.history.state
    if (was?.over || typeof was?.from === 'string') return window.history.back()
    go(was?.home ? '/' : '/swap', { replace: !was?.home })
  }
  const see = (to: string) => (one: string) => {
    setBusy(false)
    go(`/swap/${to}/${one}`, { replace: true, state: window.history.state })
    cash.inCoin()
    writeSwap(id, { amount: '', of: undefined })
  }

  // Tried out while they're still looking at the number, so the drawer opens ready.
  const ready =
    online && q.sure && !step && deal && deal.is !== 'in' && deal.is !== 'new'
      ? JSON.stringify([deal.what, deal.of])
      : ''
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ready` says everything about the deal
  useEffect(() => {
    if (!ready || !deal) return
    const who = { network, owner }
    const soon = setTimeout(() => {
      if (deal.is === 'held') void cache.prefetchQuery(trying(wallet, who, deal.what, deal.of))
      if (deal.is === 'out') void cache.prefetchQuery(leaving(wallet, who, deal.what, deal.of))
    }, 400)
    return () => clearTimeout(soon)
  }, [ready])

  /* ---- Changing places ---- */
  const notes = useRef<HTMLDivElement>(null)
  const turn = () => {
    const now = draft.amount
    let next = q.gets !== undefined && units ? fromUnits(q.gets) : now
    if (last.current?.now === now) next = last.current.was
    last.current = { was: now, now: next }
    cash.inCoin()
    turnSides(id, sides, next)
    // Dollars that would go to a network where their wallet is connected most likely go to that wallet.
    if (from && by && !draft.to) writeSwap(id, { to: by })
    move()
  }
  /** Each of them starts where the other one was, already in its own colour. */
  const move = () => {
    const box = notes.current
    const [up, down] = [...(box?.querySelectorAll<HTMLElement>('.sw-note') ?? [])]
    if (!box || !up || !down || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const far = down.offsetTop - up.offsetTop
    const easing = getComputedStyle(box).getPropertyValue('--spring') || 'ease-out'
    const how = { duration: TURNS, easing }
    box.dataset.turns = ''
    up.animate(
      [
        { translate: `0 ${far}px`, zIndex: 2 },
        { translate: '0 0', zIndex: 2 },
      ],
      how,
    ).onfinish = () => delete box.dataset.turns
    down.animate(
      [
        { translate: `0 ${-far}px`, scale: '0.95' },
        { scale: '0.95', offset: 0.35 },
        { translate: '0 0', scale: '1' },
      ],
      how,
    )
  }
  const pick = (which: 'give' | 'get', side: Side) => {
    setView(undefined)
    if (which === 'give' && side.coin !== give.coin) cash.inCoin()
    last.current = undefined
    pickSide(id, which, side, sides, dollar)
  }

  /* ---- The one button ---- */
  const nothing = !!home && !crosses && !s.spendable.length
  // Nothing there, or nothing there that pays the network's own fee, and dollars somewhere else that can move.
  const stuck = !its?.units || (dry && !its.fuel)
  const richer =
    from && by && far.ready && stuck ? far.rich.find((r) => r.id !== from && r.fuel > 0n) : undefined
  const [press, onPress, waiting]: [string, (() => void)?, boolean?] = !online
    ? [t`You’re offline`]
    : from && !by
      ? [t`Connect a wallet on ${place}`, () => setView('wallets')]
      : lent && (!free || problem === 'too-much')
        ? [t`Take it out`, () => go('/earn', { state: earnOn('take-out', lentAt(network, s.giveId)) })]
        : nothing
          ? [t`Add money`, () => go('/add', { state: { from: '/swap' } })]
          : from && unread
            ? [t`Look again`, () => far.silent.forEach((x) => void x.again()), far.asks]
            : richer
              ? [
                  t`Use ${nearly(toStellar(richer.units))} on ${OTHERS[richer.id].name}`,
                  () => pick('give', { coin: dollar, at: richer.id }),
                ]
              : from && far.ready && its && !its.units
                ? [t`No USDC in ${their?.their.name ?? ''}`]
                : first
                  ? [
                      t`Swap ${first.code} for USDC first`,
                      () => pick('give', { coin: first.id, at: 'stellar' }),
                    ]
                  : bare
                    ? [t`Add money`, () => go('/add', { state: { from: '/swap' } })]
                    : problem === 'on-its-way' && free
                      ? [t`Use ${ltr(`${brief(fromUnits(free))}\u00a0${a}`)}`, () => part(100)]
                      : says
                        ? [says.button]
                        : !units
                          ? [t`Enter an amount`]
                          : wrongThere
                            ? [circle < ACROSS.least ? t`Too little to bridge` : t`Not enough ${a}`]
                            : dry && its?.fuel === 0n
                              ? [t`Not enough ${fuel} on ${place}`]
                              : none
                                ? [t`Choose another coin`, () => setView('get')]
                                : q.eaten
                                  ? [t`Too little to bridge`]
                                  : q.failed && !q.sure
                                    ? [t`Try again`, q.again, q.asks]
                                    : there && !draft.to
                                      ? [t`Add an address on ${place}`, () => setView('where')]
                                      : [
                                          crosses ? t`Review bridge` : t`Review swap`,
                                          deal && q.gets !== undefined
                                            ? () => go('/swap/check', { state: { over: true } })
                                            : undefined,
                                        ]

  /* ---- What's in the drawer ---- */
  const at = actions.find((x) => x.id === on)
  const kind = { deal: { swap: t`Swap`, bridge: t`Bridge` } }.deal
  const shown = ((): Shown | undefined => {
    if (step === 'check' && chosen) {
      const how = { sides: chosen.sides, onBusy: setBusy, onBack: shut }
      return {
        ...{ name: chosen.is === 'in' || chosen.is === 'out' ? kind.bridge : kind.swap, view: 'deal' },
        children:
          chosen.is === 'held' ? (
            <HeldSwap {...how} what={chosen.what} of={chosen.of} onSee={see('on')} />
          ) : chosen.is === 'new' ? (
            <NewSwap {...how} what={chosen.what} onSee={see('on')} />
          ) : chosen.is === 'out' ? (
            <BridgeOut {...how} what={chosen.what} of={chosen.of} onSee={see('on')} />
          ) : (
            <BridgeIn
              {...how}
              f={their ?? chosen.f}
              {...{ from: chosen.from, by: chosen.by, units: chosen.units }}
              onSee={see('in')}
              onWallets={() => [setBusy(false), setView('wallets')]}
            />
          ),
      }
    }
    if (step === 'on' && on)
      return {
        ...{ name: at?.what.kind === 'out' ? kind.bridge : kind.swap, view: 'deal' },
        children: <Going key={on} id={on} onClose={shut} />,
      }
    if (step === 'in' && on)
      return {
        ...{ name: kind.bridge, view: 'deal' },
        children: (
          <ComingIn
            key={on}
            id={on}
            onClose={shut}
            onAgain={() => [writeSwap(id, { giveAt: draft.giveAt ?? USUAL, intoAt: undefined }), shut()]}
          />
        ),
      }
    if (view === 'give' || view === 'get')
      return {
        ...{ name: view === 'give' ? t`You give` : t`You get`, view, wide: true },
        children: (
          <Picker
            {...{ now: sides[view], of: list, gives: view === 'give', at: their?.at }}
            onPick={(side) => pick(view, side)}
          />
        ),
      }
    const other = from ?? there
    if (view === 'wallets' && other)
      return {
        ...{ name: t`Your wallet on ${nameOf(other)}`, view },
        ...(there && { onBack: () => setView('where') }),
        children: (
          <Wallets
            there={other}
            now={their && { their: their.their, by: their.at[other] }}
            onForget={() => writeFlow(id, { at: undefined, their: undefined })}
            onCome={(their, at) => {
              writeFlow(id, { their, at, from: undefined })
              if (there) writeSwap(id, { to: at[there] })
              setView(undefined)
            }}
          />
        ),
      }
    if (view === 'where' && there)
      return {
        ...{ name: t`Address on ${nameOf(there)}`, view },
        children: (
          <Where
            {...{ there, now: draft.to }}
            onWallets={() => {
              const own = their?.at[there]
              if (!own) return setView('wallets')
              writeSwap(id, { to: own })
              setView(undefined)
            }}
            onPick={(to) => {
              writeSwap(id, { to })
              setView(undefined)
            }}
          />
        ),
      }
    return undefined
  })()

  /* ---- The card itself ---- */
  const title = crosses ? t`Bridge` : t`Swap`
  const pill = (to: 'wallets' | 'where', of: string | undefined, empty: string) => (
    <button
      type="button"
      className="sw-pill"
      data-has={!!of || undefined}
      aria-label={of && t`${ends(of)}. Change it`}
      onClick={() => setView(to)}
    >
      {of ? (
        <Address of={of} size={24} />
      ) : (
        <>
          <Purse size={16} /> {empty}
        </>
      )}
    </button>
  )
  const balance = (units: bigint | undefined) =>
    units !== undefined && (
      <span className="sw-has">
        <Purse size={15} />
        <span className="sr-only">{t`You have`}</span> {hide(brief(fromUnits(units)))}
      </span>
    )
  const worth = cash.sign ? many(units, give.coin) : inMoney(units, usd)
  /** With nothing to give there are no parts of it to press. Until that's read, their place is kept. */
  const known = from ? !by || (far.ready && !waits) : !!home
  const detailed = more && !wrong
  return (
    <main className="sc sw" ref={page} data-keys={keys || undefined}>
      <Top>{top}</Top>
      <div className="sw-main">
        <div className="sw-title">
          <h1>{title}</h1>
          {network === 'testnet' && <span>{t`Testnet`}</span>}
        </div>
        <div className="sw-notes" ref={notes}>
          <Note place={give.at} owner={owner}>
            <div className="sw-line">
              <span>{from ? t`From` : t`You give`}</span>
              {from && pill('wallets', by, t`Connect wallet`)}
              {balance(has)}
            </div>
            <div className="sw-line sw-big">
              <span className="sw-amount">
                <span style={fit(typed.shown.length + (cash.sign ? 1.2 : 0))}>
                  {cash.sign && <i aria-hidden="true">{cash.sign}</i>}
                  <TypedInput
                    of={typed}
                    code={cash.sign ? cash.money : a}
                    wrong={says?.field === 'amount' || !!wrongThere}
                    {...{ keys }}
                    waits
                  />
                </span>
              </span>
              <CoinButton of={give} label={t`You give ${a}. Change it`} onClick={() => setView('give')} />
            </div>
            <div className="sw-line sw-small">
              {typed.value ? (
                <>
                  {each ? (
                    <button
                      type="button"
                      className="sw-worth"
                      aria-label={t`Type it in ${cash.sign ? a : cash.money}`}
                      onClick={() => cash.turn(units)}
                    >
                      {worth}
                      <Turn size={13} />
                    </button>
                  ) : (
                    <span />
                  )}
                  {(!known || free > 0n) && (
                    <button type="button" className="sw-pill" disabled={!free} onClick={() => part(100)}>
                      {t`Max`}
                    </button>
                  )}
                </>
              ) : known && !free ? null : (
                [PARTS.slice(0, 2), PARTS.slice(2)].map((two) => (
                  <span key={two[0]} className="sw-parts">
                    {two.map((n) => (
                      <button
                        key={n}
                        type="button"
                        className="sw-pill"
                        disabled={!free}
                        onClick={() => part(n)}
                      >
                        {n === 100 ? t`Max` : percent(n / 100, 0)}
                      </button>
                    ))}
                  </span>
                ))
              )}
            </div>
          </Note>
          <button type="button" className="sw-turn" aria-label={t`Turn them around`} onClick={turn}>
            <Turn size={22} />
          </button>
          <Note place={get.at} owner={owner}>
            <div className="sw-line">
              <span>{there ? t`To` : t`You get`}</span>
              {there && pill('where', draft.to, t`Add address`)}
              {!there && balance(got?.units)}
            </div>
            <div className="sw-line sw-big">
              <output className="sw-amount" data-about={(!q.sure && !!units) || undefined}>
                <Gets
                  units={units && !none ? q.gets : undefined}
                  waits={!!units && q.asks && !none}
                  coin={b}
                />
              </output>
              <CoinButton of={get} label={t`You get ${b}. Change it`} onClick={() => setView('get')} />
            </div>
            <div className="sw-line sw-small">
              {/* Where a pool's price has nothing to do with the market's, only one side says what it's worth. */}
              <span>
                {(q.gets &&
                  units &&
                  !none &&
                  isFair(network, give.coin, get.coin) &&
                  inMoney(q.gets, home?.prices[get.coin]?.usd)) ||
                  (!there && home && !got && t`New to this wallet`)}
              </span>
              {!!units && !crosses && !none && least !== undefined && (
                <span>{t`At least ${brief(fromUnits(least))}`}</span>
              )}
            </div>
          </Note>
        </div>

        {wrong ? (
          <p className="sw-price sw-wrong" role="alert">
            <AlertCircle size={18} />
            <span>{wrong}</span>
          </p>
        ) : hint ? (
          <p className="sw-price sw-wrong sw-hint" role="status">
            <span>{hint}</span>
          </p>
        ) : (
          <button
            type="button"
            className="sw-price"
            aria-expanded={detailed}
            disabled={crosses ? q.fee === undefined : !q.one}
            onClick={() => setMore(!more)}
          >
            {crosses
              ? q.fee !== undefined && (
                  <>
                    {/* Most of it goes with the amount, so without one there's nothing to say. */}
                    {!!units && <span>{q.fee ? t`Fee ${nearly(q.fee)}` : t`No fee`}</span>}
                    <span>
                      {inAbout(!!q.soon)} <Caret size={14} />
                    </span>
                  </>
                )
              : q.one && (
                  <span>
                    {ltr(costs(a, b, q.one))} <Caret size={14} />
                  </span>
                )}
          </button>
        )}

        <div className="sw-place" data-more={detailed || undefined}>
          {keys && (
            <div className="sw-keys" inert={detailed}>
              <Keys of={typed} />
            </div>
          )}
          <div className="sw-more" inert={!detailed}>
            <div>
              <Lines>
                {!crosses && (
                  <>
                    <Line name={t`The price may move`}>
                      <Moves now={draft.moves} onPick={(moves) => writeSwap(id, { moves })} />
                    </Line>
                    <Line name={t`At least`}>{least && units ? many(least, get.coin) : '—'}</Line>
                  </>
                )}
                {crosses && (
                  <Line name={t`Bridge fee`}>
                    {q.fee ? many(q.fee, dollar) : q.fee === undefined ? '—' : t`None`}
                  </Line>
                )}
                <Line name={t`Network fee`}>
                  {from ? t`${place}’s own, in ${placeAt(network, from).fees}` : t`Paid by Stillmine`}
                </Line>
              </Lines>
            </div>
          </div>
        </div>
        <Button className="sw-go" disabled={!onPress} busy={waiting} onClick={onPress}>
          {press}
        </Button>
      </div>
      <Sheet of={shown} stays={busy} onClose={() => (step ? shut() : setView(undefined))} />
    </main>
  )
}

/** What comes out, its digits rolling into place. Until something is known, the room for it. */
function Gets({ units, waits, coin }: { units?: bigint; waits: boolean; coin: string }) {
  if (units === undefined)
    return waits ? (
      <span className="ghost sw-ghost" role="status" aria-label={t`Getting the price`} />
    ) : (
      <span className="sw-zero" style={fit(1)}>
        0
      </span>
    )
  const text = brief(fromUnits(units))
  return (
    <span style={fit(text.length)}>
      <Digits signs={[...text].map((is) => ({ is }))} />
      <span className="sr-only">{ltr(`${text}\u00a0${coin}`)}</span>
    </span>
  )
}

/** How far the price may move against them before nothing happens. */
const Moves = ({ now, onPick }: { now: number; onPick: (moves: number) => void }) => (
  <span
    className="sw-moves"
    role="radiogroup"
    aria-label={t`The price may move`}
    style={{ '--n': SWAP.moves.length, '--at': SWAP.moves.indexOf(now as 100) } as CSSProperties}
  >
    <i />
    {SWAP.moves.map((m) => (
      // biome-ignore lint/a11y/useSemanticElements: a pill slides under them
      <button key={m} type="button" role="radio" aria-checked={m === now} onClick={() => onPick(m)}>
        {percent(m / 10_000, m % 100 ? 1 : 0)}
      </button>
    ))}
  </span>
)

/**
 * One coin. Its price and what they have of it are the two halves of one switch: whichever is pressed grows, the other
 * waits in a tile, and the line bends from one into the other. The people who paid in it stand on both.
 */
import { plural, t } from '@lingui/core/macro'
import { USDC } from '@stillmine/core/config'
import { thingOf } from '@stillmine/core/market'
import { fromUnits } from '@stillmine/core/money'
import { activity } from '@stillmine/core/read/activity'
import { readCoin } from '@stillmine/core/read/assets'
import { fits } from '@stillmine/core/read/find'
import { holdings } from '@stillmine/core/read/holdings'
import { realCoin, SPANS, type Span } from '@stillmine/core/read/price'
import { ltr, percent } from '@stillmine/core/say'
import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Bridge, Down, Plus, Swap, Up } from '../icons/bold.tsx'
import { Warning } from '../icons/bold-find.tsx'
import { Back } from './back.tsx'
import { type Act, moment, Round, Spans, signed, useTeller } from './beside.tsx'
import { useHide, useHome, useLists, useMarket, useMoney, useSaved, useWallet } from './bindings.tsx'
import { About } from './coin-about.tsx'
import { thenOf, useCoinTime } from './coin-time.ts'
import { tinted, useTint } from './coin-tint.ts'
import { Digits, type Sign } from './digits.tsx'
import { writeDraft } from './draft.ts'
import { Title, useBack, useKept, useOpen, useReadTo, useWide } from './frame.tsx'
import { useHistory } from './history.ts'
import { BalanceLine, type Shape, type Touch } from './line.tsx'
import { type Mark, SAID } from './over-time.ts'
import { NOTHING } from './paid/asked.ts'
import { Again, brief, Change, codeOf, Logo, offline, Unread, useHasLogo, Waiting, Wrong } from './pieces.tsx'
import { Rows } from './rows.tsx'
import { useCoinName } from './swap/coins-there.ts'
import { writeSwap } from './swap/draft.ts'
import { ThingPage, ThingWaits } from './thing-about.tsx'
import './swap/swap.css'
import './coin.css'

type View = 'price' | 'have'
/** A few of its last ones. The rest is in Activity. */
const LAST = 5
const NOBODY: Mark[] = []
/** Its colour opens from behind its logo the first time. Coming back to it isn't news. */
const opened = new Set<string>()

/**
 * Theirs, or one they only look at: Bitcoin, a stock, or a coin that's on Mainnet while this wallet is on Testnet. A page
 * for Lumens is there before the wallet has been opened on Stellar too.
 */
export function CoinPage({ id }: { id: string }) {
  const { network } = useSaved()
  const { data: home } = useHome()
  const market = useMarket()
  const it = market.data && thingOf(market.data.things, id)
  const has = home?.coins.some((c) => c.id === id)
  // Whether it's on the list decides which page this is, so that's waited for unless it's theirs.
  if (id !== 'native' && home && !has && !market.data && !market.isError) return <ThingWaits />
  const here =
    id === 'native'
      ? !home || home.opened
      : !!readCoin(id)?.issuer && !(it && (network === 'testnet' || !has))
  if (here) return <One key={id} id={id} />
  if (it) return <ThingPage key={id} of={it} />
  // Until the list is there, nobody knows whether it's on it.
  return market.data ? <Redirect to="/explore" replace /> : <ThingWaits />
}

function One({ id }: { id: string }) {
  const q = useHome()
  const { data: home } = q
  const { id: mine, network, owner, guard } = useSaved()
  const { actions, change: changing } = useWallet()
  const { online, now } = useAround()
  const { money, price } = useMoney()
  const { pages } = useHistory()
  const market = useMarket()
  const hide = useHide()
  const tell = useTeller()
  const named = useCoinName()
  const [at, go] = useLocation()
  const open = useOpen()
  const back = useBack()
  const wide = useWide()
  const page = useReadTo()
  const code = codeOf(id)
  const logo = useHasLogo(id)
  const h = home && holdings(home, actions).find((c) => c.id === id)
  const issuer = id === 'native' ? undefined : id.split(':')[1]
  const listed = useLists(!!issuer)
  // A dollar's price never moves, so there it's about what they have.
  const [picked, setPicked] = useKept<View>('sees', id === USDC[network] ? 'have' : 'price')
  const [span, setSpan] = useKept<Span>('span', '1D')
  const [touch, setTouch] = useState<Touch>()
  const { lines, marks, quiet, failed, busy, again } = useCoinTime({
    ...{ home, coin: id, units: h?.units, each: home?.prices[id]?.usd, span },
  })

  const tint = useTint(id, listed.isLoading)
  const lit = !!tint
  const [already] = useState(() => opened.has(id))
  useEffect(() => {
    if (lit) opened.add(id)
  }, [lit, id])

  /** What one costs. For a coin they don't have, that's the last of its line. */
  const each = home?.prices[id]?.usd ?? lines.price?.points.at(-1)?.[1]
  const priced = each !== undefined
  const loading = !home && !q.isError && online
  const view: View = !h && !loading ? 'price' : priced || loading ? picked : 'have'
  const line = lines[view]
  const when = touch && moment(touch.at, lines.span)
  const eachThen = touch ? (thenOf(lines.price, touch.at) ?? each) : each
  const has = h && Number(fromUnits(h.units))
  const hasThen = touch ? (thenOf(lines.have, touch.at) ?? has) : has

  // A day's own change is worked out from more trades than the line has.
  const from = lines.price?.points[0]?.[1]
  const change = touch
    ? from && eachThen && eachThen / from - 1
    : lines.span === '1D' && home?.prices[id]
      ? home.prices[id].day
      : lines.price?.part
  const moved = change && Math.abs(change) >= 5e-4 ? change : undefined
  const about = (list: Mark[]) => {
    if (list.length < 2) return list[0] && tell(list[0])
    const net = list.reduce((sum, m) => sum + m.worth, 0) / (each ?? 1)
    return `${plural(list.length, { one: '# payment', other: '# payments' })}, ${signed(net, (n) => hide(brief(n.toFixed(7))))}`
  }
  const who = touch && about(touch.marks)
  const costs = (n: number | undefined) => (n === undefined ? '—' : price(n))
  const amount = hasThen === undefined ? '' : hide(brief(hasThen.toFixed(7)))
  const worth = hasThen === undefined || eachThen === undefined ? '' : hide(money(hasThen * eachThen))
  const unlisted = !!issuer && listed.isSuccess && !listed.data.some((c) => c.id === id)

  const halves: Record<View, HalfOf | undefined> = {
    price:
      priced || !h
        ? {
            label: t`Price`,
            signs: signsOf(costs(eachThen)),
            waits: loading && !priced,
            under: moved ? (
              <>
                <Change by={moved}>{signed(moved, percent)}</Change>
                {!touch && <span>{` ${SAID[lines.span]}`}</span>}
              </>
            ) : priced ? (
              t`No change`
            ) : (
              !loading && (unlisted ? t`No price. It isn’t on the lists we check.` : t`No price right now`)
            ),
          }
        : undefined,
    have:
      h || loading
        ? {
            label: touch ? t`You had` : t`You have`,
            signs: [...signsOf(amount), ...(logo ? [] : signsOf(` ${code}`, true))],
            ...(logo && { coin: { id, code } }),
            waits: loading,
            under:
              worth ||
              (!loading && (unlisted ? t`No price. It isn’t on the lists we check.` : t`No price right now`)),
          }
        : undefined,
  }
  const says = [
    ...(view === 'price' ? [costs(eachThen)] : [`${amount} ${code}`, worth]),
    ...(when ? [who, when] : [moved && view === 'price' && `${signed(moved, percent)} ${SAID[lines.span]}`]),
  ]
    .filter(Boolean)
    .join(', ')

  const ofIt = activity(actions, pages?.rows ?? [], { now, only: fits({ coin: id }), guard })
  const last = [...ofIt.now, ...ofIt.months.flatMap((m) => m.items)].slice(0, LAST)
  const free = h?.free ?? 0n
  const adds = changing?.want.kind === 'coin' && changing.want.coin === id
  const add = adds
    ? t`Adding it`
    : t({ message: 'Add it', context: 'A coin, to this wallet. On a small button' })
  const swap = () => {
    writeSwap(mine, {
      ...(free ? { give: id } : { into: id }),
      ...{ amount: '', giveAt: undefined, intoAt: undefined, onto: undefined },
    })
    open('/swap')
  }
  const acts: Act[] =
    h || loading
      ? [
          [
            t`Pay`,
            Up,
            () => [writeDraft(mine, { coin: id, amount: '', item: undefined }), open('/send')],
            !!free || loading,
            !free || !online,
          ],
          [
            t`Get paid`,
            Down,
            () => go('/receive', { state: { ...NOTHING, coin: id, from: at } }),
            !free && !loading,
          ],
          [t`Swap`, Swap, swap],
          ...(id === USDC[network]
            ? [[t`Bridge`, Bridge, () => go('/swap', { state: 'bridge' })] satisfies Act]
            : []),
        ]
      : [
          [add, Plus, () => open('/protection/coin', { meant: id }), true, !home],
          [t`Swap`, Swap, swap, false, !home],
        ]
  // Everybody can make a coin with a famous name. The one that's really it is a press away.
  const copies =
    issuer &&
    !named(id) &&
    market.data?.things.find((it) => it.by && it.code === code && it.on !== realCoin(network, id))
  const round = (home || loading) && <Round {...{ acts, wide }} />
  const wrong = failed[view]

  if (home && !home.opened) return <Redirect to="/" replace />
  return (
    <main
      ref={page}
      className="sc sw hm cn"
      data-lit={lit ? 'on' : 'off'}
      data-already={already || undefined}
      style={tint ? tinted(tint) : undefined}
    >
      <div className="sc-field">
        <span className="sc-light" aria-hidden="true" />
        <header className="sc-top sw-top">
          <Back onBack={back} />
        </header>
        <div className="cn-top">
          <div className="cn-name">
            <Logo id={id} code={code} />
            <div>
              <Title className="">{named(id) ?? code}</Title>
              {named(id) && <small>{code}</small>}
            </div>
            {network === 'testnet' && <span>{t`Testnet`}</span>}
          </div>
          <Halves of={halves} now={view} touch={touch && { when, who }} onPick={(v) => setPicked(v)} />
          {wide && round}
        </div>
        <div className="hm-over">
          <BalanceLine
            {...{ line, says, of: owner, onTouch: setTouch }}
            marks={line ? marks.filter((m) => m.at >= (line.points[0]?.[0] ?? 0)) : NOBODY}
            name={view === 'price' ? t`Price over time` : t`What you had over time`}
            over={(shape) => view === 'price' && !touch && <Ends {...{ shape, line, price }} />}
          />
          {!line && (wrong || quiet || !online) && (
            <div className="cn-none">
              {wrong && online ? (
                <Again busy={busy} onClick={again}>{t`Couldn’t load the line.`}</Again>
              ) : (
                <p>{online ? t`Not enough trades to draw a line.` : t`You’re offline. No chart for now.`}</p>
              )}
            </div>
          )}
        </div>
        <Spans spans={SPANS} span={span} onPick={(s) => [setSpan(s), setTouch(undefined)]} />
      </div>
      <div className="hm-body">
        {copies && (
          <p className="cn-copy">
            <Warning size={22} />
            <span>
              {t`This isn’t the ${code} from ${copies.by ?? ''}.`}
              <button type="button" onClick={() => open(`/coin/${copies.id}`)}>{t`Open the real one`}</button>
            </span>
          </p>
        )}
        {!home && !loading ? (
          <Unread online={online} busy={q.isFetching} onAgain={() => q.refetch()} />
        ) : (
          <>
            {!wide && round}
            {home && !online && <Wrong>{offline()}</Wrong>}
            {loading && <Waiting label={t`Loading your coins`} of={[124, 88]} />}
            {last.length > 0 && (
              <section>
                <div className="cn-head">
                  <h2>{t`Latest`}</h2>
                  <button type="button" onClick={() => open('/activity', { picked: { coin: id } })}>
                    {t`See all`}
                  </button>
                </div>
                <Rows items={last} />
              </section>
            )}
            {home && <About {...{ id, issuer, unlisted, home }} of={h} />}
          </>
        )}
      </div>
    </main>
  )
}

interface HalfOf {
  label: string
  signs: Sign[]
  /** Its logo stands where its letters would. */
  coin?: { id: string; code: string }
  waits: boolean
  /** Smaller, below the number. */
  under: ReactNode
}
/** Everything that's only there to say which way a number runs. */
const MARKS = /[\u200e\u200f\u061c\u2066-\u2069]/g
const signsOf = (text: string, quiet?: boolean): Sign[] =>
  [...text.replace(MARKS, '')].map((is) => ({ is, ...(quiet && { quiet }) }))
/** How wide it is, in digits. */
const wideOf = (signs: Sign[]) =>
  signs.reduce(
    (n, { is }) => n + (/[.,\s'’]/.test(is) ? 0.44 : /[MW]/.test(is) ? 1.45 : /[A-Z]/.test(is) ? 1.13 : 1),
    0,
  )

/** Between the two, inside the tile, and how much of the room the tile takes. */
const [GAP, PAD, TILE] = [10, 14, 0.41]
/** One digit is this wide, as a part of its height. */
const DIGIT = 0.605
/** The logo after a sum, and the space before it, as parts of its height. In the tile a logo has its own size. */
const [COIN, SPACE] = [0.84, 0.24]
const TOKEN = 26

/** The two numbers. The one that's pressed is what the line is about. */
function Halves({
  of,
  now,
  touch,
  onPick,
}: {
  of: Record<View, HalfOf | undefined>
  now: View
  /** A finger is on the line: when that was, and who's there. */
  touch?: { when?: string | undefined; who?: string | undefined } | undefined
  onPick: (v: View) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setRoom(el.clientWidth)
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  // Before it's measured there's no size to grow from, so the first one is simply there.
  const [still, setStill] = useState(true)
  useEffect(() => {
    if (!room) return
    const id = requestAnimationFrame(() => setStill(false))
    return () => cancelAnimationFrame(id)
  }, [room])
  const both = !!of.price && !!of.have
  const tile = both ? Math.round(room * TILE) : 0
  const rest = room - (both ? tile + GAP : 0)
  const [most, less] = room > 480 ? [72, 26] : [50, 20]
  const half = (v: View) => {
    const its = of[v]
    if (!its) return null
    const on = v === now || !both
    const wide = wideOf(its.signs) * DIGIT || 1
    const says = [its.signs.map((s) => s.is).join(''), its.coin?.code].filter(Boolean).join(' ')
    const [logo, space] = its.coin ? [COIN, SPACE] : [0, 0]
    const big = Math.min(most, rest / (wide + space + logo))
    const small = Math.min(less, (tile - 2 * PAD - (logo && TOKEN)) / (wide + space))
    const token = on || !room ? big * logo : (TOKEN * big) / small
    const who = on && touch?.who
    const under = who || its.under
    const inside = (
      <>
        <small>{on && touch ? touch.when : its.label}</small>
        <span className="cn-num">
          {its.waits ? (
            <span className="ghost" />
          ) : (
            <span className="cn-all">
              <Digits signs={its.signs} still={!!touch} />
              {its.coin && <Logo {...its.coin} />}
            </span>
          )}
        </span>
        <span className="cn-under">
          {who ? <b>{who}</b> : its.waits ? <span className="ghost" /> : its.under}
        </span>
      </>
    )
    const style = {
      '--w': `${on ? rest : tile}px`,
      '--size': `${big}px`,
      '--k': on || !room ? 1 : small / big,
      '--high': `${on ? big * 1.12 : Math.max(small * 1.12, logo && TOKEN)}px`,
      ...(logo > 0 && { '--logo': `${token}px` }),
      // What's too long gets smaller. Cut off, a sum would be another sum, and a person another person.
      ...(typeof under === 'string' &&
        room > 0 && {
          '--least': `${(on ? rest : tile - 2 * PAD) / (wideOf(signsOf(under)) * DIGIT * 1.13)}px`,
        }),
    } as CSSProperties
    return both ? (
      <button
        key={v}
        type="button"
        className="cn-half"
        style={style}
        aria-pressed={on}
        aria-label={`${its.label}, ${says}`}
        onClick={() => onPick(v)}
      >
        {inside}
      </button>
    ) : (
      <div key={v} className="cn-half" style={style}>
        {/* The digits are columns, and nobody can read those out. */}
        <span className="sr-only">{ltr(says)}</span>
        {inside}
      </div>
    )
  }
  return (
    <div ref={box} className="cn-halves" data-still={still || undefined}>
      {half('price')}
      {half('have')}
    </div>
  )
}

/** Less than this between its lowest and its highest, and it hardly moved. */
const FLAT = 0.005
/** A label this near to somebody's picture, or to the end of the line, isn't shown. In pixels. */
const [NEAR, HALF] = [36, 30]
/** The highest and the lowest it was, right where it was that. */
function Ends({
  shape: { ys, end, spots },
  line,
  price,
}: {
  shape: Shape
  line: { points: [number, number][] } | undefined
  price: (usd: number) => string
}) {
  const values = line?.points.map(([, v]) => v) ?? []
  const [least, most] = [Math.min(...values), Math.max(...values)]
  if (!(most - least >= most * FLAT)) return null
  const at = (y: number) => (ys.indexOf(y) / (ys.length - 1)) * end
  const label = (value: number, y: number, low?: boolean) => {
    const x = at(y)
    if (spots.some((m) => Math.abs(m.x - x) < NEAR)) return null
    return (
      <span
        className="cn-end"
        data-low={low || undefined}
        style={{ transform: `translate(${Math.max(HALF, Math.min(end - HALF, x))}px, ${y}px)` }}
      >
        <i>{price(value)}</i>
      </span>
    )
  }
  return (
    <>
      {label(most, Math.min(...ys))}
      {label(least, Math.max(...ys), true)}
    </>
  )
}

/** One coin's own page: what it's worth, how that moved, how much is here, and what happened with it. */
import { USDC } from '@stillmine/core/config'
import { inNetwork } from '@stillmine/core/prefs'
import { activity } from '@stillmine/core/read/activity'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import { type Point, SPANS, type Span } from '@stillmine/core/read/price'
import { chartOf } from '@stillmine/core/read/query'
import { ago } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { ArrowDown, ArrowUp } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useListed, useMoney, useSaved, useWallet } from './bindings.tsx'
import { writeDraft } from './draft.ts'
import { Page } from './frame.tsx'
import { useHistory } from './history.ts'
import { exact, Fact, Facts, Net, TextButton, Words } from './pieces.tsx'
import { Rows } from './rows.tsx'
import type { Showing } from './sheets.tsx'

const HOUR = 3_600_000
const SAID: Record<Span, string> = {
  '1D': 'in 24h',
  '1W': 'this week',
  '1M': 'this month',
  '1Y': 'this year',
}
/** A few of its last ones. The rest is in Activity. */
const LAST = 5

export function CoinPage({ id, show }: { id: string; show: (s: Showing) => void }) {
  const { actions, prefs } = useWallet()
  const { data: home } = useHome()
  const h = home && holdings(home, actions).find((x) => x.id === id)
  if (!home) return null
  if (!h) return <Redirect to="/" replace />
  return <One key={id} coin={h} hidden={prefs.hiddenCoins} show={show} />
}

function One({ coin: h, hidden, show }: { coin: Held; hidden: string[]; show: (s: Showing) => void }) {
  const { wallet } = useAroundWallet()
  const { id: mine, network } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const { money } = useMoney()
  const { online, now } = useAround()
  const { pages } = useHistory()
  const listed = useListed(!!h.issuer).get(h.id)
  const [, go] = useLocation()
  const price = home?.prices[h.id]
  const kept = h.units - h.free - h.leaving
  const mark = inNetwork(network, h.id)
  const isHidden = hidden.includes(mark)
  const about = activity(actions, pages?.rows ?? [], { now, coin: h.id })
  const last = [...about.now, ...about.months.flatMap((m) => m.items)].slice(0, LAST)
  const maker = h.id === USDC[network] ? 'Circle' : listed?.by

  return (
    <Page title={h.name} back="/" end={<Net />}>
      {price ? (
        <Chart coin={h.id} now={price.usd} day={price.day} />
      ) : (
        <p className="wl-say">
          {listed ? 'No price right now.' : 'No price. It isn’t on the lists we check.'}
        </p>
      )}
      <Facts>
        <Fact name="You have">
          {exact(h.units)} {h.code}
          {h.usd !== undefined && <small>{money(h.usd)}</small>}
        </Fact>
        {h.leaving > 0n && (
          <Fact name="On its way out">
            {exact(h.leaving)} {h.code}
          </Fact>
        )}
        {kept > 0n && (
          <Fact name="You can send">
            {exact(h.free)} {h.code}
            <small>
              {exact(kept)} {h.code} stays to keep the wallet working
            </small>
          </Fact>
        )}
        {price?.at !== undefined && now - price.at > HOUR && (
          <Fact name="Last traded">
            {now - price.at < 48 * HOUR
              ? `${Math.round((now - price.at) / HOUR)} hours ago`
              : ago(price.at, now)}
          </Fact>
        )}
        {h.issuer && (
          <Fact name="Made by" whole={h.issuer}>
            {maker ?? 'Nobody we know'}
          </Fact>
        )}
      </Facts>
      {last.length > 0 && (
        <section className="wl-latest" aria-label="Latest">
          <h2>Latest</h2>
          <Rows items={last} show={show} />
        </section>
      )}
      {h.id !== 'native' && (
        <TextButton
          onClick={() =>
            void wallet
              .prefer((p) => ({
                hiddenCoins: isHidden ? p.hiddenCoins.filter((c) => c !== mark) : [...p.hiddenCoins, mark],
              }))
              .then(() => !isHidden && go('/'))
          }
        >
          {isHidden ? 'Show it on Home' : 'Hide from Home'}
        </TextButton>
      )}
      <div className="wl-foot wl-both">
        <Button
          disabled={h.free === 0n || !online}
          onClick={() => {
            writeDraft(mine, { coin: h.id, amount: '', item: undefined })
            go('/send')
          }}
        >
          <ArrowUp size={20} /> Send
        </Button>
        <Button quiet={h.free > 0n} onClick={() => go('/receive')}>
          <ArrowDown size={20} /> Receive
        </Button>
      </div>
    </Page>
  )
}

const [WIDE, TALL, EDGE] = [400, 140, 6]
/** The line, corner to corner. A quiet day looks quiet: the whole height is never less than 1% of the price. */
function pathOf(points: Point[]) {
  const [first, last] = [points[0]?.[0] ?? 0, points.at(-1)?.[0] ?? 1]
  const values = points.map(([, v]) => v)
  const [least, most] = [Math.min(...values), Math.max(...values)]
  const tall = Math.max(most - least, most * 0.01) || 1
  const low = (least + most - tall) / 2
  return points.map(([at, v]): [number, number] => [
    ((at - first) / (last - first || 1)) * WIDE,
    EDGE + (1 - (v - low) / tall) * (TALL - 2 * EDGE),
  ])
}

/** Fewer digits for more money, and enough for a coin worth a crumb. */
const digits = (usd: number) => (usd >= 1 ? 2 : usd >= 0.01 ? 4 : 7)

function Chart({ coin, now, day }: { coin: string; now: number; day: number }) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const { currency, rates } = useMoney()
  const { online } = useAround()
  const [span, setSpan] = useState<Span>('1D')
  const [at, setAt] = useState<number>()
  const { data, isError, refetch } = useQuery({
    queryKey: ['chart', network, coin, span],
    queryFn: ({ signal }) => chartOf(server, network, coin, span, signal),
    ...{ staleTime: 5 * 60_000, refetchInterval: 5 * 60_000 },
  })
  const points = useMemo(() => (data && data.length > 1 ? data : undefined), [data])
  const line = useMemo(() => points && pathOf(points), [points])
  const seen = at === undefined ? undefined : points?.[at]
  const usd = seen?.[1] ?? now
  // The day's own change is worked out from more trades than the line has.
  const from = points?.[0]?.[1]
  const change = span === '1D' && !seen ? day : from ? usd / from - 1 : undefined
  const rate = currency === 'USD' ? 1 : rates?.of[currency]
  const price = new Intl.NumberFormat('en-US', {
    ...{ style: 'currency', currency: rate ? currency : 'USD', currencyDisplay: 'narrowSymbol' },
    ...{
      minimumFractionDigits: Math.min(2, digits(usd * (rate ?? 1))),
      maximumFractionDigits: digits(usd * (rate ?? 1)),
    },
  }).format(usd * (rate ?? 1))
  const when =
    seen &&
    new Date(seen[0]).toLocaleString('en-US', {
      ...{ month: 'short', day: 'numeric' },
      ...(span === '1D' || span === '1W' ? { hour: 'numeric', minute: '2-digit' } : {}),
    })
  const moved =
    change === undefined
      ? ' '
      : `${Math.abs(change) < 5e-4 ? 'No change' : `${change < 0 ? 'Down' : 'Up'} ${Math.abs(change * 100).toFixed(1)}%`}${seen ? `, ${when}` : ` ${SAID[span]}`}`
  const point = line && at !== undefined ? line[at] : undefined
  /** The nearest point under a finger or the mouse. */
  const over = (x: number, box: DOMRect) => {
    if (!line) return
    const to = ((x - box.left) / box.width) * WIDE
    let best = 0
    line.forEach(([px], i) => {
      if (Math.abs(px - to) < Math.abs((line[best]?.[0] ?? 0) - to)) best = i
    })
    setAt(best)
  }

  return (
    <section aria-label="Price">
      <p className="wl-price">{price}</p>
      <p className="wl-say !mt-0">{moved}</p>
      <div
        className="wl-chart"
        onPointerMove={(e) => over(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setAt(undefined)}
      >
        {line ? (
          <>
            <svg viewBox={`0 0 ${WIDE} ${TALL}`} preserveAspectRatio="none" aria-hidden="true">
              <path d={`M${line.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`} />
              {point && <path className="wl-hair" d={`M${point[0]} 0V${TALL}`} />}
            </svg>
            {point && (
              <span
                className="wl-point"
                style={{ left: `${(point[0] / WIDE) * 100}%`, top: `${(point[1] / TALL) * 100}%` }}
              />
            )}
            {/* Arrow keys and a finger move it, and a screen reader reads each point out. */}
            <input
              type="range"
              min={0}
              max={line.length - 1}
              value={at ?? line.length - 1}
              aria-label="Price over time"
              aria-valuetext={`${price}, ${moved}`}
              onChange={(e) => setAt(Number(e.target.value))}
              onBlur={() => setAt(undefined)}
            />
          </>
        ) : !online ? (
          <p className="wl-say">You’re offline. No chart for now.</p>
        ) : isError ? (
          <button type="button" className="wl-text" onClick={() => void refetch()}>
            Couldn’t load the chart. <u>Try again</u>
          </button>
        ) : data ? (
          <p className="wl-say">Not enough trades to draw a line.</p>
        ) : (
          <span className="ghost" role="status" aria-label="Loading the chart" />
        )}
      </div>
      <Words
        name="How far back"
        all={SPANS.map((s) => [s, s] as const)}
        now={span}
        onPick={(s) => [setSpan(s), setAt(undefined)]}
      />
    </section>
  )
}

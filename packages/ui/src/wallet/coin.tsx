/** One coin's own page: what it's worth, how that moved, how much is here, and what happened with it. */

import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { USDC } from '@stillmine/core/config'
import { inNetwork } from '@stillmine/core/prefs'
import { activity } from '@stillmine/core/read/activity'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import { type Point, SPANS, type Span } from '@stillmine/core/read/price'
import { chartOf } from '@stillmine/core/read/query'
import { locale, ltr } from '@stillmine/core/say'
import { ago } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useMemo, useState } from 'react'
import { Redirect } from 'wouter'
import { useAround } from '../data.tsx'
import { ArrowDown, ArrowUp } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useListed, useLists, useMoney, useSaved, useWallet } from './bindings.tsx'
import { writeDraft } from './draft.ts'
import { Coins } from './drawn.tsx'
import { Title, useBack, useOpen } from './frame.tsx'
import { useHistory } from './history.ts'
import {
  Again,
  changed,
  exact,
  Fact,
  Facts,
  Logo,
  offline,
  TextButton,
  Waiting,
  Words,
  Wrong,
} from './pieces.tsx'
import { Own, useStands } from './protection/own.tsx'
import { Rows } from './rows.tsx'
import { Scene } from './scene.tsx'
import { writeSwap } from './swap/draft.ts'

const HOUR = 3_600_000
const SAID: Record<Span, string> = {
  get '1D'() {
    return t`in 24h`
  },
  get '1W'() {
    return t`this week`
  },
  get '1M'() {
    return t`this month`
  },
  get '1Y'() {
    return t`this year`
  },
}
/** A few of its last ones. The rest is in Activity. */
const LAST = 5

export function CoinPage({ id }: { id: string }) {
  const { actions } = useWallet()
  const { data: home, isError } = useHome()
  const { online } = useAround()
  const back = useBack()
  const coin = home && holdings(home, actions).find((h) => h.id === id)
  if (coin) return <One key={id} {...{ coin, back }} />
  // Opened by its address alone, or it isn't theirs any more.
  return home || isError || !online ? (
    <Redirect to="/" replace />
  ) : (
    <Own step="opening" onBack={back}>
      <Waiting label={t`Loading your coins`} of={[124, 56, 88]} />
    </Own>
  )
}

function One({ coin: h, back }: { coin: Held; back: () => void }) {
  const { wallet } = useAroundWallet()
  const { id: mine, network, guard } = useSaved()
  const { actions, prefs } = useWallet()
  const { data: home } = useHome()
  const { money } = useMoney()
  const { online, now } = useAround()
  const { pages } = useHistory()
  const stands = useStands()
  const listed = useListed(!!h.issuer).get(h.id)
  // Not on the lists can only be said once they were read.
  const unlisted = useLists(!!h.issuer).isSuccess && !!h.issuer && !listed
  const open = useOpen()
  const price = home?.prices[h.id]
  const kept = h.units - h.free - h.leaving
  const mark = inNetwork(network, h.id)
  const isHidden = prefs.hiddenCoins.includes(mark)
  const about = activity(actions, pages?.rows ?? [], { now, coin: h.id, guard })
  const last = [...about.now, ...about.months.flatMap((m) => m.items)].slice(0, LAST)
  const maker = h.id === USDC[network] ? 'Circle' : listed?.by
  const facts = [
    h.going > 0n && (
      <Fact key="going" name={t`On its way out`}>
        {exact(h.going)} {h.code}
      </Fact>
    ),
    kept > 0n && (
      <Fact key="free" name={t`You can send`}>
        {exact(h.free)} {h.code}
        <small>{t`${ltr(`${exact(kept)} ${h.code}`)} stays to keep the wallet working`}</small>
      </Fact>
    ),
    price?.at !== undefined && now - price.at > HOUR && (
      <Fact key="traded" name={t`Last traded`}>
        {now - price.at < 48 * HOUR
          ? plural(Math.round((now - price.at) / HOUR), { one: '# hour ago', other: '# hours ago' })
          : ago(price.at, now)}
      </Fact>
    ),
    h.issuer && (
      <Fact key="maker" name={t`Made by`} whole={h.issuer}>
        {maker ?? (unlisted ? t`Nobody we know` : null)}
      </Fact>
    ),
  ].filter(Boolean)
  const hide = () =>
    wallet
      .prefer((p) => ({
        hiddenCoins: isHidden ? p.hiddenCoins.filter((c) => c !== mark) : [...p.hiddenCoins, mark],
      }))
      .then(() => !isHidden && back())

  return (
    <Scene
      state={stands}
      onBack={back}
      above={t`You have`}
      held={<Coins amount={exact(h.units)} code={h.code} />}
      says={h.usd === undefined ? '' : money(h.usd)}
    >
      {price ? (
        <Chart of={h} now={price.usd} day={price.day} />
      ) : (
        <Costs of={h}>
          {unlisted ? t`No price. It isn’t on the lists we check.` : t`No price right now`}
        </Costs>
      )}
      {facts.length > 0 && <Facts>{facts}</Facts>}
      <div className="sc-pairs">
        {h.free > 0n && (
          <TextButton
            onClick={() => {
              writeSwap(mine, { give: h.id, amount: '' })
              open('/swap')
            }}
          >{t`Swap ${h.code}`}</TextButton>
        )}
        {h.id !== 'native' && (
          <TextButton onClick={() => void hide()}>
            {isHidden ? t`Show it on Home` : t`Hide from Home`}
          </TextButton>
        )}
      </div>
      {last.length > 0 && (
        <section className="sc-between">
          <h2 className="sc-head">{t`Latest`}</h2>
          <Rows items={last} />
        </section>
      )}
      <div className="sc-foot">
        <Wrong>{!online && offline()}</Wrong>
        <div className="sc-two">
          <Button quiet={h.free > 0n} onClick={() => open('/receive')}>
            <ArrowDown size={20} /> {t`Get paid`}
          </Button>
          <Button
            quiet={h.free === 0n}
            disabled={h.free === 0n || !online}
            onClick={() => {
              writeDraft(mine, { coin: h.id, amount: '', item: undefined })
              open('/send')
            }}
          >
            <ArrowUp size={20} /> {t`Pay`}
          </Button>
        </div>
      </div>
    </Scene>
  )
}

/** Which coin this is, and what one of them costs. */
const Costs = ({ of: h, children }: { of: Held; children: ReactNode }) => (
  <header className="sc-costs">
    <Logo id={h.id} code={h.code} />
    <div>
      <Title className="sc-coin">{h.name}</Title>
      {children}
    </div>
  </header>
)

const [WIDE, TALL, EDGE] = [400, 140, 6]
/** Less than this between its lowest and its highest, and it hardly moved. A dollar coin never looks like a crash. */
const FLAT = 0.005
const rangeOf = (points: Point[]) => {
  const values = points.map(([, v]) => v)
  const [least, most] = [Math.min(...values), Math.max(...values)]
  return { least, most, flat: most - least < most * FLAT }
}
/** The line, corner to corner. */
function pathOf(points: Point[]) {
  const [first, last] = [points[0]?.[0] ?? 0, points.at(-1)?.[0] ?? 1]
  const { least, most, flat } = rangeOf(points)
  const tall = most - least || 1
  return points.map(([at, v]): [number, number] => [
    ((at - first) / (last - first || 1)) * WIDE,
    flat ? TALL / 2 : EDGE + (1 - (v - least) / tall) * (TALL - 2 * EDGE),
  ])
}

function Chart({ of, now, day }: { of: Held; now: number; day: number }) {
  const coin = of.id
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const { price } = useMoney()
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
  const range = useMemo(() => points && rangeOf(points), [points])
  const seen = at === undefined ? undefined : points?.[at]
  const usd = seen?.[1] ?? now
  // The day's own change is worked out from more trades than the line has.
  const from = points?.[0]?.[1]
  const change = span === '1D' && !seen ? day : from ? usd / from - 1 : undefined
  const costs = price(usd)
  const when =
    seen &&
    new Date(seen[0]).toLocaleString(locale(), {
      ...{ month: 'short', day: 'numeric' },
      ...(span === '1D' || span === '1W' ? { hour: 'numeric', minute: '2-digit' } : {}),
    })
  const moved = change === undefined ? '' : changed(change)
  const since = seen ? when : change === undefined ? '' : SAID[span]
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
    <section aria-label={t`Price`}>
      <Costs of={of}>
        <p>
          <b>{costs}</b>
          <span>
            {moved} <small>{since}</small>
          </span>
        </p>
      </Costs>
      <div
        className="sc-chart"
        onPointerMove={(e) => over(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setAt(undefined)}
      >
        {line ? (
          <>
            <svg viewBox={`0 0 ${WIDE} ${TALL}`} preserveAspectRatio="none" aria-hidden="true">
              <path d={`M${line.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`} />
              {point && <path className="sc-hair" d={`M${point[0]} 0V${TALL}`} />}
            </svg>
            {point && (
              <span
                className="sc-point"
                style={{ left: `${(point[0] / WIDE) * 100}%`, top: `${(point[1] / TALL) * 100}%` }}
              />
            )}
            {range && !range.flat && !point && (
              <>
                <span className="sc-high">{price(range.most)}</span>
                <span className="sc-high" data-low="">
                  {price(range.least)}
                </span>
              </>
            )}
            {/* Arrow keys and a finger move it, and a screen reader reads each point out. */}
            <input
              type="range"
              min={0}
              max={line.length - 1}
              value={at ?? line.length - 1}
              aria-label={t`Price over time`}
              aria-valuetext={[costs, moved, since].filter(Boolean).join(', ')}
              onChange={(e) => setAt(Number(e.target.value))}
              onBlur={() => setAt(undefined)}
            />
          </>
        ) : !online ? (
          <p className="sc-say">
            <Trans>You’re offline. No chart for now.</Trans>
          </p>
        ) : isError ? (
          <Again onClick={() => void refetch()}>{t`Couldn’t load the chart.`}</Again>
        ) : data ? (
          <p className="sc-say">
            <Trans>Not enough trades to draw a line.</Trans>
          </p>
        ) : (
          <span className="ghost" role="status" aria-label={t`Loading the chart`} />
        )}
      </div>
      <Words
        name={t`How far back`}
        all={SPANS.map((s) => [s, s] as const)}
        now={span}
        onPick={(s) => [setSpan(s), setAt(undefined)]}
      />
    </section>
  )
}

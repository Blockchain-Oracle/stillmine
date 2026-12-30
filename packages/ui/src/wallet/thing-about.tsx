/**
 * Everything about one thing of the market, whether it's theirs or not: its price and how it went, what can be done with
 * it on this network, and what there is to know. It stands beside Explore's list on a computer, and is a page on a phone.
 */
import { plural, t } from '@lingui/core/macro'
import { buyOf, moved, type Thing } from '@stillmine/core/market'
import { SPANS, type Span } from '@stillmine/core/read/price'
import { locale, ltr, percent } from '@stillmine/core/say'
import { type CSSProperties, type ReactNode, useMemo, useState } from 'react'
import { useAround } from '../data.tsx'
import { Button } from '../parts.tsx'
import './coin.css'
import './thing-about.css'
import { Swap } from '../icons/bold.tsx'
import { Onward, Star, Starred } from '../icons/bold-market.tsx'
import { Back } from './back.tsx'
import { moment, Spans, signed } from './beside.tsx'
import {
  useAroundWallet,
  useMarket,
  useMarketLine,
  useMoney,
  useOpenOn,
  useSaved,
  useStars,
} from './bindings.tsx'
import { priceLine, thenOf } from './coin-time.ts'
import { Digits } from './digits.tsx'
import { Title, useBack, useKept, useOpen, useReadTo } from './frame.tsx'
import { BalanceLine, type Touch } from './line.tsx'
import { type Mark, MINUTE, SAID } from './over-time.ts'
import { Again, Change } from './pieces.tsx'
import { goesDark } from './scene.tsx'
import { writeSwap } from './swap/draft.ts'
import { NoPrices, StarButton, ThingLogo } from './thing.tsx'
import { nameOf } from './thing-names.ts'
import { From } from './watch.tsx'

const NOBODY: Mark[] = []
/** Everything that's only there to say which way a number runs. */
const MARKS = /[\u200e\u200f\u061c\u2066-\u2069]/g

export function ThingAbout({
  of: it,
  title,
  onOpen,
}: {
  of: Thing
  /** Its name, as the page writes it. */
  title: (name: string) => ReactNode
  /** Beside a list: the name leads to its own page. */
  onOpen?: () => void
}) {
  const { owner } = useSaved()
  const { price } = useMoney()
  const { online, now } = useAround()
  const [stars, press] = useStars()
  const [span, setSpan] = useKept<Span>('span', '1D')
  const [touch, setTouch] = useState<Touch>()
  const { data, isError, isFetching, refetch } = useMarketLine(it.id, span)
  const minute = Math.floor(now / MINUTE)
  // biome-ignore lint/correctness/useExhaustiveDependencies: a minute later it ends a minute later
  const line = useMemo(() => data && priceLine(data, it.usd), [data, it.usd, minute])
  const name = nameOf(it)
  const each = touch ? (thenOf(line, touch.at) ?? it.usd) : it.usd
  const from = line?.points[0]?.[1]
  // The list counts a day from every trade, and the line has one point for an hour.
  const by = touch ? from && each / from - 1 : it.thin ? undefined : (moved(it, span) ?? line?.part)
  const says = price(each)
  const head = (
    <>
      <ThingLogo of={it} />
      <span className="sc-what">
        {title(name)}
        {it.code !== it.name && <small>{it.code}</small>}
      </span>
    </>
  )
  return (
    <div className="ta" style={{ '--tint': it.tint } as CSSProperties}>
      <div className="ta-name">
        {onOpen ? (
          <button type="button" onClick={onOpen}>
            {head}
            <Onward size={16} />
          </button>
        ) : (
          <div>{head}</div>
        )}
        <StarButton on={stars.includes(it.id)} name={name} onPress={() => press(it.id)} />
      </div>
      <p className="ta-price">
        <span className="sr-only">{says}</span>
        <Digits signs={[...says.replace(MARKS, '')].map((is) => ({ is }))} still={!!touch} />
      </p>
      <p className="ta-by">
        {by && Math.abs(by) >= 5e-4 ? (
          <>
            <Change by={by}>{signed(by, percent)}</Change>{' '}
            {touch && line ? moment(touch.at, span) : SAID[span]}
          </>
        ) : touch ? (
          moment(touch.at, span)
        ) : it.thin ? (
          t`Hardly traded`
        ) : (
          t`No change`
        )}
      </p>
      <div className="hm-over">
        <BalanceLine
          {...{ line, of: owner, marks: NOBODY, onTouch: setTouch, name: t`Price over time` }}
          says={[says, touch && moment(touch.at, span)].filter(Boolean).join(', ')}
        />
        {!line && (data || isError || !online) && (
          <div className="cn-none">
            {isError && online ? (
              <Again busy={isFetching} onClick={() => void refetch()}>{t`Couldn’t load the line.`}</Again>
            ) : (
              <p>{online ? t`Not enough trades to draw a line.` : t`You’re offline. No chart for now.`}</p>
            )}
          </div>
        )}
      </div>
      <Spans spans={SPANS} span={span} onPick={(s) => [setSpan(s), setTouch(undefined)]} />
      <div className="ta-does">
        <Does of={it} starred={stars.includes(it.id)} onStar={() => press(it.id)} />
      </div>
      <Known of={it} />
    </div>
  )
}

/** What a press can do with it here. What this network doesn't have can be watched, and says where it is. */
function Does({ of: it, starred, onStar }: { of: Thing; starred: boolean; onStar: () => void }) {
  const { id, network } = useSaved()
  const { wallet } = useAroundWallet()
  const open = useOpen()
  const onMainnet = useOpenOn('mainnet')
  const buy = buyOf(it, network)
  if (buy && buy !== 'elsewhere')
    return (
      <Button
        onClick={() => {
          const none = { giveAt: undefined, intoAt: undefined, onto: undefined }
          writeSwap(id, { into: buy, give: undefined, amount: '', ...none })
          open('/swap')
        }}
      >
        <Swap size={20} />
        {t`Buy`}
      </Button>
    )
  return (
    <>
      <Button quiet={starred} onClick={onStar}>
        {starred ? <Starred size={20} /> : <Star size={20} />}
        {starred ? t`On your watchlist` : t`Add to watchlist`}
      </Button>
      {buy === 'elsewhere' && (
        <p className="ta-not">
          {t`Not on Testnet`}
          {onMainnet && (
            <button type="button" onClick={() => [goesDark(), void wallet.turn('mainnet')]}>
              {t`Switch to Mainnet`}
            </button>
          )}
        </p>
      )}
    </>
  )
}

function Known({ of: it }: { of: Thing }) {
  const { rough } = useMoney()
  const { holders = 0 } = it
  const many = new Intl.NumberFormat(locale(), { notation: 'compact' }).format(holders)
  const facts: [string, ReactNode][] = [
    ...(it.rate
      ? [
          [
            it.rate.how === 'lent' ? t`Lent out, it pays` : t`Pays`,
            t`${ltr(percent(it.rate.own, 2))} a year`,
          ] as [string, ReactNode],
        ]
      : []),
    ...(it.volume >= 1 ? [[t`Traded today`, rough(it.volume)] as [string, ReactNode]] : []),
    ...(holders
      ? [[t`Held by`, plural(holders, { one: '# wallet', other: `${many} wallets` })] as [string, ReactNode]]
      : []),
    ...(it.by ? [[t`Made by`, it.by] as [string, ReactNode]] : []),
  ]
  return (
    <dl className="ta-facts">
      {facts.map(([what, is]) => (
        <div key={what}>
          <dt>{what}</dt>
          <dd>{is}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Its page, while the list it's on is on its way. */
export function ThingWaits() {
  const { owner } = useSaved()
  const market = useMarket()
  const { online } = useAround()
  const back = useBack('/explore')
  return (
    <main className="sc sw ta-page" aria-busy={!market.isError && online}>
      <header className="sc-top sw-top">
        <Back onBack={back} />
      </header>
      <div className="ta">
        {market.isError || !online ? (
          <NoPrices />
        ) : (
          <div role="status" aria-label={t`Loading prices`}>
            <div className="ta-name ta-waits">
              <span className="ghost" />
              <span className="ghost" />
            </div>
            <p className="ta-price">
              <span className="ghost" />
            </p>
            <p className="ta-by" />
            <div className="hm-over">
              <BalanceLine
                {...{ line: undefined, of: owner, marks: NOBODY, onTouch: () => undefined, says: '' }}
                name={t`Price over time`}
              />
            </div>
          </div>
        )}
      </div>
    </main>
  )
}

/** What isn't theirs has a page too. The one they hold opens as theirs. */
export function ThingPage({ of: it }: { of: Thing }) {
  const { place } = useSaved()
  const page = useReadTo()
  const back = useBack('/explore')
  return (
    <main ref={page} className="sc sw ta-page">
      <header className="sc-top sw-top">
        <Back onBack={back} />
      </header>
      <ThingAbout of={it} title={(name) => <Title className="">{name}</Title>} />
      {place.friendbot && <From />}
    </main>
  )
}

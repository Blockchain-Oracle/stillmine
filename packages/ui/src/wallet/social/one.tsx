/** One trade: their face on the coin's own line, what it came to, and doing the same. */
import { plural, t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import { AGO, isSteady } from '@stillmine/core/market'
import { soFar, type Trade as Traded } from '@stillmine/core/market/results'
import { percent } from '@stillmine/core/say'
import type { Lately } from '@stillmine/core/social'
import { useMemo } from 'react'
import { useOnline } from '../../data.tsx'
import { Share } from '../../icons/bold-coin.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { Button } from '../../parts.tsx'
import { useMoney, useNow, useSaved, useWallet } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { useOpen } from '../frame.tsx'
import { Graph, Still } from '../market/graph.tsx'
import { handOn } from '../market/more.tsx'
import type { Shown } from '../market/plot.tsx'
import { type Subject, useSubject } from '../market/subject.ts'
import { farSaid } from '../market/theirs.tsx'
import { weaves } from '../market/tint.ts'
import { perpAt, perpOf } from '../perps/at.ts'
import { ThingLogo } from '../thing.tsx'
import { useLately, useLive, useOwn, usePerson, useStranger, whichSwap } from './asks.ts'
import { useCopy } from './copy.tsx'
import { linkTo } from './person.tsx'
import { Stand, type StandOf } from './stand.tsx'
import { Big, Facts } from './threads.tsx'
import {
  agoOf,
  calledOf,
  coinOf,
  DidRow,
  didOf,
  muchOf,
  None,
  type Opens,
  Part,
  SwapRow,
  spanOf,
  swapDid,
  timesSaid,
  toneOf,
  useCents,
} from './words.tsx'

/** What's opened: one of somebody with a page, or a swap from the public record. */
export interface Copied {
  id: string
  who: string
  name?: string | undefined
  coin: string
  kind: Traded['kind']
  up: boolean
  times?: number | undefined
  /** What one cost them, in dollars. */
  from?: number | undefined
  /** In cents. */
  put: number
  at: number
  /** It's over, or it was a sale, so there's nothing to do with them anymore. */
  over: boolean
  trade?: Traded
  swap?: Lately
}
const [HOUR, DAY] = [3_600, 86_400]
/** Everything from there until now fits in it. */
const spanFor = (ago: number) =>
  ago < 0.7 * HOUR ? '1H' : ago < 18 * HOUR ? '1D' : ago < 6 * DAY ? '1W' : ago < 27 * DAY ? '1M' : '1Y'

export function OneTrade({
  who,
  id,
  k,
  onOpen,
  ...p
}: StandOf & { who: string; id: string; k: 'trade' | 'swap'; onOpen: Opens }) {
  const { owner } = useSaved()
  const [ours, mine] = [k === 'trade', who === owner]
  const person = usePerson(who, ours && !mine)
  const own = useOwn(ours && mine)
  const { list, again } = useLive()
  const lately = whichSwap(list, id)
  const theirs = useStranger(who, !ours && !!list && !lately)
  const swap = ours ? undefined : (lately ?? whichSwap(theirs.data?.list, id))
  const is = mine ? own.data : person.data === 'gone' ? undefined : person.data
  const trade = is && [...is.open, ...is.done].find((x) => x.id === id)
  const online = useOnline()
  const one = useMemo((): Copied | undefined => {
    if (swap) {
      const { coin, bought, usd, units } = swap
      return {
        ...{ id, who, coin, kind: 'coin', up: true, from: units ? usd / units : undefined },
        ...{ put: Math.round(usd * 100), at: swap.at, over: !bought, swap },
      }
    }
    if (!trade) return undefined
    const { coin, kind, up, times, from, put } = trade
    return {
      ...{ id, who, name: is?.name, coin, kind, up, times, from, put, trade },
      ...{ at: trade.closed ?? trade.opened, over: trade.closed !== undefined },
    }
  }, [swap, trade, is, id, who])
  if (one) return <One of={one} mine={mine} copied={is?.copied[id] ?? 0} {...{ onOpen }} {...p} />
  const waits = ours ? !(is || person.data || person.isError) : !list || theirs.isLoading
  return (
    <Stand {...p}>
      {waits && online ? (
        <Still label={t`Getting this trade`} />
      ) : (
        <None
          title={online ? t`This trade isn’t shown anymore` : t`No connection`}
          text={online ? t`It’s older than what we keep, or they took their page down.` : ''}
        >
          <Button quiet onClick={() => (ours ? void person.refetch() : again())}>{t`Try again`}</Button>
        </None>
      )}
    </Stand>
  )
}

function One({
  of: x,
  mine,
  copied,
  onOpen,
  ...p
}: StandOf & { of: Copied; mine: boolean; copied: number; onOpen: Opens }) {
  const { of: subject, waits } = useSubject(x.coin)
  if (subject) return <Its key={x.id} {...{ of: x, subject, mine, copied, onOpen }} {...p} />
  return (
    <Stand {...p}>
      <Who of={x} mine={mine} onOpen={onOpen} coin={x.coin.split(':')[0] ?? ''} />
      {waits ? <Still label={t`Loading prices`} /> : <None title={t`No price right now`} />}
    </Stand>
  )
}

function Who({ of: x, mine, coin, onOpen }: { of: Copied; mine: boolean; coin: string; onOpen: Opens }) {
  const now = useNow(30_000) / 1_000
  const did = x.swap
    ? swapDid(x.swap, coin)
    : [x.trade && didOf(x.trade, coin), timesSaid(x)].filter(Boolean).join(', ')
  return (
    <button
      type="button"
      className="so-head"
      data-small=""
      onClick={() => onOpen(mine ? { k: 'me' } : { k: 'person', who: x.who })}
    >
      <Face of={x.who} name={x.name} size={46} />
      <span>
        <b>{mine ? t`You` : calledOf(x.who, x.name)}</b>
        <small>{`${did}, ${agoOf(x.at, now)}`}</small>
      </span>
      <Onward size={18} />
    </button>
  )
}

function Its({
  of: x,
  subject,
  mine,
  copied,
  onOpen,
  ...p
}: StandOf & { of: Copied; subject: Subject; mine: boolean; copied: number; onOpen: Opens }) {
  const { it, listed } = subject
  const { network, owner } = useSaved()
  const { prefs } = useWallet()
  const { price } = useMoney()
  const { plus, plain } = useCents()
  const open = useOpen()
  const now = useNow(30_000) / 1_000
  const { list: swaps, at } = useLive()
  const { list: did } = useLately()
  const name = coinOf(it)
  const { trade, swap } = x
  const its = prefs.copies?.findLast((c) => c.trade === x.id && c.person === x.who && c.network === network)
  const copy = useCopy({ of: x, subject, mine, its, pane: !!p.pane })
  const v = trade && (x.over ? trade.won : soFar(trade, it.usd))
  const them = calledOf(x.who, x.name)
  const face = { of: x.who, name: x.name }
  // biome-ignore lint/correctness/useExhaustiveDependencies: all of it is in `x`
  const dots = useMemo((): (Shown & { says: string })[] => {
    const from = trade?.opened ?? x.at
    const says = trade ? t`${them} went in here` : x.over ? t`${them} sold here` : t`${them} bought here`
    const all: (Shown & { says: string })[] = [
      {
        id: 'in',
        at: from * 1_000,
        usd: x.from,
        way: x.up && !(swap && x.over) ? 'bought' : 'sold',
        says,
        face,
      },
      ...(trade?.closed
        ? [
            {
              id: 'out',
              at: trade.closed * 1_000,
              usd: trade.to,
              way: x.up ? ('sold' as const) : ('bought' as const),
              says: t`${them} went out here`,
              face,
            },
          ]
        : []),
      ...(its
        ? [
            {
              id: 'mine',
              at: its.at,
              way: 'bought' as const,
              says: t`You copied it here`,
              face: { of: owner },
            },
          ]
        : []),
    ]
    return all.map((d) => ({ ...d, wide: 22 })).sort((a, b) => a.at - b.at)
  }, [x, its, them, owner])
  const began = trade?.opened ?? x.at
  const others = (swaps ?? []).filter((s) => s.who !== x.who && s.id !== x.id)
  const same = (did ?? [])
    .filter((d) => d.trade.coin === x.coin && d.trade.id !== x.id && d.address !== owner)
    .slice(0, 4)
  const near = others.filter((s) => s.coin === x.coin).slice(0, 4)
  const more = [
    ...(x.swap
      ? []
      : same.map((d) => <DidRow key={d.address + d.trade.id} of={d} at={now} onOpen={onOpen} />)),
    ...near.map((s) => <SwapRow key={s.id} of={s} {...{ at, onOpen }} />),
  ].slice(0, 5)
  const perp = x.kind === 'perp' ? perpOf(network, it) : undefined
  const bought = x.kind === 'coin'
  const record = swap?.hash
    ? `${NETWORKS.mainnet.explorer}/tx/${swap.hash}`
    : trade?.hash && `${NETWORKS[network].explorer}/tx/${trade.hash}`
  const far = x.from && it.usd ? it.usd / x.from - 1 : undefined
  const costs = far !== undefined && `${price(it.usd)}, ${farSaid(far)}`
  const part = v !== undefined && x.put ? percent(Math.abs(v) / x.put, Math.abs(v) < x.put / 10 ? 1 : 0) : ''
  const link = record && (
    <a href={record} target="_blank" rel="noreferrer">
      {t`See it on Stellar`}
      <Onward size={14} />
    </a>
  )
  return (
    <Stand
      {...p}
      style={weaves(it.tint)}
      past={
        <>
          <Face of={x.who} name={x.name} size={30} />
          <b>{them}</b>
        </>
      }
      {...{ foot: copy.foot, grown: copy.grown, box: copy.box, onShut: copy.onShut }}
      tools={
        trade && (
          <button
            type="button"
            className="cp-tool"
            aria-label={t`Share`}
            onClick={() => handOn(linkTo(x.who, x.id))}
          >
            <Share size={23} />
          </button>
        )
      }
    >
      <Who of={x} {...{ mine, onOpen }} coin={swap ? muchOf(swap.units, it.code) : name} />
      {copy.kept ? (
        <div className="so-big" data-words="">
          <b>{t`You still have yours`}</b>
          <p>{v === undefined ? '' : v < 0 ? t`They lost ${plain(v)}.` : t`They made ${plain(v)}.`}</p>
        </div>
      ) : (
        trade &&
        x.over &&
        v !== undefined && (
          <Big sum={plus(v)} tone={toneOf(v)}>
            {mine
              ? v < 0
                ? t`lost, ${part} of the ${plain(x.put)} you put in`
                : t`made, ${part} of the ${plain(x.put)} you put in`
              : v < 0
                ? t`lost, ${part} of the ${plain(x.put)} they put in`
                : t`made, ${part} of the ${plain(x.put)} they put in`}
          </Big>
        )
      )}
      <div className="so-graph">
        <ThingLogo of={it} plain />
        <Graph
          {...{ id: it.id, name, usd: it.usd, dots }}
          day={it.ago[AGO.indexOf('1D')] ?? undefined}
          first={it.line ?? NONE}
          ghost={null}
          calm={!!it.on && it.id === it.on && it.on !== 'native'}
          steady={isSteady(it)}
          plain={!listed}
          opens={spanFor(now - began)}
          under
        />
      </div>
      {copied > 0 && (
        <p className="so-copied">
          {plural(copied, { one: 'One person copied it', other: '# people copied it' })}
        </p>
      )}
      {copy.stands}
      <Facts
        all={
          swap
            ? [
                x.from !== undefined && [swap.bought ? t`They bought at` : t`They sold at`, price(x.from)],
                !copy.stands && !!costs && [t`Now`, costs],
                [swap.bought ? t`They bought` : t`They sold`, muchOf(swap.units, it.code)],
                !!link && ([t`Public record`, link] as const),
              ]
            : [
                x.from !== undefined && [
                  bought
                    ? mine
                      ? t`You bought at`
                      : t`They bought at`
                    : mine
                      ? t`You went in at`
                      : t`They went in at`,
                  price(x.from),
                ],
                x.over
                  ? trade?.to !== undefined && [
                      bought
                        ? mine
                          ? t`You sold at`
                          : t`They sold at`
                        : mine
                          ? t`You came out at`
                          : t`They came out at`,
                      price(trade.to),
                    ]
                  : !copy.stands && !!costs && [t`Now`, costs],
                !x.over && [mine ? t`You put in` : t`They put in`, plain(x.put)],
                !x.over &&
                  v !== undefined && [
                    t`So far`,
                    <span key="far" data-tone={toneOf(v)}>
                      {plus(v)}
                    </span>,
                  ],
                x.over && [
                  mine ? t`You held it` : t`They held it`,
                  spanOf((trade?.closed ?? 0) - (trade?.opened ?? 0)),
                ],
                !!link && ([t`Public record`, link] as const),
              ]
        }
      />
      <button
        type="button"
        className="so-coinpage"
        onClick={() => open(perp ? perpAt(perp) : `/coin/${subject.here ?? it.id}`)}
      >
        <ThingLogo of={it} />
        <span>
          <b>{name}</b>
          <small>{perp ? t`Its own page, with Long and Short` : t`Its own page, with Buy and Sell`}</small>
        </span>
        <Onward size={18} />
      </button>
      {more.length > 0 ? (
        <Part title={t`More in ${name}`}>{more}</Part>
      ) : (
        others.length > 0 && (
          <Part title={t`On Stellar just now`}>
            {others.slice(0, 5).map((s) => (
              <SwapRow key={s.id} of={s} {...{ at, onOpen }} />
            ))}
          </Part>
        )
      )}
    </Stand>
  )
}
const NONE: number[] = []

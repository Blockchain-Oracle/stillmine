/** One place to earn, whole: what it brings and has brought, where the money lies, and what a person asks before any goes in. */
import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import { type Lies, WAYS, type WayId } from '@stillmine/core/earn/ways'
import { day, ltr, percent } from '@stillmine/core/say'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Redirect } from 'wouter'
import { useAround } from '../../data.tsx'
import { Clock, Down, Seal, Up } from '../../icons/bold.tsx'
import { Coins, People, Warning } from '../../icons/bold-earn.tsx'
import type { Icon } from '../../icons/few.tsx'
import { Button } from '../../parts.tsx'
import { Back } from '../back.tsx'
import { useHide, useHome, useMoney, useSaved, useStranger } from '../bindings.tsx'
import { Title, Top, useBack, useOpen, useReadTo, useWide } from '../frame.tsx'
import { Note } from '../note.tsx'
import { useMoves } from '../over-time.ts'
import { Unread } from '../pieces.tsx'
import { StrangerFoot } from '../stranger.tsx'
import { useBorrowing } from './borrowing.ts'
import { Go } from './facts.tsx'
import { namesOf } from './names.ts'
import { Days, Hill, Tank, Weeks } from './pictures.tsx'
import { type Place, usePlaces } from './places.ts'
import { useTrays } from './trays-open.tsx'
import { WayLogo } from './way-logo.tsx'
import { yearOf } from './year.ts'
import '../swap/swap.css'
import '../market/page.css'
import '../market/trade.css'
import '../perps/perps.css'
import './places.css'

const DAY = 86_400_000
/** Read this far, the large rate is out of sight, so it moves up beside the name. In pixels. */
const PAST = 60
/** Fewer days than this stand beside each other. More of them are a line. */
const FEW = 12
/** A name longer than this is written smaller, and takes two lines on the narrowest screens. */
const LONG_NAME = 19
const isWay = (id: string): id is WayId => Object.hasOwn(WAYS, id)

export function WayPage({ id, top }: { id: string; top?: ReactNode }) {
  if (!isWay(id)) return <Redirect to="/earn" replace />
  return <One key={id} {...{ id, top }} />
}

function One({ id, top }: { id: WayId; top: ReactNode }) {
  const { network, guard } = useSaved()
  const { online, now } = useAround()
  const { money, price } = useMoney()
  const hide = useHide()
  const page = useReadTo()
  const foot = useRef<HTMLElement>(null)
  const back = useBack('/earn')
  const open = useOpen()
  const wide = useWide()
  const stranger = useStranger()
  const { data: home } = useHome()
  const { places, known, busy, again } = usePlaces()
  const b = useBorrowing()
  const p = places[id]
  const names = namesOf(id, network)
  const moves = useMoves(home)
  const minute = Math.floor(now / 60_000) * 60_000
  const year = useMemo(
    () => (guard && p.units > 0n ? yearOf([p], moves.data, guard, minute) : undefined),
    [p, moves.data, guard, minute],
  )
  const works = (p.how === 'pool' || p.how === 'vault') && (p.rate ?? 0) > 0.001
  const trays = useTrays({
    page,
    foot,
    b,
    place: p,
    rests: p.how === 'pool' || p.how === 'vault' ? 'in' : undefined,
  })
  const [past, setPast] = useState(false)
  useEffect(() => {
    const el = page.current
    if (!el) return
    const read = () => setPast(el.scrollTop > PAST)
    el.addEventListener('scroll', read, { passive: true })
    return () => el.removeEventListener('scroll', read)
  }, [page])

  const said = p.now
  const rate = p.rate
  const loses = (rate ?? 0) < 0
  const pot = id === 'pot'
  // Too young for a year's rate, and it does have a worth.
  const share = said?.counts === 'worth' ? said.days.at(-1)?.[1] : undefined
  const has = p.units > 0n
  const chart =
    said && said.counts === 'weeks' ? (
      <Weeks of={said.days} />
    ) : said && said.counts === 'worth' && said.days.length >= FEW ? (
      <Hill of={said.days} says={p.how === 'coin' || p.way.holds ? 'bill' : 'share'} />
    ) : said && said.counts === 'rate' && said.days.length > 1 ? (
      said.days.length < FEW ? (
        <Days of={said.days} />
      ) : (
        <Hill of={said.days} says="rate" />
      )
    ) : null
  const explains = said && since(id, p, network)
  const on = p.how === 'look' ? 'mainnet' : network
  const record = p.way.at.includes(':')
    ? `${NETWORKS[on].explorer}/asset/${p.way.at.replace(':', '-')}`
    : `${NETWORKS[on].explorer}/contract/${p.way.at}`
  const acts = (
    <Go place={p}>
      {has && p.how !== 'coin' && (
        <Button quiet disabled={!online} onClick={() => trays.change('out')}>
          {t`Take out`}
        </Button>
      )}
      <Button
        disabled={!online || !p.open || (p.how !== 'coin' && !works && !pot)}
        onClick={() => (p.how === 'coin' ? open(`/coin/${p.way.holds}`) : trays.change('in'))}
      >
        {p.how === 'coin' ? (has ? t`Buy or sell` : t`Buy`) : t`Put in`}
      </Button>
    </Go>
  )
  const mine = has && (
    <span className="cp-has">
      <b>{hide(money(p.worth))}</b>
      {year && (
        <small data-tone={year.earned < 0 ? 'out' : 'in'}>
          {year.earned < 0
            ? t`${ltr(`−${hide(money(-year.earned))}`)} lost`
            : t`${ltr(`+${hide(money(year.earned))}`)} earned`}
        </small>
      )}
    </span>
  )
  const rest = stranger ? (
    <StrangerFoot />
  ) : p.how === 'pool' || p.how === 'vault' || p.how === 'coin' ? (
    <>
      {mine}
      {acts}
    </>
  ) : (
    acts
  )
  return (
    <main
      ref={page}
      className="sc cp ea ea-page"
      data-past={past || undefined}
      data-tray={trays.tray || undefined}
    >
      {wide && <Top>{top}</Top>}
      <header className="cp-head">
        <Back onBack={trays.tray ? trays.shut : back} />
        <div className="cp-who">
          <WayLogo id={id} />
          <span className="cp-name">
            <Title className="" long={names.name.length > LONG_NAME}>
              {names.name}
            </Title>
            <small>
              <span>{names.by}</span>
              <span aria-hidden="true">{rate === undefined ? '' : t`${ltr(percent(rate))} a year`}</span>
            </small>
          </span>
        </div>
        <a
          className="cp-tool"
          href={record}
          target="_blank"
          rel="noreferrer"
          aria-label={t`Its public record on Stellar`}
        >
          <Outward />
        </a>
      </header>
      <div className="cp-both">
        <div className="cp-main">
          {!known ? (
            <span role="status" className="sr-only">{t`Reading what it brings`}</span>
          ) : !said && rate === undefined ? (
            <Unread online={online} busy={busy} onAgain={again} />
          ) : (
            <>
              <section className="ea-could">
                <p className="ea-rate" data-tone={loses ? 'out' : undefined}>
                  {rate !== undefined
                    ? ltr(percent(rate).replace('-', '−'))
                    : share === undefined
                      ? '—'
                      : price(share)}
                </p>
                <p className="ea-say">
                  {rate === undefined && share !== undefined
                    ? t`is what one share is worth now`
                    : pot && p.way.by === 'zenex'
                      ? t`a year, since it opened`
                      : p.extra
                        ? t`a year, and ${ltr(percent(p.extra))} of it is a reward until ${day((p.until ?? 0) * 1_000, 'short')}`
                        : t`a year`}
                </p>
              </section>
              {chart}
              {explains && <p className="ea-since">{explains}</p>}
              {said?.where && said.where.length > 0 && (
                <Tank of={said.where} says={(is) => liesAt(is)} name={p.coin === 'native' ? 'xlm' : 'usd'} />
              )}
              <Asks id={id} p={p} />
            </>
          )}
        </div>
        {wide && (
          <aside className="cp-side">
            <div className="cp-card">
              {stranger ? <StrangerFoot /> : (trays.form ?? <div className="cp-does">{acts}</div>)}
            </div>
            {has && (
              <div className="cp-card">
                <h3>{t`You have`}</h3>
                {mine}
                {p.how !== 'coin' && p.how !== 'look' && trays.does !== 'out' && (
                  <Button quiet disabled={!online} onClick={() => trays.change('out')}>
                    {t`Take out`}
                  </Button>
                )}
              </div>
            )}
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
          {trays.form ?? rest}
        </footer>
      )}
      {!wide && <Note />}
    </main>
  )
}

/** To a page outside: the arrow of a row, turned up. */
const Outward = () => (
  <svg width="22" height="22" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">
    <path d="M204,64V168a12,12,0,0,1-24,0V93L72.49,200.49a12,12,0,0,1-17-17L163,76H88a12,12,0,0,1,0-24H192A12,12,0,0,1,204,64Z" />
  </svg>
)

/** What the picture over it shows, in one sentence. */
function since(id: WayId, p: Place, network: 'mainnet' | 'testnet') {
  const said = p.now
  if (!said) return undefined
  const opened = said.since === undefined ? undefined : day(said.since * DAY)
  if (said.counts === 'weeks') return t`What each week did to ${ltr('$100')}`
  if ((id === 'gami' || id === 'gami-xlm') && said.own !== undefined) {
    const own = ltr(percent(said.own))
    return said.more
      ? t`The vault itself grew ${own} a year this month. The rest is paid as rewards`
      : t`It grew ${own} a year this month`
  }
  if (p.way.holds) return t`Its price over the last year. That’s how it pays`
  if (id === 'pot') return undefined
  // On Testnet the pool is older than our own record of it.
  const real = network === 'mainnet' || p.how === 'look'
  return real && opened && id !== 'blend-xlm' ? t`This pool opened on ${opened}` : t`What it paid, day by day`
}
const liesAt = (is: Lies): string =>
  ({
    free: () => t`can come out now`,
    lent: () => t`is lent out`,
    waits: () => t`waits in its account`,
    templar: () => t`at ${'Templar'}`,
    spectra: () => t`at ${'Spectra'}`,
    other: () => t`in other places`,
  })[is]()

interface Ask {
  of: Icon
  says: string
  more?: string | undefined
  /** One key alone rules it, or money can be lost here. */
  red?: true
}
function Asks({ id, p }: { id: WayId; p: Place }) {
  const { network } = useSaved()
  const { money } = useMoney()
  const asks = ((): Ask[] => {
    if (p.way.holds) {
      const costs = p.now?.costs ?? []
      // What it costs for about as much as they have, or for a little.
      const near =
        [...costs].sort((a, b) => Math.abs(a[0] - p.worth) - Math.abs(b[0] - p.worth))[0] ?? costs[0]
      return [
        {
          of: Clock,
          says: t`Sell it any time`,
          more:
            near && t`${money(near[0]).replace(/[.,]00/, '')} in and out again costs about ${money(near[1])}`,
        },
        { of: People, says: t`3 of 5 people can freeze it`, more: t`Etherfuse can also take a coin back` },
        {
          of: Warning,
          says: t`What can go wrong`,
          more: t`It only earns while Etherfuse keeps the bills it sold you`,
        },
      ]
    }
    if (id === 'pot') {
      const at = namesOf(id, network).short
      const { traders, trades, since, all } = p.now ?? {}
      return [
        { of: Up, says: t`When traders lose, you earn` },
        {
          ...{ of: Down, red: true },
          says: t`When they win, you lose`,
          more: t`You can lose some of it, or all of it`,
        },
        ...(p.way.by === 'noether'
          ? [
              {
                of: Clock,
                says: t`It stays in for half an hour`,
                more: t`After that it comes out any time. It keeps ${ltr(percent(p.keeps || 0.003))} each way`,
              },
            ]
          : []),
        ...(traders && trades
          ? [
              {
                of: People,
                says: t`${traders} traders, ${new Intl.NumberFormat().format(trades)} trades`,
                more:
                  since && all
                    ? t`Since it opened on ${day(since * DAY)}. ${money(Math.round(all)).replace(/[.,]00/, '')} is in the pot`
                    : undefined,
              },
            ]
          : []),
        { of: Warning, says: t`One key owns this market`, more: t`${at} holds that key`, red: true },
      ]
    }
    if (p.way.by === 'gami')
      return [
        { of: Clock, says: t`Take it out any time`, more: t`At once, up to what lies free in it` },
        { of: People, says: t`One key can change it`, more: t`Gami Labs holds that key`, red: true },
        id === 'gami'
          ? { of: Coins, says: t`It keeps ${ltr('10%')} of what it earns` }
          : {
              of: Coins,
              says: t`It’s paid in Lumens`,
              more: t`What they’re worth in dollars goes up and down`,
            },
        {
          of: Warning,
          says: t`What can go wrong`,
          more: t`It also lends on other networks. A loss there is a loss here`,
        },
      ]
    return [
      {
        of: Clock,
        says: t`Take it out any time`,
        more:
          id === 'blend-xlm'
            ? t`If all of it is lent out, you wait until somebody pays back`
            : t`If every dollar is lent out, you wait until somebody pays back`,
      },
      { of: Seal, says: t`It stays in your name`, more: t`Only your wallet can take it out` },
      {
        of: People,
        says: t`4 of 7 people can change the pool`,
        more: t`YieldBlox’s council signs together`,
      },
      {
        of: Warning,
        says: t`What can go wrong`,
        more: t`Lumens falls so fast that loans aren’t covered any more`,
      },
    ]
  })()
  return (
    <ul className="ea-asks">
      {asks.map(({ of: Its, says, more, red }) => (
        <li key={says} data-red={red}>
          <Its size={22} />
          <span>
            <b>{says}</b>
            {more && <small>{more}</small>}
          </span>
        </li>
      ))}
    </ul>
  )
}

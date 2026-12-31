/** Somebody: how their month went, what they have open, and what they finished. Whoever isn't on Stillmine has swaps. */
import { plural, t } from '@lingui/core/macro'
import type { Trade } from '@stillmine/core/market/results'
import { type Lately, PERSON_LINK, type Person } from '@stillmine/core/social'
import { type ReactNode, useMemo, useState } from 'react'
import { useOnline } from '../../data.tsx'
import { EyeOff } from '../../icons/bold.tsx'
import { Dots, Share } from '../../icons/bold-coin.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow, useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { useOpen } from '../frame.tsx'
import { site } from '../link.ts'
import { handOn } from '../market/more.tsx'
import { note } from '../note.tsx'
import { Sheet } from '../sheet.tsx'
import { ThingLogo, useThingPage } from '../thing.tsx'
import { type Its, useFollows, useLive, usePerson, useStranger, useThing } from './asks.ts'
import { FollowButton } from './following.tsx'
import { Stand, type StandOf } from './stand.tsx'
import { Facts, Month, Swaps } from './threads.tsx'
import { calledOf, coinOf, Ghosts, None, type Opens, Part, SwapRow, TradeRow, useCents } from './words.tsx'

/** So many rows, and one more only when it's the last. */
const SHOWN = 6
/** With fewer than this there's nothing to hang on a line. */
const FEW = 4

export const Head = ({
  who,
  name,
  under,
  children,
}: {
  who: string
  name?: string | undefined
  under: string
  children?: ReactNode
}) => (
  <div className="so-head">
    <Face of={who} name={name} size={64} />
    <span>
      <b>{calledOf(who, name)}</b>
      <small>{under}</small>
    </span>
    {children}
  </div>
)
export const fansOf = (n: number) =>
  n ? plural(n, { one: '# follows', other: '# follow' }) : t`Nobody follows yet`

export function List({
  title,
  all,
  cap = SHOWN,
}: {
  title: string
  all: readonly ReactNode[]
  cap?: number
}) {
  const [open, setOpen] = useState(false)
  if (!all.length) return null
  const whole = open || all.length <= cap + 1
  return (
    <Part title={title}>
      {whole ? all : all.slice(0, cap)}
      {!whole && (
        <button type="button" className="so-all" onClick={() => setOpen(true)}>
          {t`Show all ${all.length}`}
        </button>
      )}
    </Part>
  )
}
/** Everything somebody did, one under the other. */
export function Trades({
  of: { address, done, open },
  at,
  onOpen,
}: {
  of: Pick<Person, 'address' | 'done' | 'open'>
  at: number
  onOpen: Opens
}) {
  const row = (x: Trade) => (
    <TradeRow key={x.id} of={x} at={at} onPress={() => onOpen({ k: 'trade', who: address, id: x.id })} />
  )
  return (
    <>
      <List title={t`Open now`} all={[...open].reverse().map(row)} />
      <List title={t`Finished`} all={[...done].reverse().map(row)} />
    </>
  )
}

/** The three dots of somebody's page. */
function Menu({ who, name, onGone }: { who: string; name: string; onGone: () => void }) {
  const { wallet } = useAroundWallet()
  const { has, press } = useFollows()
  const [open, setOpen] = useState(false)
  const shut = () => setOpen(false)
  return (
    <>
      <button
        type="button"
        className="cp-tool"
        aria-label={t`More about ${name}`}
        onClick={() => setOpen(true)}
      >
        <Dots size={23} />
      </button>
      <Sheet
        of={
          open
            ? {
                ...{ name, view: 'person' },
                children: (
                  <div className="cp-mores">
                    <button type="button" className="cp-more" onClick={() => [shut(), handOn(linkTo(who))]}>
                      <Share size={22} />
                      <span>
                        <b>{t`Share`}</b>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="cp-more"
                      onClick={() => {
                        shut()
                        if (has(who)) press(who)
                        void wallet.prefer((p) => ({
                          unseen: [...(p.unseen ?? []).filter((x) => x !== who), who],
                        }))
                        note(t`You won’t see ${name} anymore`)
                        onGone()
                      }}
                    >
                      <EyeOff size={22} />
                      <span>
                        <b>{t`Don’t show ${name} to me`}</b>
                      </span>
                    </button>
                  </div>
                ),
              }
            : undefined
        }
        onClose={shut}
      />
    </>
  )
}
/** `id`: one trade of theirs. */
export const linkTo = (who: string, id?: string) =>
  `${site}${PERSON_LINK}${who}${id ? `/${encodeURIComponent(id)}` : ''}`

export function OnePerson({ who, onOpen, ...p }: StandOf & { who: string; onOpen: Opens }) {
  const { data, isError, refetch } = usePerson(who)
  const { owner } = useSaved()
  const { has } = useFollows()
  const at = useNow(30_000) / 1_000
  const online = useOnline()
  // Whoever has no page here may still trade on Stellar, where everybody can see it.
  const gone = data === 'gone'
  const theirs = useStranger(who, gone)
  const is = gone ? undefined : data
  const name = calledOf(who, is?.name)
  const past = (
    <>
      <Face of={who} name={is?.name} size={30} />
      <b>{name}</b>
    </>
  )
  const year = theirs.data?.since && new Date(theirs.data.since * 1_000).getFullYear()
  const under = is ? fansOf(is.fans) : !gone ? '' : year ? t`On Stellar since ${`${year}`}` : t`On Stellar`
  const failed = gone ? theirs.isError && !theirs.data : isError && !data
  const back = p.pane?.onBack ?? (p.pane ? () => undefined : p.onBack)
  return (
    <Stand {...p} past={past} tools={who !== owner && <Menu {...{ who, name }} onGone={back} />}>
      <Head who={who} name={is?.name} under={under}>
        {who !== owner && <FollowButton {...{ who, name }} />}
      </Head>
      {is ? (
        <>
          <Month {...{ done: is.done, open: is.open, sent: is.sent, at }} />
          <Trades of={is} {...{ at, onOpen }} />
        </>
      ) : failed || (!online && !theirs.data) ? (
        <None
          title={online ? t`Stellar didn’t answer` : t`No connection`}
          text={
            online
              ? t`Nothing is wrong with this address.`
              : t`Their trades come from Stellar’s public record.`
          }
        >
          <Button quiet onClick={() => void (gone ? theirs.refetch() : refetch())}>{t`Try again`}</Button>
        </None>
      ) : theirs.data ? (
        <Public list={theirs.data.list} known={has(who)} {...{ who, at, onOpen }} />
      ) : (
        <>
          <div className="so-month so-swung" />
          <Ghosts many={5} label={t`Getting their trades`} />
        </>
      )}
    </Stand>
  )
}

/** Somebody who isn't on Stillmine: what the public record knows. Never what they have, only what they traded. */
function Public({
  list,
  who,
  known,
  at,
  onOpen,
}: {
  /** The newest first. */ list: readonly Lately[]
  who: string
  known: boolean
  at: number
  onOpen: Opens
}) {
  const thing = useThing()
  const pageOf = useThingPage()
  const open = useOpen()
  const { usd, plain } = useCents()
  const { list: live } = useLive()
  const buys = list.filter((s) => s.bought).length
  const sells = list.length - buys
  const sum = list.reduce((n, s) => n + s.usd, 0)
  const big = list.reduce<Lately | undefined>((a, s) => (a && a.usd >= s.usd ? a : s), undefined)
  const what = useMemo(() => {
    const by = new Map<string, { coin: string; usd: number; buys: number; many: number }>()
    for (const s of list) {
      const one = by.get(s.coin) ?? { coin: s.coin, usd: 0, buys: 0, many: 0 }
      by.set(s.coin, { ...one, usd: one.usd + s.usd, buys: one.buys + Number(s.bought), many: one.many + 1 })
    }
    return [...by.values()].sort((a, b) => b.usd - a.usd)
  }, [list])
  const [top] = what
  const others = (coin?: string, most = 4) => {
    const seen = new Set([who])
    return (live ?? [])
      .filter((s) => (!coin || s.coin === coin) && !seen.has(s.who) && seen.add(s.who))
      .slice(0, most)
  }
  const same = top ? others(top.coin) : []
  const near = same.length > 1 ? same : others(undefined, 5)
  const both = (b: number, s: number) =>
    b && s ? t`Bought ${b}, sold ${s}` : b ? t`Bought ${b}` : t`Sold ${s}`
  const coinPage = (it: Its) =>
    open('ago' in it ? pageOf(it as Parameters<typeof pageOf>[0]) : `/coin/${it.id}`)
  const rows = list.map((s) => <SwapRow key={s.id} of={s} own {...{ at, onOpen }} />)
  return (
    <>
      {!list.length ? (
        <None
          title={known ? t`They don’t show their trades anymore` : t`No swaps yet`}
          text={
            known
              ? t`You can stop following them any time.`
              : t`from ${plain(1_000)} up, in the coins on our list`
          }
        />
      ) : list.length < FEW ? (
        rows
      ) : (
        <>
          <Swaps
            {...{ list, at }}
            title={both(buys, sells)}
            text={
              list.length >= 30
                ? t`their last 30 swaps, ${plain(Math.round(sum) * 100)} in all`
                : t`${list.length} swaps, ${plain(Math.round(sum) * 100)} in all`
            }
          />
          <Facts all={[big && [t`Biggest`, t`${usd(big.usd)} of ${coinOf(thing(big.coin))}`]]} />
          <List
            title={t`What they trade`}
            cap={4}
            all={what.map((o) => {
              const it = thing(o.coin)
              return (
                <button key={o.coin} type="button" className="sc-row so-row" onClick={() => coinPage(it)}>
                  <ThingLogo of={it} plain />
                  <span className="sc-what">
                    <b>
                      <span>{coinOf(it)}</span>
                    </b>
                    <small>{both(o.buys, o.many - o.buys)}</small>
                  </span>
                  <span className="wl-worth">
                    <b>{usd(o.usd)}</b>
                    <small>{`${Math.round((o.usd / sum) * 100)}%`}</small>
                  </span>
                </button>
              )
            })}
          />
          <List title={t`Swaps`} all={rows} />
        </>
      )}
      {!!near.length && (
        <Part
          title={
            same.length > 1 && top ? t`Others trading ${coinOf(thing(top.coin))}` : t`On Stellar just now`
          }
        >
          {near.map((s) => (
            <SwapRow key={s.id} of={s} {...{ at, onOpen }} />
          ))}
        </Part>
      )}
    </>
  )
}

/**
 * From the yes to the end, in the same drawer. The coin on the line is where the money really is: it only gets to the
 * other side once that side's own record has it.
 */
import { t } from '@lingui/core/macro'
import { lasts, toStellar } from '@stillmine/core/across/circle'
import { OTHERS, TIME, USDC } from '@stillmine/core/config'
import {
  type Action,
  look,
  needsLastLook,
  type Out,
  type Swap,
  TODAY,
  gave as tookOf,
  wayOn,
  whyFailed,
} from '@stillmine/core/flow'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { clock } from '@stillmine/core/read/view'
import { ltr } from '@stillmine/core/say'
import { fixOf, ON_ITS_WAY, short, WHY, whyOf } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { drop, kept } from '../across/kept.ts'
import { comingAtKey } from '../across/keys.ts'
import { ByHand, RecordThere } from '../across/records.tsx'
import { useAroundWallet, useHome, useNow, useSaved, useWaited, useWallet } from '../bindings.tsx'
import { useOpen } from '../frame.tsx'
import { tap } from '../landing.ts'
import { brief, codeOf } from '../pieces.tsx'
import { Details, OnRecord, TextButton } from '../pieces-more.tsx'
import type { Ends, Goes } from './crossing.tsx'
import { Address, Foot, Line, Lines, Moving, many, Way } from './deal.tsx'
import { useSwapDraft, writeSwap } from './draft.ts'
import { fixSwap, whySwap } from './says.ts'
import { nameOf, type Sides } from './sides.ts'

/** The phone gives a small tap when it lands while they're looking, and not when they open it later. */
export function useTap(over: boolean) {
  const was = useRef(over)
  useEffect(() => {
    if (over && !was.current) tap()
    was.current = over
  }, [over])
}

/** Everything these pages have in common. `big`: the amount, or what they should know first. */
export const View = ({
  sides,
  state,
  done,
  big,
  says,
  good,
  children,
}: {
  sides: Sides | Ends
  state: Goes
  done: number
  big: string
  says?: ReactNode
  good?: boolean
  children: ReactNode
}) => (
  <div className="ck">
    <Moving of={sides} {...{ done, state }} />
    <p className="go-says" data-done={good || undefined} role="status">
      <b style={/ /.test(big) ? undefined : ({ '--n': big.length } as CSSProperties)}>{big}</b>
      {says && <span>{says}</span>}
    </p>
    {children}
  </div>
)

export function Going({ id, onClose }: { id: string; onClose: () => void }) {
  const { wallet } = useAroundWallet()
  const { actions } = useWallet()
  const a = actions.find((x) => x.id === id)
  // After a reload, what this device saved takes a moment longer than the page.
  const [looked, setLooked] = useState(false)
  useEffect(() => void wallet.catchUp().then(() => setLooked(true)), [wallet])
  if (a?.what.kind === 'swap') return <Swapping {...{ a, onClose }} what={a.what} />
  if (a?.what.kind === 'out') return <Leaving {...{ a, onClose }} what={a.what} />
  return looked ? <Lost onClose={onClose} /> : <div className="ck ck-waits" />
}

export function Lost({ onClose }: { onClose: () => void }) {
  const [, go] = useLocation()
  return (
    <div className="ck">
      <p className="go-says">
        <b>{t`We don’t know this one`}</b>
        <span>{t`Whatever has arrived is in your activity.`}</span>
      </p>
      <Foot>
        <Button onClick={() => go('/activity')}>{t`See your activity`}</Button>
        <TextButton onClick={onClose}>{t`Close`}</TextButton>
      </Foot>
    </div>
  )
}

/** It didn't happen. What to do about it is the first button. */
function Stopped({
  a,
  sides,
  title,
  reason,
  fix,
  press,
  again,
  onClose,
}: {
  a: Action
  sides: Sides
  title: string
  reason: string
  fix?: string
  press: string
  again: () => void
  onClose: () => void
}) {
  const now = useNow()
  const on = wayOn(a, now)
  return (
    <View
      {...{ sides }}
      state="stopped"
      done={0}
      big={title}
      says={[
        title !== reason && `${reason}.`,
        needsLastLook(a) ? t`Your money hasn’t moved.` : t`Your money didn’t move.`,
        a.no && fix,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {a.no?.detail && a.no.detail !== TODAY && <Details>{a.no.detail}</Details>}
      <Foot>
        {' '}
        {on ? (
          <>
            <Button onClick={again}>{press}</Button>
            <TextButton onClick={onClose}>{t`Close`}</TextButton>
          </>
        ) : (
          <Button onClick={onClose}>{t`Close`}</Button>
        )}
      </Foot>
    </View>
  )
}
/** Opened again from here: it takes the place of this page, and keeps where that one came from. */
const useReplace = () => {
  const [, go] = useLocation()
  return (to: string) => go(to, { replace: true, state: window.history.state })
}

/** What a swap gave and brought, once it's over. `unread`: only Stellar's own record can say, and it isn't here yet. */
export function useCameOf(a: Action, w: Swap) {
  const { data: home } = useHome()
  /** Stellar's own record of it. One that only our server speaks of isn't that. */
  const row = home?.history?.rows.find((r) => r.kind === 'swapped' && r.hash === a.end?.hash && !r.unsure)
  // After more than one try, only that record says which of them happened, and so what they gave and got.
  const its = a.tried || a.end?.got === undefined ? row : undefined
  const gave = its?.gave ?? { coin: w.coin, amount: fromUnits(tookOf(w, a.end)) }
  const into = its?.coin ?? w.into
  const got = its?.amount ? toUnits(its.amount) : a.tried ? undefined : a.end?.got
  const unread = a.state === 'done' && !!a.tried && !row
  return { gave, into, got, unread }
}

function Swapping({ a, what: w, onClose }: { a: Action; what: Swap; onClose: () => void }) {
  const { id } = useSaved()
  const { onto } = useSwapDraft(id)
  const [, go] = useLocation()
  const { data: home } = useHome()
  const { online } = useAround()
  const replace = useReplace()
  const now = useNow(500)
  const over = a.state === 'done'
  useTap(over)
  const { gave, into, got, unread } = useCameOf(a, w)
  const sides: Sides = {
    give: { coin: over ? gave.coin.id : w.coin.id, at: 'stellar' },
    get: { coin: over ? into.id : w.into.id, at: 'stellar' },
  }

  if (a.state === 'failed') {
    const why = whyFailed(a)
    return (
      <Stopped
        {...{ a, sides, onClose }}
        title={
          why === 'price-moved' || why === 'no-route'
            ? WHY[why]
            : needsLastLook(a)
              ? ON_ITS_WAY.unsent.title
              : t`Didn’t go through`
        }
        reason={whySwap(a.no ?? { code: why })}
        fix={a.no && fixSwap(a.no)}
        press={
          why === 'price-moved' ? t`See the new price` : why === 'no-route' ? t`Change it` : t`Try again`
        }
        again={() => {
          const { coin, into, moves } = w
          writeSwap(id, {
            ...{ give: coin.id, into: into.id, amount: fromUnits(tookOf(w)), moves, of: a.id },
            ...{ giveAt: undefined, intoAt: undefined },
          })
          // The next one takes this one's number while this one could still happen, so only one of the two ever does.
          replace(why === 'no-route' ? '/swap' : '/swap/check')
        }}
      />
    )
  }
  if (over) {
    // Once their money was read after it.
    const read = home && a.end && home.block >= a.end.block ? home.coins : []
    const has = read.find((c) => c.id === into.id)
    // They swapped it to send it on. It can go once it has been read here.
    const on = has && got && into.id === USDC[a.network] ? onto : undefined
    return (
      <View
        {...{ sides }}
        state="done"
        done={1}
        good
        big={
          got !== undefined
            ? `+${many(got, into.id)}`
            : unread
              ? t`Swapped`
              : t`At least ${many(w.least, w.into.id)}`
        }
        says={unread ? t`Reading what you gave and got from Stellar.` : t`It’s in your wallet`}
      >
        <Lines>
          <Line name={t`You gave`}>{unread ? '—' : many(toUnits(gave.amount), gave.coin.id)}</Line>
          <Line name={t`You have now`}>{has ? many(toUnits(has.amount), into.id) : '—'}</Line>
          <Line name={t`Fee`}>{t`None`}</Line>
        </Lines>
        <Foot>
          {on && (
            <Button
              onClick={() => {
                writeSwap(id, {
                  ...{ giveAt: undefined, intoAt: on, onto: undefined, of: undefined },
                  amount: fromUnits(BigInt(got ?? 0)),
                })
                go('/swap', { replace: true })
              }}
            >{t`Bridge it to ${OTHERS[on].name}`}</Button>
          )}
          <Button quiet={!!on} onClick={onClose}>{t`Done`}</Button>
          {a.end?.hash && <OnRecord network={a.network} hash={a.end.hash} />}
        </Foot>
      </View>
    )
  }
  const seen = look(a, now, online)
  const { title, note } = ON_ITS_WAY[seen]
  const waits = ['offline', 'unsent', 'still'].includes(seen)
  return (
    <View
      {...{ sides }}
      state="moving"
      done={a.sent ? 0.66 : 0.33}
      big={waits ? title : ltr(`${brief(fromUnits(BigInt(w.gets)))}\u00a0${codeOf(w.into.id)}`)}
      says={
        seen === 'still'
          ? t`Stellar hasn’t answered yet. Don’t swap it again until we know. You can close this.`
          : note
      }
    >
      <Way
        steps={[t`Approved`, t`Handed to Stellar`, t`Swapped`]}
        done={a.sent ? 2 : 1}
        waits={['offline', 'unsent', 'away'].includes(seen)}
      />
      <Foot>
        <Button quiet disabled={seen === 'handing'} onClick={onClose}>{t`Close`}</Button>
      </Foot>
    </View>
  )
}

function Leaving({ a, what: w, onClose }: { a: Action; what: Out; onClose: () => void }) {
  const { id } = useSaved()
  const { online } = useAround()
  const replace = useReplace()
  const now = useNow(500)
  const over = a.state === 'done'
  useTap(over)
  const place = OTHERS[w.there].name
  const lands = BigInt(w.amount) - BigInt(w.fee)
  const sides: Sides = { give: { coin: w.coin.id, at: 'stellar' }, get: { coin: w.coin.id, at: w.there } }
  if (a.state === 'failed')
    return (
      <Stopped
        {...{ a, sides, onClose }}
        title={needsLastLook(a) ? ON_ITS_WAY.unsent.title : t`Didn’t go through`}
        reason={a.no ? whyOf(a.no) : WHY[whyFailed(a)]}
        fix={a.no && fixOf(a.no)}
        press={t`Try again`}
        again={() => {
          writeSwap(id, {
            ...{ giveAt: undefined, intoAt: w.there, to: w.to, of: a.id },
            amount: fromUnits(BigInt(w.amount)),
          })
          replace('/swap/check')
        }}
      />
    )
  const facts = (
    <Lines>
      <Line name={t`To`}>
        <Address of={w.to} />
      </Line>
      <Line name={t`Bridge fee`}>{many(w.fee, w.coin.id)}</Line>
    </Lines>
  )
  if (over)
    return (
      <View {...{ sides }} state="done" done={1} big={many(lands, w.coin.id)} says={t`It’s on ${place}`}>
        {facts}
        <Foot>
          <Button onClick={onClose}>{t`Done`}</Button>
          {a.end?.there && <RecordThere at={w.there} hash={a.end.there} />}
        </Foot>
      </View>
    )
  const seen = look(a, now, online)
  const { title, note } = ON_ITS_WAY[seen]
  const left = a.state === 'halfway'
  const late = left && now - a.since > TIME.across
  const waits = !left && ['offline', 'unsent', 'still'].includes(seen)
  return (
    <View
      {...{ sides }}
      state="moving"
      done={left ? 0.62 : 0.24}
      big={waits ? title : late ? t`Taking longer than usual` : many(lands, w.coin.id)}
      says={
        !left
          ? note
          : !online
            ? t`You’re offline. It carries on without you.`
            : late
              ? t`It has left Stellar and can’t get lost. Circle hands it over on ${place}. You can close this.`
              : t`Takes about 30 seconds. You can close this.`
      }
    >
      <Way
        steps={[t`Approved`, t`Left ${'Stellar'}`, t`Arrived on ${place}`]}
        done={left ? 2 : 1}
        waits={['offline', 'unsent', 'away'].includes(seen) || (left && !online)}
      />
      <Foot>
        <Button quiet disabled={seen === 'handing'} onClick={onClose}>{t`Close`}</Button>
        {late && a.mid?.hash && <ByHand from="stellar" hash={a.mid.hash} />}
      </Foot>
    </View>
  )
}

/** Dollars on their way here. Our server follows them, so closing this changes nothing. */
export function ComingIn({ id, onClose, onAgain }: { id: string; onClose: () => void; onAgain: () => void }) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const { data: home } = useHome()
  const { online } = useAround()
  const open = useOpen()
  const now = useNow()
  const q = useQuery({
    queryKey: comingAtKey(network, id),
    queryFn: async ({ signal }) => {
      const is = await server.comingAt(network, id, signal)
      const mine = kept().find((k) => k.id === id && k.network === network)
      if (is || !mine) return is ?? null
      // It has forgotten. It hears again where to look, and the next answer has it.
      const { network: _, ...said } = mine
      await server.announce(network, said)
      throw new Error('It hears it again')
    },
    refetchInterval: ({ state }) =>
      state.data === null || state.data?.state === 'here' || state.data?.state === 'gone' ? false : 3_000,
    ...{ retry: 2, retryDelay: 1_000, meta: { passing: true } },
  })
  const c = q.data
  const row = c?.here ? home?.history?.rows.find((r) => r.hash === c.here && !r.unsure) : undefined
  const over = !!row
  /** Its record is on Stellar, and the history doesn't have it. That's a second, or a history that can't be read. */
  const unread = useWaited(6_000, c?.state === 'here' && !row)
  useTap(over)
  const ended = over || c?.state === 'gone'
  useEffect(() => {
    if (ended) drop(id)
  }, [ended, id])
  if (c === null) return <Lost onClose={onClose} />
  if (!c)
    return (
      <div className="ck ck-waits">
        {(q.isError || !online) && (
          <p className="ck-says" role="status">
            {t`Couldn’t reach our server. What’s on its way waits for it, and can’t get lost.`}
          </p>
        )}
      </div>
    )

  const coin = USDC[network]
  const sides: Sides = { give: { coin, at: c.from }, get: { coin, at: 'stellar' } }
  const place = nameOf(c.from)
  const units = toStellar(BigInt(c.units))
  const facts = (
    <Line name={t`From`}>
      <Address of={c.by} />
    </Line>
  )
  if (row) {
    const got = row.amount === undefined ? units : toUnits(row.amount)
    return (
      <View
        {...{ sides }}
        state="done"
        done={1}
        good
        big={`+${many(got, coin)}`}
        says={t`It’s in your wallet`}
      >
        <Lines>
          {facts}
          <Line name={t`Bridge fee`}>{got === units ? t`None` : many(units - got, coin)}</Line>
        </Lines>
        <Foot>
          <Button onClick={onClose}>{t`Done`}</Button>
          {c.here && <OnRecord network={network} hash={c.here} />}
        </Foot>
      </View>
    )
  }
  if (c.state === 'gone')
    return (
      <View
        {...{ sides }}
        state="stopped"
        done={0}
        big={t`It never left`}
        says={t`Your money is still on ${place}, in ${short(c.by)}.`}
      >
        <Foot>
          <Button onClick={onAgain}>{t`Try again`}</Button>
          <TextButton onClick={onClose}>{t`Close`}</TextButton>
        </Foot>
      </View>
    )
  if (c.waits)
    return (
      <View
        {...{ sides }}
        state="moving"
        done={0.9}
        big={t`Add ${'USDC'} to let it in`}
        says={t`It has left ${place}, and waits until this wallet can hold it. It can’t get lost.`}
      >
        <Foot>
          <Button
            onClick={() => open('/protection/coin', { typed: coin, meant: coin })}
          >{t`Add ${'USDC'}`}</Button>
        </Foot>
      </View>
    )
  const seconds = lasts(c.from, c.quick)
  const left = c.left ?? c.made
  const soon = seconds < 60
  const sent = c.state !== 'asked'
  const late = c.state === 'left' && now - left > (soon ? TIME.across : seconds * 1_500)
  return (
    <View
      {...{ sides }}
      state="moving"
      done={c.state === 'here' ? 0.94 : sent ? 0.55 : 0.16}
      big={late ? t`Taking longer than usual` : many(units, coin)}
      says={
        !online
          ? t`You’re offline. It carries on without you.`
          : unread
            ? t`It’s on Stellar. Your activity shows it in a moment.`
            : !sent
              ? now - left > TIME.across
                ? t`${place} hasn’t shown it yet. If you said no, nothing left. You can close this.`
                : t`We look for it there. You can close this.`
              : late
                ? t`It can’t get lost, and we keep bringing it here. You can close this.`
                : soon
                  ? t`Takes about 30 seconds. You can close this.`
                  : t`${place} takes its time to be sure. It’s here around ${clock(left + seconds * 1_000, now)}. You can close this.`
      }
    >
      <Way
        steps={[t`Approved`, t`Left ${place}`, t`Arrived on ${'Stellar'}`]}
        done={sent ? 2 : 1}
        waits={!online}
      />
      <Foot>
        <Button quiet onClick={onClose}>{t`Close`}</Button>
        {sent &&
          c.hash &&
          (late ? <ByHand from={c.from} hash={c.hash} /> : <RecordThere at={c.from} hash={c.hash} />)}
      </Foot>
    </View>
  )
}

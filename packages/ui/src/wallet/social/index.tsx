/**
 * Social: what everybody on Stellar buys and sells right now, who really does well, and whom they follow. Whatever they
 * press opens as a page on a phone, and beside the list on a computer.
 */
import { t } from '@lingui/core/macro'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useSaved, useStranger, useVisits } from '../bindings.tsx'
import { Kinds } from '../explore/words.tsx'
import { Face } from '../face.tsx'
import { keep, keeps, Title, Top, useBack, useKept, useOpen, useWide } from '../frame.tsx'
import { useBoard, useFollows, useLive, useOwn } from './asks.ts'
import { Board } from './board.tsx'
import { Following } from './following.tsx'
import { Live } from './live.tsx'
import { MyPage } from './me.tsx'
import { OneTrade } from './one.tsx'
import { OnePerson } from './person.tsx'
import type { StandOf } from './stand.tsx'
import { type Opens, pathOf, type Stands, standsAt } from './words.tsx'
import '../swap/swap.css'
import '../explore/explore.css'
import '../market/page.css'
import './social.css'

const TABS = ['live', 'board', 'following'] as const
type Tab = (typeof TABS)[number]
const LEADS: Record<Tab, string> = { live: '/social', board: '/social/board', following: '/social/following' }
const NAMES: Record<Tab, () => string> = {
  live: () => t`Live`,
  board: () => t`Leaderboard`,
  following: () => t`Following`,
}
/** How tall the wallet's own first line is. */
const headOf = (el: HTMLElement) => el.querySelector<HTMLElement>('.wl-top')?.offsetHeight ?? 0
/** So many can stand on top of each other beside the list. */
const DEEP = 12

/** `at`: the address. `top`: the wallet's own first line. */
export function Social({ at, top }: { at: string; top: ReactNode }) {
  const wide = useWide()
  const stands = standsAt(at)
  const tab = TABS.find((k) => LEADS[k] === at)
  if (!stands && !tab) return <Redirect to="/social" replace />
  if (stands && !wide) return <Alone key={at} of={stands} />
  return (
    <Lists
      key={stands ? at : 'lists'}
      tab={tab ?? (stands?.k === 'trade' ? 'following' : 'live')}
      {...{ top, wide }}
      came={stands}
    />
  )
}

/** One thing as a page of its own. */
function Alone({ of }: { of: Stands }) {
  const back = useBack('/social')
  const open = useOpen()
  const [, go] = useLocation()
  return (
    <On
      {...{ of }}
      pane={undefined}
      onBack={back}
      onOpen={(s) => open(pathOf(s))}
      onBoard={() => go(LEADS.board)}
    />
  )
}
function On({ of, onOpen, onBoard, ...p }: StandOf & { of: Stands; onOpen: Opens; onBoard: () => void }) {
  if (of.k === 'me') return <MyPage {...{ onOpen, onBoard }} {...p} />
  if (of.k === 'person') return <OnePerson who={of.who} onOpen={onOpen} {...p} />
  return <OneTrade who={of.who} id={of.id} k={of.k} onOpen={onOpen} {...p} />
}

function Lists({
  tab,
  top,
  wide,
  came,
}: {
  tab: Tab
  top: ReactNode
  wide: boolean
  came: Stands | undefined
}) {
  const page = useRef<HTMLElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const [, go] = useLocation()
  const open = useOpen()
  const { owner } = useSaved()
  const visits = useVisits()
  const stranger = useStranger()
  const { data: own } = useOwn(!visits && !stranger)
  /** What stands beside which list. Another list begins with nothing of theirs open. */
  const [kept, setKept] = useKept<{ tab: Tab; all: Stands[] }>('stands', { tab, all: came ? [came] : [] })
  const stack = kept.tab === tab ? kept.all : []
  const setStack = (all: Stands[]) => setKept({ tab, all })
  const was = useRef(tab)
  const [way, setWay] = useState<'on' | 'back'>()
  if (was.current !== tab) {
    setWay(TABS.indexOf(tab) > TABS.indexOf(was.current) ? 'on' : 'back')
    was.current = tab
  }
  // Coming back finds it read to the same line. Another list starts at its top, and the row of words stays put.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each list
  useLayoutEffect(() => {
    const el = page.current
    const { read } = keeps()
    if (!el) return
    const stuck = (strip.current?.offsetTop ?? 0) - headOf(el)
    el.scrollTo(0, typeof read === 'number' ? read : Math.min(el.scrollTop, Math.max(0, stuck)))
  }, [tab])
  useEffect(() => {
    const el = page.current
    if (!el) return
    const read = () =>
      el.toggleAttribute(
        'data-stuck',
        el.scrollTop > Math.max(4, (strip.current?.offsetTop ?? 0) - headOf(el) - 4),
      )
    read()
    el.addEventListener('scroll', read, { passive: true })
    return () => el.removeEventListener('scroll', read)
  }, [])
  const pick = (to: Tab) => {
    if (to === tab && !came) return page.current?.scrollTo({ top: 0, behavior: 'smooth' })
    keep({ read: page.current?.scrollTop })
    go(LEADS[to])
  }
  const lead = useLead(tab, wide)
  const now = wide ? (stack.at(-1) ?? lead) : undefined
  const onOpen: Opens = (s) => (wide ? setStack([s]) : open(pathOf(s)))
  const pushes: Opens = (s) => setStack([...(stack.length || !lead ? stack : [lead]), s].slice(-DEEP))
  const list = { now, onOpen }
  const mine = now?.k === 'me'
  return (
    <main ref={page} className="sc sw ex so">
      <Top>{top}</Top>
      <Title className="sr-only">{t`Social`}</Title>
      <div ref={strip} className="ex-strip so-strip">
        <Kinds name={t`Social`} all={TABS.map((k) => [k, NAMES[k]()] as const)} now={tab} onPick={pick} />
        {!visits && !stranger && (
          <button
            type="button"
            aria-label={t`My page`}
            aria-pressed={mine || undefined}
            onClick={() => onOpen({ k: 'me' })}
          >
            <Face of={owner} name={own?.name} size={34} />
          </button>
        )}
      </div>
      <div className="ex-both">
        <div className="ex-view" key={tab} data-way={way}>
          {tab === 'live' ? (
            <Live {...list} />
          ) : tab === 'board' ? (
            <Board {...list} />
          ) : (
            <Following {...list} onBoard={() => pick('board')} />
          )}
        </div>
        {now && (
          <aside className="ex-pane" aria-label={t`The one you opened`}>
            <On
              key={pathOf(now)}
              of={now}
              pane={{ onBack: stack.length > 1 ? () => setStack(stack.slice(0, -1)) : undefined }}
              onBack={() => setStack(stack.slice(0, -1))}
              onOpen={pushes}
              onBoard={() => pick('board')}
            />
          </aside>
        )}
      </div>
    </main>
  )
}

/** Beside a list something always stands open: whoever leads it, until they press another. The first one stays. */
function useLead(tab: Tab, wide: boolean): Stands | undefined {
  const { list } = useLive()
  const { places } = useBoard(30)
  const { all } = useFollows()
  const first = useRef<{ tab: Tab; is: Stands }>(undefined)
  if (!wide) return undefined
  if (first.current?.tab !== tab) first.current = undefined
  const [one, best, who] = [list?.[0], places?.[0], all[0]]
  const is: Stands | undefined =
    tab === 'live'
      ? one && { k: 'person', who: one.who }
      : tab === 'board'
        ? places && (best ? { k: 'person', who: best.address } : { k: 'me' })
        : who
          ? { k: 'person', who }
          : best
            ? { k: 'person', who: best.address }
            : places && { k: 'me' }
  if (is && !first.current) first.current = { tab, is }
  return first.current?.is
}

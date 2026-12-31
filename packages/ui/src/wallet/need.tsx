/** The one thing that needs them, first in the sheet. Never two: the most pressing goes first, and the next one after it. */

import { t } from '@lingui/core/macro'
import { TIME, USDC } from '@stillmine/core/config'
import { hasLoan, isClose } from '@stillmine/core/earn/check'
import { paidTo } from '@stillmine/core/flow'
import { toUnits } from '@stillmine/core/money'
import { theirOwn } from '@stillmine/core/read/holdings'
import type { Home } from '@stillmine/core/read/home'
import { clock } from '@stillmine/core/read/view'
import { ltr } from '@stillmine/core/say'
import { CHANGING, changeStopped, mayLeave, placeName, STANDS } from '@stillmine/core/words'
import { type ReactNode, useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { useAround, useOnline } from '../data.tsx'
import { Bell, Page, Seal } from '../icons/bold.tsx'
import { AlertCircle, ChevronRight, Link as LinkMark, WifiOff } from '../icons.tsx'
import { useComing } from './across/coming.ts'
import {
  useAroundWallet,
  useCalled,
  useHealth,
  useHome,
  usePool,
  useSaved,
  useVisits,
  useWaited,
  useWallet,
} from './bindings.tsx'
import { useBringBack } from './bringback.ts'
import { Cross } from './drawn.tsx'
import { closeToSale, useLoan } from './earn/loan.ts'
import { useFollow, useOpen } from './frame.tsx'
import { openAsk, useAsked, useMore } from './link.ts'
import { codeOf, exact, fullDate, Logo, sum } from './pieces.tsx'
import { useOpened } from './protection/own.tsx'
import { coinIn, trouble } from './protection/says.ts'
import { useCollect } from './rounds/collect.tsx'
import { useOurs, useSiteNeed, useVisit } from './sites/visit.tsx'
import { useCanTell } from './told.tsx'

export interface Need {
  id: string
  title: string
  text: string
  /** A coin's logo, or no connection. Words say the rest. */
  mark?: ReactNode
  /** Where it leads, or what it does. Nothing, when there's nothing to press. */
  go?: string | (() => void)
  /** What pressing does, when it stays on this page. */
  does?: string
  busy?: boolean
  /** What's on the page is from before. */
  stale?: boolean
  /** Nothing is wrong and nothing waits, so it's one line. Why is on the page it opens. */
  slim?: boolean
}

/** The product's own idea, as a switch. Pressing it only asks: nothing about a key ever changes by one press. */
export const OldKey = ({ onPress }: { onPress: () => void }) => (
  <button type="button" role="switch" aria-checked="true" className="sc-row sc-need" onClick={onPress}>
    <span className="sc-what">
      <b>{t`Your old key is on`}</b>
      <small>{t`Turn it off to be quantum-safe`}</small>
    </span>
    <span className="sc-toggle" aria-hidden="true" />
  </button>
)

/** Where the old key gets turned off. On a website its own wallet does that, so nothing is typed. */
export function useTurnOff() {
  const { wallet, site, extension } = useAroundWallet()
  const open = useOpen()
  if (extension && extension.place !== 'tab') return () => extension.tab('/bring')
  return () => (site ? [wallet.add(), open('/connect')] : open('/bring'))
}

/** One row that needs them. Back from where it leads finds the page it was on. */
export function One({ of: n }: { of: Need }) {
  const open = useOpen()
  const inside = (
    <>
      {n.mark}
      <span className="sc-what">
        <b>{n.title}</b>
        {!n.slim && <small>{n.text}</small>}
      </span>
      {n.does ? <b>{n.does}</b> : n.go && <ChevronRight size={20} />}
    </>
  )
  const { go } = n
  return go ? (
    <button
      type="button"
      className="sc-row sc-need"
      data-slim={n.slim || undefined}
      disabled={n.busy}
      aria-busy={n.busy}
      onClick={typeof go === 'string' ? () => open(go) : go}
    >
      {inside}
    </button>
  ) : (
    <div className="sc-row sc-need">{inside}</div>
  )
}

/**
 * Its place at the top of the sheet. What's known when the page is drawn is simply there. What turns up later opens its
 * own room, so nothing below it jumps.
 */
export function Place({ id, children }: { id?: string; children?: ReactNode }) {
  // What was last here stays while its room closes.
  const last = useRef({ id, children })
  useEffect(() => {
    if (id) last.current = { id, children }
  })
  const is = id ? { id, children } : last.current
  return (
    <div className="sc-needs" data-open={!!id || undefined} inert={!id} role="status">
      <div>{is.id && <Cross of={is.id}>{is.children}</Cross>}</div>
    </div>
  )
}
const notFully = () => t`Not fully safe yet`
interface Ask extends Need {
  calm?: boolean
  /** What's said over it in place of "Quantum-safe". */
  unsure?: string
  /** This device can't open the wallet anymore. */
  cut?: boolean
}
/** What the wallet itself needs from them, the most pressing first. */
function useAsk(ready: boolean): Ask | undefined {
  const { change, sites } = useWallet()
  const { key } = useSaved()
  // It takes Stellar's whole library, so it waits until Home has been seen.
  const seen = useWaited(4_000)
  const { data: was } = useHealth(false)
  // Being open is over in minutes, so an answer that says so can't wait.
  const { data: h } = useHealth(ready && (seen || !!was?.visit) && !change)
  const ours = useOurs()
  if (change) {
    const says = CHANGING[change.want.kind](change.want)
    const coin = coinIn(change.want)
    const go = coin ? '/protection/coin' : '/protection'
    const mark = coin && <Logo id={coin} code={codeOf(coin)} />
    if (change.stopped)
      return {
        ...{ id: 'stopped', go, text: says.doing },
        title: changeStopped(change.stopped, mayLeave(change)).title,
        unsure: change.stopped.open ? t`Change not finished` : undefined,
      }
    // Before our server has it, or when it's away, closing the wallet would stop it.
    const stay = change.alone || change.step === 'reading' || change.step === 'storing'
    return change.step === 'done'
      ? {
          ...{ id: 'changed', go, mark, title: says.done, text: t`See it`, calm: true },
          // Another wallet's key opens it from here on, and that one is an ordinary key.
          unsure: change.want.kind === 'leave' ? t`Not quantum-safe` : undefined,
        }
      : {
          ...{ id: 'changing', go, mark, title: says.doing, calm: true },
          text: stay ? t`Keep this open` : t`It finishes by itself`,
        }
  }
  const go = '/protection'
  if (h && h.stands !== 'left' && !h.keys.includes(key))
    return {
      ...{ id: 'cut', go, title: t`This device was removed`, text: t`See what you can do`, cut: true },
      unsure: h.stands === 'open' || h.stands === 'loose' ? notFully() : undefined,
    }
  // Opened from here, it has a row of its own, with the time that's left.
  // If closing it doesn't work, their passkey can still do it, as with any other trouble.
  const stuck = sites?.visit?.stuck
  if (ours && !stuck) return undefined
  const wrong = trouble(h, stuck) ?? (h?.stands === 'left' ? STANDS.left : undefined)
  if (!h || !wrong) return undefined
  return {
    ...{ id: h.stands, go, title: wrong.title, text: wrong.fix },
    unsure:
      h.stands === 'open'
        ? t`Change not finished`
        : h.stands === 'loose'
          ? notFully()
          : h.stands === 'left'
            ? t`Not quantum-safe`
            : undefined,
  }
}

/** What stands under the wallet's name in place of "Quantum-safe". */
export function useUnsure(home?: Home): string | undefined {
  const ask = useAsk(!!home?.opened && !home.oldKey)
  return useOpened() ? t`Not quantum-safe right now` : ask?.unsure
}

/** Everything waiting for the person, for Home and the top of Activity. `first`: the good news goes before it. */
export function useNeeds(home?: Home, first?: boolean) {
  const { actions, change, prefs } = useWallet()
  const { told } = prefs
  const { network, words, asked } = useSaved()
  const visits = useVisits()
  const there = !!home?.opened && !first
  const settled = there && !visits
  const ask = useAsk(settled && !home.oldKey)
  const opened = useOpened()
  const { data: h } = useHealth(false)
  const loans = hasLoan(usePool().data)
  // Its prices take Stellar's whole library too.
  const seen = useWaited(4_000)
  const { loan, sides } = useLoan(settled && seen && loans)
  return {
    /** The price is close to the one at which some of what they put down is sold. */
    close: loans && !!sides && isClose(loan, sides),
    stuck: actions.find((a) => a.state === 'halfway' && a.stuck),
    // One that's still being handled has its own row. This is for money nobody is looking after.
    left: home?.leftovers?.find((l) => !actions.some((a) => a.job.onward?.helper === l.helper)),
    warn: there && home.oldKey && home.coins.some((c) => toUnits(c.amount) > 0n),
    ask,
    /** What stands over it in place of "Quantum-safe". */
    unsure: opened ? t`Not quantum-safe right now` : ask?.unsure,
    /** They were asked for a backup on a page of its own, and put it off. */
    backup: settled && !home.oldKey && !words && !!asked,
    /** They have backup words, or it can't be told here. */
    saved: !!words,
    /** Money of their own is here, and nobody has asked them for a backup yet. Anything wrong with the wallet goes first. */
    due: settled && !home.oldKey && !!h && !ask && !change && !words && !asked && theirOwn(home, network),
    /** Money of their own came, so they know what it would be about. Asked once, ever. */
    untold: settled && !told && theirOwn(home, network),
  }
}

function useClose({ close }: ReturnType<typeof useNeeds>): Need | undefined {
  const [, go] = useLocation()
  return close
    ? { ...closeToSale(), go: () => go('/earn', { state: { half: 'borrow', asks: Date.now() } }) }
    : undefined
}

/** Money that's still theirs, and isn't where they think: a payment nobody took, or some at a one-time address. */
function useStray({ stuck, left }: ReturnType<typeof useNeeds>) {
  const follow = useFollow()
  const called = useCalled()
  const online = useOnline()
  const { busy, problem, elsewhere, bring } = useBringBack()
  if (stuck)
    return {
      id: stuck.id,
      title: t`${called(paidTo(stuck.what))} didn’t take ${sum(stuck.what)}`,
      text: t`It’s still yours. Finish it, or bring it back`,
      go: () => follow(stuck.id),
    }
  if (!left) return undefined
  return {
    id: left.helper,
    title: t`${ltr(`${exact(left.xlm)} XLM`)} is at a safe address of yours`,
    text: elsewhere
      ? t`Another device sent this. Bring it back from there.`
      : (problem ?? (busy ? t`Bringing it home` : t`Bring it home`)),
    ...(online && !elsewhere && { go: () => void bring(left), busy }),
  }
}

/** We can't say how it stands now, only how it stood. */
function useConnection(): Need | undefined {
  const q = useHome()
  const { online, now } = useAround()
  const { network } = useSaved()
  const { prefs } = useWallet()
  // A fresh answer usually takes less than this. Said any sooner, the line would only flicker.
  const waited = useWaited(2_000)
  if (!q.data) return undefined
  const text = t`This is from ${clock(q.dataUpdatedAt, now)}`
  const mark = <WifiOff size={24} />
  if (!online || q.fetchStatus === 'paused') return { id: 'offline', mark, text, title: t`You’re offline` }
  if (q.isError)
    return prefs.servers?.[network]
      ? {
          ...{ id: 'theirs', mark, title: t`Your server isn’t answering`, go: '/settings/network' },
          text: `${text}. ${t`Go back to ours`}`,
        }
      : {
          ...{ id: 'silent', mark, text, title: t`Couldn’t reach Stellar`, does: t`Try again` },
          ...{ go: () => void q.refetch(), busy: q.isFetching },
        }
  return waited && now - q.dataUpdatedAt > TIME.old
    ? { id: 'slow', mark, text, title: t`Still trying to reach Stellar` }
    : undefined
}

/** Dollars from another network. Where they've got to is on their own page. */
function useOnItsWay(): Need | undefined {
  const open = useOpen()
  const { network } = useSaved()
  const [c] = useComing()
  if (!c) return undefined
  // Circle counts dollars to six places.
  const amount = ltr(`${exact(BigInt(c.units) * 10n)}\u00a0USDC`)
  return {
    id: c.id,
    mark: <Logo id={USDC[network]} code="USDC" />,
    title: t`${amount} is coming from ${placeName(c.from)}`,
    text: c.waits ? t`Add ${'USDC'} to let it in` : t`It finishes by itself`,
    go: () => open(`/coming/${c.id}`),
  }
}

/** The one row on Home. Something wrong goes before something waiting. */
function useNeed(needs: ReturnType<typeof useNeeds>, home?: Home) {
  const called = useCalled()
  const link = useAsked()
  const more = useMore()
  const connection = useConnection()
  const stray = useStray(needs)
  const { ask, warn, backup } = needs
  const close = useClose(needs)
  const coming = useOnItsWay()
  const site = useSiteNeed()
  const visit = useVisit()
  const tells = useCanTell(needs.untold)
  const visits = useVisits()
  const { wallet } = useAroundWallet()
  const unpaid = useCollect()
  if (connection) return connection
  if (warn) return undefined
  if (visits)
    return {
      ...{ id: 'make', mark: <Seal size={24} />, go: () => wallet.add() },
      ...{ title: t`Make your Mainnet wallet`, text: t`Your Testnet wallet stays as it is` },
    }
  if (ask && !ask.calm) return ask
  // A site waits for an answer, and its page is open right now.
  if (site) return site
  if (visit) return visit
  if (close) return close
  if (stray) return stray
  if (unpaid) return unpaid
  const problem = troubled(home)
  if (problem) return problem
  if (ask) return ask
  if (coming) return coming
  // It's why they came, so it goes before a backup. Not before anything that's wrong.
  if (link?.later && link.link.kind === 'ask') {
    const { ask: paid } = link.link
    const code = codeOf(paid.coin)
    return {
      id: 'link',
      mark: <Logo id={paid.coin ?? 'native'} code={code} />,
      title: paid.amount ? t`Pay ${ltr(`${exact(toUnits(paid.amount))}\u00a0${code}`)}` : t`Pay in ${code}`,
      text: t`To ${called(paid.to)}`,
      go: () => openAsk(link.link),
    }
  }
  if (link?.later && link.link.kind === 'take') {
    const { held } = link
    const amount = held && ltr(`${exact(toUnits(held.amount))}\u00a0${held.coin.code}`)
    return {
      id: 'link',
      mark: held ? <Logo id={held.coin.id} code={held.coin.code} /> : <LinkMark size={24} />,
      title: amount ? t`Take ${amount}` : t`Take what you were sent`,
      text: more
        ? t`Another link waits after this one`
        : held
          ? t`Goes back ${fullDate(held.until)}`
          : t`From a link you opened`,
      go: () => openAsk(link.link),
    }
  }
  if (tells && needs.untold)
    return {
      ...{ id: 'told', go: '/settings/messages', slim: true, mark: <Bell size={20} /> },
      ...{ title: t`Know when money arrives`, text: t`Even while Stillmine is closed` },
    }
  if (backup)
    return {
      ...{ id: 'backup', go: '/backup', slim: true, mark: <Page size={20} /> },
      ...{ title: t`Back up your wallet`, text: t`The way back if you lose your passkey` },
    }
  return undefined
}

export function HomeNeeds({ needs, home }: { needs: ReturnType<typeof useNeeds>; home?: Home }) {
  const turnOff = useTurnOff()
  const need = useNeed(needs, home)
  if (need)
    return (
      <Place id={need.id}>
        <One of={need} />
      </Place>
    )
  if (needs.warn)
    return (
      <Place id="on">
        <OldKey onPress={turnOff} />
      </Place>
    )
  return <Place />
}

/** Something that's wrong, the most pressing first. The list may be missing the very payment they came to look for. */
export function useWrong(needs: ReturnType<typeof useNeeds>, home?: Home): Need | undefined {
  const old = useConnection()
  const stray = useStray(needs)
  const close = useClose(needs)
  if (old) return { ...old, stale: true }
  return needs.ask && !needs.ask.calm ? needs.ask : (close ?? stray ?? troubled(home))
}
const troubled = (home?: Home): Need | undefined =>
  home?.trouble
    ? {
        ...{ id: 'trouble', mark: <AlertCircle size={24} />, title: t`Stellar has a problem right now` },
        text: `${home.trouble} ${t`Your money is safe.`}`,
      }
    : undefined

/** What waits for them on top of Activity: only what's wrong, because the rest is on Home. */
export const ActivityNeeds = ({ need }: { need?: Need }) => (
  <Place id={need?.id}>
    <One of={need ?? { id: '', title: '', text: '' }} />
  </Place>
)

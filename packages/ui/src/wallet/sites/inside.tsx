/**
 * One site, from its code to the day it's let go. What's here is always how it stands now: who it is, that it's
 * connected, what it asks for, or what came of that. In the drawer, or alone in the window that the extension opens.
 */
import { t } from '@lingui/core/macro'
import type { SiteAsk, SiteWho } from '@stillmine/core/server'
import { askId, isNear, type SiteNow } from '@stillmine/core/wallet'
import { useEffect, useRef, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'
import { One } from '../need.tsx'
import { offline, TextButton } from '../pieces-more.tsx'
import { Foot } from '../swap/deal.tsx'
import { Asking } from './asking.tsx'
import { Bringing } from './bringing.tsx'
import { Going } from './going.tsx'
import { type Around, Reach, Says, Sees, Stage, useHold, useOpenFor } from './parts.tsx'
import { siteName, unreached, useVisit } from './visit.tsx'
import './sites.css'

/** It says it's somewhere else than where it is. */
const lies = (w: SiteWho) => !!w.real && !!w.says && w.real !== w.says

export default function Inside({ id, ...around }: Around & { id: string }) {
  return id === 'connect' ? (
    <Bringing onSite={(site) => around.to(`/sites/${site}`)} />
  ) : (
    <Site key={id} {...{ id, ...around }} />
  )
}

function Site({ id, ...around }: Around & { id: string }) {
  const { sites } = useWallet()
  const yes = sites?.yes
  // One yes at a time: until it has come to its end, there's nothing else to approve.
  if (yes && (yes.site === id || !(yes.end || yes.no || yes.stopped))) return <Going yes={yes} {...around} />
  const s = sites?.all?.find((x) => x.id === id)
  if (!s && (!sites?.all || sites.unheard?.includes(id)))
    return (
      <Stage is="opening">
        <Reach is="asks" />
        <Says big={t`Looking for the site`}>
          {sites?.silent && t`Couldn’t reach our server. We keep trying.`}
        </Says>
      </Stage>
    )
  switch (s?.at) {
    case 'waiting':
      return (
        <Stage is="looking">
          <Reach is="asks" />
          <Says big={t`Asking the site who it is`}>
            {sites?.silent ? t`Couldn’t reach our server. We keep trying.` : t`Keep its page open.`}
          </Says>
        </Stage>
      )
    case 'asks':
      return lies(s.who) ? (
        <Liar {...{ id, ...around }} who={s.who} />
      ) : (
        <Who {...{ id, ...around }} who={s.who} />
      )
    case 'here':
      return <Here s={s} {...around} />
    case 'no':
      return <No s={s} {...around} />
    default:
      return (
        <Nope is="gone" title={t`It isn’t connected`} again={!isNear(id)} {...around}>
          {isNear(id)
            ? t`Press Connect on the site if you still want to use it.`
            : t`Get a new code on the site if you still want to use it.`}
        </Nope>
      )
  }
}

/** Nothing came of it. `again`: a new code may help. */
function Nope({
  is,
  who,
  title,
  again,
  children,
  leave,
  to,
}: Around & { is: string; who?: SiteWho | undefined; title: string; again?: boolean; children: string }) {
  return (
    <Stage is={is}>
      <Reach is="off" who={who} />
      <Says big={title}>{children}</Says>
      <Foot>
        {again && <Button onClick={() => to('/sites/connect')}>{t`Use a new code`}</Button>}
        {again ? (
          <TextButton onClick={leave}>{t`Close`}</TextButton>
        ) : (
          <Button onClick={leave}>{t`Close`}</Button>
        )}
      </Foot>
    </Stage>
  )
}

function No({ s: { why, who }, ...around }: Around & { s: Extract<SiteNow, { at: 'no' }> }) {
  const { place } = useSaved()
  const site = who ? siteName(who) : ''
  switch (why) {
    case 'silent':
      return (
        <Nope is={why} title={t`The site didn’t answer`} again {...around}>
          {t`Its code may be old. Get a new one, and keep that page open.`}
        </Nope>
      )
    case 'network':
      return (
        <Nope is={why} who={who} title={t`${site} isn’t on ${place.name}`} {...around}>
          {t`This wallet is. Nothing was shared.`}
        </Nope>
      )
    case 'needs':
      return (
        <Nope is={why} who={who} title={t`${site} won’t work with this wallet`} {...around}>
          {t`It needs something we don’t sign, like a message without an amount. Nothing was shared.`}
        </Nope>
      )
    case 'scam':
      return (
        <Nope is={why} who={who} title={t`Stay away from ${site}`} {...around}>
          {t`It’s on a list of sites that steal. Nothing was shared.`}
        </Nope>
      )
  }
}

/** Their answer to it, told to the site. */
function useDecide(id: string, { leave, hold }: Pick<Around, 'leave' | 'hold'>) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const [busy, setBusy] = useState<'yes' | 'no'>()
  const [lost, setLost] = useState(false)
  useHold(hold, !!busy)
  const decide = async (yes: boolean) => {
    setBusy(yes ? 'yes' : 'no')
    setLost(false)
    try {
      await wallet.decideSite(id, yes)
      if (!yes) leave()
      // With a yes, this turns when the site has heard it.
      else setTimeout(() => setBusy(undefined), 10_000)
    } catch {
      setBusy(undefined)
      setLost(true)
    }
  }
  return {
    ...{ busy, decide },
    problem: !online ? offline() : lost ? unreached(id) : undefined,
  }
}

function Liar({ id, who, ...around }: Around & { id: string; who: SiteWho }) {
  const { busy, decide, problem } = useDecide(id, around)
  return (
    <Stage is="liar">
      <Reach is="off" who={{ ...who, says: who.real ?? '' }} />
      <Says big={t`This isn’t ${siteName({ ...who, real: undefined })}`}>
        {t`It says so, and it’s really ${siteName(who)}. Don’t use it.`}
      </Says>
      <Foot wrong={problem}>
        <Button busy={busy === 'no'} onClick={() => decide(false)}>{t`Don’t connect`}</Button>
      </Foot>
    </Stage>
  )
}

/** Milliseconds in which nobody can have read a page that just came. */
const UNREAD = 500
/**
 * Whether a press can have been meant for this page. It turns up by itself, with its button right where the last page
 * had one. A site can bring it to the front again whenever it likes, or lay a window of its own over it and take that
 * away in the middle of their pressing.
 */
function useMeant() {
  const { extension } = useAroundWallet()
  const since = useRef(performance.now())
  useEffect(() => {
    const again = () => {
      since.current = performance.now()
    }
    window.addEventListener('focus', again)
    const stop = extension?.raised?.(again)
    return () => {
      window.removeEventListener('focus', again)
      stop?.()
    }
  }, [extension])
  return () => {
    const meant = performance.now() - since.current > UNREAD
    // Whoever presses that fast is still busy with something else, and so may be the next press.
    if (!meant) since.current = performance.now()
    return meant
  }
}

function Who({ id, who, ...around }: Around & { id: string; who: SiteWho }) {
  const { busy, decide, problem } = useDecide(id, around)
  const { online } = useAround()
  const meant = useMeant()
  const named = !!who.name && !!(who.real || who.says)
  return (
    <Stage is="who">
      <Reach is="asks" who={who} />
      <Says big={who.says || who.name ? t`Connect to ${siteName(who)}?` : t`Connect to this site?`}>
        {named && t`It calls itself ${who.name}`}
      </Says>
      {!who.real && (
        <p className="ck-says si-unsure">
          {who.says
            ? t`Nobody has checked this web address. Is it the site you have open?`
            : t`It doesn’t say where it is. Only go on if you copied the code there yourself.`}
        </p>
      )}
      <Sees />
      <Foot wrong={problem}>
        <Button
          busy={busy === 'yes'}
          disabled={!!busy || !online}
          onClick={() => meant() && void decide(true)}
        >
          {t`Connect`}
        </Button>
        <TextButton busy={busy === 'no'} disabled={!!busy} onClick={() => decide(false)}>
          {t`Don’t connect`}
        </TextButton>
      </Foot>
    </Stage>
  )
}

function Here({ s, ...around }: Around & { s: Extract<SiteNow, { at: 'here' }> }) {
  const [ask] = s.asks
  const signed = useWallet().sites?.signed
  /** The last one they were shown, and whether they answered it. */
  const [was, setWas] = useState<SiteAsk | undefined>(ask)
  const [answered, setAnswered] = useState<number>()
  if (ask && ask.id !== was?.id) setWas(ask)
  if (ask && ask.id !== answered)
    return (
      <Asking
        key={ask.id}
        {...{ ask, ...around }}
        site={s.id}
        who={s.who}
        onAnswered={() => setAnswered(ask.id)}
      />
    )
  const over = (is: string, title: string, text: string) => (
    <Stage is={is}>
      <Reach is="sees" who={s.who} />
      <Says big={title}>{text}</Says>
      <Foot>
        <Button onClick={() => setAnswered(was?.id)}>{t`Done`}</Button>
      </Foot>
    </Stage>
  )
  if (was && was.id !== answered)
    return signed?.includes(askId(s.id, was.id))
      ? over(
          'elsewhere',
          t`You approved it in another window`,
          t`It goes on there. If you closed that one, it goes on here.`,
        )
      : over(
          'over',
          t`${siteName(s.who)} stopped waiting`,
          t`Nothing was signed. You can ask for it there again.`,
        )
  return <Connected s={s} {...around} />
}

function Connected({ s: { id, who }, leave, hold }: Around & { s: Extract<SiteNow, { at: 'here' }> }) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const visit = useVisit()
  const open = useOpenFor()
  const [is, setIs] = useState<'busy' | 'lost'>()
  useHold(hold, is === 'busy')
  const end = async () => {
    setIs('busy')
    try {
      await wallet.leaveSite(id)
      leave()
    } catch {
      setIs('lost')
    }
  }
  return (
    <Stage is="here">
      <Reach is={is === 'busy' ? 'off' : 'sees'} {...{ who, open }} />
      <Says
        big={t`Connected to ${siteName(who)}`}
      >{t`Go on there. Whatever it asks for shows up here.`}</Says>
      {visit ? <One of={visit} /> : <Sees />}
      <Foot wrong={!online ? offline() : is === 'lost' && unreached(id)}>
        <Button onClick={leave}>{t`Done`}</Button>
        <TextButton busy={is === 'busy'} disabled={!online} onClick={end}>{t`Disconnect`}</TextButton>
      </Foot>
    </Stage>
  )
}

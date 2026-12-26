/**
 * One site, from its code to the day it's let go. What's here is always how it stands now: who it is, that it's
 * connected, what it asks for, or what came of that.
 */
import { t } from '@lingui/core/macro'
import type { SiteAsk, SiteWho } from '@stillmine/core/server'
import { askId, type SiteNow } from '@stillmine/core/wallet'
import { type ReactNode, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'
import { Title, useBack } from '../frame.tsx'
import { One } from '../need.tsx'
import { Fact, Facts, offline, TextButton, Wrong } from '../pieces.tsx'
import { Own } from '../protection/own.tsx'
import { GoingPage } from './going.tsx'
import { RequestPage } from './request.tsx'
import { siteName, useVisit } from './visit.ts'

/** It says it's somewhere else than where it is. */
const lies = (w: SiteWho) => !!w.real && !!w.says && w.real !== w.says

export function SitePage({ id }: { id: string }) {
  const { sites } = useWallet()
  const back = useBack('/sites')
  const yes = sites?.yes
  // One yes at a time: until it has come to its end, there's nothing else to approve.
  if (yes && (yes.site === id || !(yes.end || yes.no || yes.stopped))) return <GoingPage yes={yes} />
  const s = sites?.all?.find((x) => x.id === id)
  if (!s && !sites?.all)
    return (
      <Own step="opening" onBack={back}>
        {sites?.silent && (
          <p className="sc-say" role="status">
            {t`Couldn’t reach our server. We keep trying.`}
          </p>
        )}
      </Own>
    )
  switch (s?.at) {
    case 'waiting':
      return <Looking silent={!!sites?.silent} onBack={back} />
    case 'asks':
      return lies(s.who) ? <Liar id={id} who={s.who} /> : <Who id={id} who={s.who} onBack={back} />
    case 'here':
      return <Here s={s} />
    case 'no':
      return <No s={s} />
    default:
      return (
        <Nope step="gone" title={t`It isn’t connected`} again>
          {t`Get a new code on the site if you still want to use it.`}
        </Nope>
      )
  }
}

/** Nothing came of it. `again`: a new code may help. */
function Nope({
  step,
  title,
  again,
  children,
}: {
  step: string
  title: string
  again?: boolean
  children: ReactNode
}) {
  const [, go] = useLocation()
  return (
    <Own {...{ step }}>
      <Title className="sc-title">{title}</Title>
      <p className="sc-say" role="status">
        {children}
      </p>
      <div className="sc-foot">
        {again && (
          <Button onClick={() => go('/sites/connect', { replace: true })}>{t`Use a new code`}</Button>
        )}
        {again ? (
          <TextButton onClick={() => go('/')}>{t`Close`}</TextButton>
        ) : (
          <Button onClick={() => go('/')}>{t`Close`}</Button>
        )}
      </div>
    </Own>
  )
}

const Looking = ({ silent, onBack }: { silent: boolean; onBack: () => void }) => (
  <Own step="looking" onBack={onBack}>
    <Title className="sc-title">{t`Asking the site who it is`}</Title>
    <p className="sc-say" role="status">
      {silent ? t`Couldn’t reach our server. We keep trying.` : t`Keep its page open.`}
    </p>
  </Own>
)

function No({ s: { why, who } }: { s: Extract<SiteNow, { at: 'no' }> }) {
  const { place } = useSaved()
  const site = who ? siteName(who) : ''
  switch (why) {
    case 'silent':
      return (
        <Nope step={why} title={t`The site didn’t answer`} again>
          {t`Its code may be old. Get a new one, and keep that page open.`}
        </Nope>
      )
    case 'network':
      return place.friendbot ? (
        <Nope step={why} title={t`${site} is for real money`}>
          {t`This wallet holds test money. Nothing was shared.`}
        </Nope>
      ) : (
        <Nope step={why} title={t`${site} is for test money`}>
          {t`This wallet holds real money. Nothing was shared.`}
        </Nope>
      )
    case 'needs':
      return (
        <Nope step={why} title={t`${site} won’t work with this wallet`}>
          {t`It needs something we don’t sign, like a message without an amount. Nothing was shared.`}
        </Nope>
      )
    case 'scam':
      return (
        <Nope step={why} title={t`Stay away from ${site}`}>
          {t`It’s on a list of sites that steal. Nothing was shared.`}
        </Nope>
      )
  }
}

/** Their answer to it, told to the site. */
function useDecide(id: string) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const [, go] = useLocation()
  const [busy, setBusy] = useState<'yes' | 'no'>()
  const [lost, setLost] = useState(false)
  const decide = async (yes: boolean) => {
    setBusy(yes ? 'yes' : 'no')
    setLost(false)
    try {
      await wallet.decideSite(id, yes)
      if (!yes) go('/', { replace: true })
      // With a yes, the page turns when our server has heard from the site.
      else setTimeout(() => setBusy(undefined), 10_000)
    } catch {
      setBusy(undefined)
      setLost(true)
    }
  }
  return {
    ...{ busy, decide },
    problem: !online ? offline() : lost ? t`Couldn’t reach our server. Try again.` : undefined,
  }
}

function Liar({ id, who }: { id: string; who: SiteWho }) {
  const { busy, decide, problem } = useDecide(id)
  return (
    <Own step="liar">
      <Title className="sc-title">{t`This isn’t ${siteName({ ...who, real: undefined })}`}</Title>
      <p className="sc-say">{t`It says so, and it’s really ${siteName(who)}. Don’t use it.`}</p>
      <div className="sc-foot">
        <Wrong>{problem}</Wrong>
        <Button busy={busy === 'no'} onClick={() => decide(false)}>{t`Don’t connect`}</Button>
      </div>
    </Own>
  )
}

/** Milliseconds in which nobody can have read a page that just came. */
const UNREAD = 500

function Who({ id, who, onBack }: { id: string; who: SiteWho; onBack: () => void }) {
  const { busy, decide, problem } = useDecide(id)
  const { online } = useAround()
  // This page turns up by itself, with its button right where the last page had one. A press that was already on its
  // way says nothing about a site nobody has read about yet.
  const came = useRef(performance.now())
  const yes = () => performance.now() - came.current > UNREAD && decide(true)
  return (
    <Own step="who" onBack={busy ? undefined : onBack}>
      <Title className="sc-title">
        {who.says || who.name ? t`Connect to ${siteName(who)}?` : t`Connect to this site?`}
      </Title>
      {!who.real && (
        <p className="sc-say">
          {who.says
            ? t`Nobody has checked this web address. Is it the site you have open?`
            : t`It doesn’t say where it is. Only go on if you copied the code there yourself.`}
        </p>
      )}
      <Facts>
        {who.name && (who.real || who.says) && <Fact name={t`Calls itself`}>{who.name}</Fact>}
        <Sees />
      </Facts>
      <div className="sc-foot">
        <Wrong>{problem}</Wrong>
        <Button busy={busy === 'yes'} disabled={!!busy || !online} onClick={yes}>
          {t`Connect`}
        </Button>
        <TextButton busy={busy === 'no'} disabled={!!busy} onClick={() => decide(false)}>
          {t`Don’t connect`}
        </TextButton>
      </div>
    </Own>
  )
}
const Sees = () => (
  <>
    <Fact name={t`It sees`}>{t`Your address and what’s on it`}</Fact>
    <Fact name={t`It can take`}>{t`Nothing, until you approve it here`}</Fact>
  </>
)

function Here({ s }: { s: Extract<SiteNow, { at: 'here' }> }) {
  const [ask] = s.asks
  const signed = useWallet().sites?.signed
  /** The last one they were shown, and whether they answered it. */
  const [was, setWas] = useState<SiteAsk | undefined>(ask)
  const [answered, setAnswered] = useState<number>()
  if (ask && ask.id !== was?.id) setWas(ask)
  if (ask && ask.id !== answered)
    return (
      <RequestPage key={ask.id} site={s.id} who={s.who} ask={ask} onAnswered={() => setAnswered(ask.id)} />
    )
  if (was && was.id !== answered && signed?.includes(askId(s.id, was.id)))
    return (
      <Own step="elsewhere">
        <Title className="sc-title">{t`You approved it in another window`}</Title>
        <p className="sc-say" role="status">
          {t`It goes on there. If you closed that one, it goes on here.`}
        </p>
        <div className="sc-foot">
          <Button onClick={() => setAnswered(was.id)}>{t`Done`}</Button>
        </div>
      </Own>
    )
  if (was && was.id !== answered)
    return (
      <Own step="over">
        <Title className="sc-title">{t`${siteName(s.who)} stopped waiting`}</Title>
        <p className="sc-say" role="status">
          {t`Nothing was signed. You can ask for it there again.`}
        </p>
        <div className="sc-foot">
          <Button onClick={() => setAnswered(was.id)}>{t`Done`}</Button>
        </div>
      </Own>
    )
  return <Connected s={s} />
}

function Connected({ s: { id, who } }: { s: Extract<SiteNow, { at: 'here' }> }) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const [, go] = useLocation()
  const back = useBack('/sites')
  const visit = useVisit()
  const [is, setIs] = useState<'busy' | 'lost'>()
  const leave = async () => {
    setIs('busy')
    try {
      await wallet.leaveSite(id)
      go('/sites', { replace: true })
    } catch {
      setIs('lost')
    }
  }
  return (
    <Own step="here" onBack={back}>
      <Title className="sc-title">{t`Connected to ${siteName(who)}`}</Title>
      <p className="sc-say">{t`Go on there. Whatever it asks for shows up here.`}</p>
      {visit && (
        <div className="mt-3">
          <One of={visit} />
        </div>
      )}
      <Facts>
        <Sees />
      </Facts>
      <div className="sc-foot">
        <Wrong>{!online ? offline() : is === 'lost' && t`Couldn’t reach our server. Try again.`}</Wrong>
        <Button onClick={() => go('/')}>{t`Done`}</Button>
        <TextButton busy={is === 'busy'} disabled={!online} onClick={leave}>{t`Disconnect`}</TextButton>
      </div>
    </Own>
  )
}

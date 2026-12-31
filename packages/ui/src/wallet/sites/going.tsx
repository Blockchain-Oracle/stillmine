/**
 * What becomes of a yes given to a site, from the passkey to Stellar's own answer. The ring round their face opens when
 * Stellar has opened it, and the site's line goes through. Until the site has its yes, this wallet has to stay open. From
 * then on it's the site's to send, and nothing here says "failed" while it still could land.
 */
import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { YesNow } from '@stillmine/core/wallet'
import { useAround } from '../../data.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNow, useSaved, useWallet } from '../bindings.tsx'
import { One } from '../need.tsx'
import { CopyButton, OnRecord, TextButton } from '../pieces-more.tsx'
import { Foot, Way } from '../swap/deal.tsx'
import { useTap } from '../swap/going.tsx'
import { type Around, Moving, Reach, Says, Stage, useOpenFor } from './parts.tsx'
import { refusal, stopped } from './says.ts'
import { siteName, useVisit } from './visit.tsx'

/** Which of the four steps it's at. The last one is the site's. */
const AT: Record<YesNow['step'], number> = {
  ...{ reading: 1, storing: 1, opening: 2, changing: 2, signing: 3, landing: 3 },
}
/** A site that has its yes sends it at once. After this, something keeps it. */
const SENDS = 20_000

export function Going({ yes: y, leave, to }: Around & { yes: YesNow }) {
  const { wallet, extension } = useAroundWallet()
  const { network, owner } = useSaved()
  const { sites } = useWallet()
  const { online } = useAround()
  const now = useNow()
  const visit = useVisit()
  const open = useOpenFor()
  const site = siteName(y.who)
  const here = sites?.all?.find((s) => s.id === y.site)
  /** It has asked for something else in the meantime. */
  const next = here?.at === 'here' && here.asks.some((a) => a.id !== y.ask)
  const landed = y.end === 'landed'
  useTap(landed)
  const alone = extension?.place === 'asks'

  /** `stay`: whatever the site asks comes next. */
  const seen = (stay?: boolean) => {
    wallet.seenYes()
    if (stay) to(`/sites/${y.site}`)
    else leave()
  }
  const row = visit && <One of={visit} />
  const { leaves = [], arrives = [], coins = {} } = y.asked ?? {}
  /** Nothing came of it. `again`: the site still waits, and they can say yes once more. */
  const nothing = (is: string, title: string, text: string, again?: boolean, low?: boolean) => (
    <Stage is={is}>
      {/* What it has can still be used, for as long as the ring is open. */}
      <Reach is={is === 'waiting' && open ? 'in' : 'sees'} who={y.who} open={open} />
      <Says big={title}>{text}</Says>
      {row}
      <Foot>
        {low && <CopyButton text={owner} />}
        {again ? (
          <>
            <Button quiet={!!low} onClick={() => seen(true)}>{t`Try again`}</Button>
            <TextButton onClick={() => seen()}>{t`Not now`}</TextButton>
          </>
        ) : (
          <Button onClick={() => seen(next)}>{next ? t`See what’s next` : t`Close`}</Button>
        )}
        {y.hash && y.end === 'failed' && <OnRecord network={network} hash={y.hash} />}
      </Foot>
    </Stage>
  )

  if (landed)
    return (
      <Stage is="landed">
        <Reach is={open ? 'in' : 'sees'} who={y.who} open={open} />
        <Says big={t`Done on ${site}`} good />
        <Moving name={t`You gave`} of={leaves} sign="−" coins={coins} />
        <Moving name={t`You got about`} of={arrives} sign="+" coins={coins} />
        {row}
        <Foot>
          <Button onClick={() => seen(next)}>{next ? t`See what’s next` : t`Done`}</Button>
          {y.hash && <OnRecord network={network} hash={y.hash} />}
        </Foot>
      </Stage>
    )
  if (y.end === 'failed')
    return nothing('failed', t`It didn’t go through`, t`Stellar refused it. Only its small fee is gone.`)
  if (y.end === 'refused')
    return nothing('refused', t`It didn’t go through`, t`Stellar didn’t take it. Nothing left your wallet.`)
  if (y.end === 'over')
    return nothing('over', t`It never reached Stellar`, t`Its time is up, so nothing can leave anymore.`)
  if (y.end === 'late')
    return nothing('late', t`${site} stopped waiting`, t`Nothing was sent. You can ask for it there again.`)
  if (y.end === 'waiting')
    return nothing(
      'waiting',
      t`${site} hasn’t sent it yet`,
      t`It has your approval, and can use it until your address closes.`,
    )
  if (y.no) {
    const [title, text] = refusal(y.no, site)
    return nothing('no', title, text)
  }
  if (y.stopped) {
    const { title, text } = stopped(y.stopped)
    return nothing('stopped', title, text, true, y.stopped.code === 'too-little')
  }

  // Until somebody has looked, whether it's open says whether it has to be opened.
  const opens = y.opens ?? !sites?.visit
  const given = y.step === 'landing'
  const steps = [
    t`Approved`,
    ...(opens ? [t`Get your wallet ready`, t`Open it for ten minutes`] : []),
    t`Finish it on ${site}`,
  ]
  const says = !online
    ? t`You’re offline. It carries on when you’re back.`
    : given && !(y.sends && now - y.at > TIME.bringing)
      ? now - y.at > TIME.bringing + SENDS
        ? t`${site} takes long to send it. Keep its page open.`
        : y.sends
          ? // Only a page of the wallet can tell the site how it went, and this may be the only one.
            alone
            ? t`Keep this open for a moment.`
            : t`It finishes by itself. You can leave this.`
          : t`${site} has your approval. You can leave this.`
      : now - y.at > TIME.bringing
        ? t`Taking longer than usual. Your money is fine.`
        : t`Keep this open for a moment.`
  return (
    <Stage is="going">
      <Reach is={open && (y.step === 'signing' || given) ? 'in' : 'sees'} who={y.who} open={open} />
      <Says big={t`Approving it for ${site}`}>{says}</Says>
      <Way steps={steps} done={opens ? AT[y.step] : 1} waits={!online} />
      {!alone && (
        <Foot>
          <Button quiet onClick={leave}>{t`Close`}</Button>
        </Foot>
      )}
    </Stage>
  )
}

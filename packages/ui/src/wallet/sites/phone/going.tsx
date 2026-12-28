/**
 * What becomes of a yes given to a site, from the passkey to Stellar's own answer. Until the site has it, this page has
 * to stay open. From then on it's the site's to send, and nothing here says "failed" while it still could land.
 */
import { t } from '@lingui/core/macro'
import { TIME } from '@stillmine/core/config'
import type { YesNow } from '@stillmine/core/wallet'
import { type ReactNode, useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { Check } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { useAroundWallet, useNow, useSaved, useWallet } from '../../bindings.tsx'
import { Cross, type Step, Steps } from '../../drawn.tsx'
import { Title } from '../../frame.tsx'
import { tap } from '../../landing.ts'
import { One } from '../../need.tsx'
import { CopyButton, Fact, Facts, OnRecord, TextButton } from '../../pieces.tsx'
import { Own, useStands } from '../../protection/own.tsx'
import { Scene } from '../../scene.tsx'
import { refusal, stopped, useSays } from '../says.ts'
import { siteName, useVisit } from '../visit.tsx'
import { useOnTop } from './request.tsx'

/** Which of the four steps it's at. The last one is the site's. */
const AT: Record<YesNow['step'], number> = {
  ...{ reading: 1, storing: 1, opening: 2, changing: 2, signing: 3, landing: 3 },
}
/** A site that has its yes sends it at once. After this, something keeps it. */
const SENDS = 20_000

export function GoingPage({ yes: y }: { yes: YesNow }) {
  const { wallet, extension } = useAroundWallet()
  const { network, owner } = useSaved()
  const { sites } = useWallet()
  const { online } = useAround()
  const now = useNow()
  const [, go] = useLocation()
  const says = useSays(y.asked?.coins ?? {})
  const top = useOnTop(y.asked)
  const state = useStands()
  const visit = useVisit()
  const site = siteName(y.who)
  const here = sites?.all?.find((s) => s.id === y.site)
  /** It has asked for something else in the meantime. */
  const next = here?.at === 'here' && here.asks.some((a) => a.id !== y.ask)
  const landed = y.end === 'landed'
  const was = useRef(landed)
  useEffect(() => {
    if (landed && !was.current) tap()
    was.current = landed
  }, [landed])

  /** `stay`: the site's own page comes next, with whatever it asks. */
  const seen = (stay?: boolean) => {
    wallet.seenYes()
    if (stay) go(`/sites/${y.site}`, { replace: true })
    else go('/')
  }
  const over = !!(y.end || y.no || y.stopped)
  const page = (step: string, inside: ReactNode, chip?: string) => {
    const onBack = extension?.place === 'asks' ? undefined : over ? () => seen() : () => go('/')
    return top ? (
      <Scene
        {...{ state, step, onBack }}
        above={landed ? t`You gave` : top.above}
        held={top.held}
        chip={
          <div role="status">
            <Cross of={chip ?? top.says}>
              <span className="sc-chip">
                {chip && <Check size={18} />}
                {chip ?? top.says}
              </span>
            </Cross>
          </div>
        }
      >
        {inside}
      </Scene>
    ) : (
      <Own {...{ step, onBack }}>{inside}</Own>
    )
  }
  const open = visit && (
    <div className="mt-3">
      <One of={visit} />
    </div>
  )
  /** Nothing came of it. `again`: the site still waits, and they can say yes once more. */
  const nothing = (step: string, title: string, text: string, again?: boolean, low?: boolean) =>
    page(
      step,
      <>
        <Title className="sc-title">{title}</Title>
        <p className="sc-say" role="status">
          {text}
        </p>
        {open}
        <div className="sc-foot">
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
        </div>
      </>,
    )

  if (landed)
    return page(
      'landed',
      <>
        <Title className="sc-title">{t`Done on ${site}`}</Title>
        {!!y.asked?.arrives.length && (
          <Facts>
            <Fact name={t`You got about`}>
              {y.asked.arrives.map((m) => (
                <span key={`${m.coin} ${m.item}`} className="block">
                  {says(m).text}
                </span>
              ))}
            </Fact>
          </Facts>
        )}
        {open}
        <div className="sc-foot">
          <Button onClick={() => seen(next)}>{next ? t`See what’s next` : t`Done`}</Button>
          {y.hash && <OnRecord network={network} hash={y.hash} />}
        </div>
      </>,
      t`Done`,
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
  const steps: Step[] = [
    { name: t`Approve`, ms: 400 },
    ...(opens
      ? [
          { name: t`Get your wallet ready`, ms: 11_000 },
          { name: t`Open it for ten minutes`, ms: 8_000 },
        ]
      : []),
    { name: t`Finish it on ${site}`, ms: 5_000 },
  ]
  const done = opens ? AT[y.step] : 1
  const given = y.step === 'landing'
  return page(
    'going',
    <>
      <Title className="sc-title">{t`Approving it for ${site}`}</Title>
      <Steps {...{ steps, done }} waits={!online} />
      <p className="sr-only" role="status">
        {steps[done]?.name}
      </p>
      <p className="sc-say min-h-12" role="status">
        {!online
          ? t`You’re offline. It carries on when you’re back.`
          : given && !(y.sends && now - y.at > TIME.bringing)
            ? now - y.at > TIME.bringing + SENDS
              ? t`${site} takes long to send it. Keep its page open.`
              : y.sends
                ? // Only a page of the wallet can tell the site how it went, and this may be the only one.
                  extension?.place === 'asks'
                  ? t`Keep this open for a moment.`
                  : t`It finishes by itself. You can leave this.`
                : t`${site} has your approval. You can leave this.`
            : now - y.at > TIME.bringing
              ? t`Taking longer than usual. Your money is fine.`
              : t`Keep this open for a moment.`}
      </p>
    </>,
  )
}

/**
 * Money somebody sent by link, seen by whoever opened it. Reading it takes nothing: only a press does, or the wallet
 * they made to have it. What's said about the money is always what Stellar shows.
 */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { TIME } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import { readTake } from '@stillmine/core/people/links'
import { ltr } from '@stillmine/core/say'
import { goesByLink } from '@stillmine/core/send/check'
import type { Held } from '@stillmine/core/send/link'
import { called as plainly, short } from '@stillmine/core/words'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { Check, ChevronRight } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { onTop, sentIn } from './arrived.tsx'
import { useAroundWallet, useCalled, useHome, useSaved, useWaited } from './bindings.tsx'
import { Cross, Steps } from './drawn.tsx'
import { Title } from './frame.tsx'
import { tap } from './landing.ts'
import { closeAsk, emptied, putOff, saw, useAsked, wipe } from './link.ts'
import { exact, Fact, Facts, fullDate, offline, TextButton, Wrong } from './pieces.tsx'
import { useStands } from './protection/own.tsx'
import { Scene } from './scene.tsx'

/** Straight after it's sent, Stellar's public record can take this long to know it. */
const NEW = 12_000

function useBehind(text: string) {
  const { wallet } = useAroundWallet()
  const from = useMemo(() => readTake(text), [text])
  const waited = useWaited(NEW)
  const q = useQuery({
    queryKey: ['behind', text],
    queryFn: async ({ signal }) => (from && (await wallet.behind(from, signal))) ?? null,
    // Somebody else can take it while they're reading.
    refetchInterval: ({ state: { data } }) =>
      data === null
        ? waited
          ? 10_000
          : 2_000
        : data?.state === 'open'
          ? 10_000
          : // The history says who took it a few seconds after it's gone.
            data?.state === 'gone' && 3_000,
    // Its name holds the key, so it never goes to the disk.
    ...{ gcTime: 0, staleTime: 0, retry: false, meta: { passing: true } },
  })
  const { data } = q
  useEffect(() => {
    if (data) saw(text, data)
  }, [data, text])
  return { ...q, from, looking: data === null && !waited }
}

const amountOf = (h: Held) => ltr(`${exact(toUnits(h.amount))}\u00a0${h.coin.code}`)

/** `first`: the ways to a wallet, for someone who has none. */
export default function Taking({ text, first }: { text: string; first?: ReactNode }) {
  const q = useBehind(text)
  const { online } = useAround()
  const asked = useAsked()
  const h = q.data
  if (h && !goesByLink(q.from?.network ?? 'mainnet', h.coin.id))
    return (
      <Over title={t`Not money we know`}>
        <Trans>Anyone can make a coin and call it {h.coin.code}. Don’t send anything for it.</Trans>
      </Over>
    )
  if (h && first) return h.state === 'open' ? <NoWallet {...{ h, first }} /> : <Gone h={h} />
  if (h) return <InWallet {...{ h, text }} />
  const top = onTop(asked) ?? { above: t`Sent to you`, held: <span className="ghost sc-waits" /> }
  if (q.isError || !online)
    return (
      <Scene says="" {...top}>
        <Title className="sc-title">{online ? t`Couldn’t reach Stellar` : t`You’re offline`}</Title>
        <p className="sc-say" role="status">
          <Trans>So we can’t see this money yet. We keep the link here for a day.</Trans>
        </p>
        <div className="sc-foot">
          <Button busy={q.isFetching && online} disabled={!online} onClick={() => void q.refetch()}>
            {t`Try again`}
          </Button>
          <TextButton onClick={putOff}>{t`Not now`}</TextButton>
        </div>
      </Scene>
    )
  if (h === null && !q.looking)
    return (
      <Over title={t`Nothing at this link`}>
        <Trans>Check that you have all of it, or ask for a new one.</Trans>
      </Over>
    )
  return (
    <Scene says="" {...top}>
      <Title className="sc-title">{t`Looking at your link`}</Title>
      <p className="sc-say" role="status">
        <Trans>This takes a few seconds.</Trans>
      </p>
    </Scene>
  )
}

/** Nothing to do here but read it. */
const Over = ({ title, children }: { title: string; children: ReactNode }) => (
  <Scene title={title}>
    <p className="sc-say">{children}</p>
    <div className="sc-foot">
      <Button onClick={closeAsk}>{t`Close`}</Button>
    </div>
  </Scene>
)

/** Taken, or gone home, or gone with nobody knowing yet which of the two. `mine`: this wallet's own address, which may be the one that took it. */
function Gone({ h, mine, onDone = closeAsk }: { h: Held; mine?: string; onDone?: () => void }) {
  const took = h.state === 'taken'
  const me = took && !!mine && h.to === mine
  return (
    <Scene
      {...sentIn(h)}
      chip={
        h.state === 'gone' ? undefined : (
          <span className="sc-chip">{me ? t`In your wallet` : took ? t`Taken` : t`Went back`}</span>
        )
      }
      says=""
    >
      <Title className="sc-title">
        {me
          ? t`You already took this`
          : took
            ? t`Somebody already took this`
            : h.state === 'back'
              ? t`This went back`
              : t`It isn’t there any more`}
      </Title>
      {!me && (
        <p className="sc-say">
          {took
            ? t`Whoever opens a link first can take it. If it wasn’t you, tell whoever sent it.`
            : h.state === 'back'
              ? t`It’s with whoever sent it. Ask them for a new link.`
              : t`Somebody took it, or it went back. Ask whoever sent it.`}
        </p>
      )}
      <Facts>
        {h.over && <Fact name={took ? t`Taken` : t`Went back`}>{fullDate(h.over)}</Fact>}
        <Fact name={t`Sent by`} whole={h.by}>
          {plainly(h.by) !== short(h.by) && plainly(h.by)}
        </Fact>
      </Facts>
      <div className="sc-foot">
        <Button onClick={onDone}>{mine ? t`Open my wallet` : t`Close`}</Button>
      </div>
    </Scene>
  )
}

const GoesBack = ({ h }: { h: Held }) => (
  <Fact name={t`Goes back`}>
    {fullDate(h.until)}
    <small>
      <Trans>If nobody takes it</Trans>
    </small>
  </Fact>
)

const NoWallet = ({ h, first }: { h: Held; first: ReactNode }) => (
  <Scene says={t`Yours to take`} {...sentIn(h)}>
    <Title className="sc-title">{t`Make a wallet to take it`}</Title>
    <p className="sc-say">
      <Trans>It takes about 20 seconds, with your face or finger. The money goes straight in.</Trans>
    </p>
    <Facts>
      <GoesBack h={h} />
    </Facts>
    {first}
  </Scene>
)

/** They have a wallet, and it's open. */
function InWallet({ h, text }: { h: Held; text: string }) {
  const { owner } = useSaved()
  const { data: mine, isFetching } = useHome()
  const called = useCalled()
  const [, go] = useLocation()
  const [showing, setShowing] = useState(false)
  const row = mine?.history?.rows.find((r) => r.link?.address === h.address)
  // Its own page, once the history has it. The list, if it never does.
  const shows = showing && (row || !isFetching)
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it's known
  useEffect(() => {
    if (!shows) return
    closeAsk()
    go(row ? `/activity/${encodeURIComponent(row.id)}` : '/activity')
  }, [shows])
  const [taking, setTaking] = useState(false)
  // It may have been pasted into Pay, or opened over any other page. Both buttons say "my wallet", so that's where they go.
  const home = (first: () => void) => () => {
    first()
    go('/')
  }
  if (taking) return <Take {...{ h, text }} onDone={home(closeAsk)} onLater={home(putOff)} />
  if (h.state !== 'open') return <Gone {...{ h }} mine={owner} onDone={home(closeAsk)} />
  const top = { says: t`Yours to take`, ...sentIn(h, called) }
  if (h.by === owner) {
    return (
      <Scene {...top} above={t`By link`} says={t`Not taken yet`}>
        <Title className="sc-title">{t`You sent this`}</Title>
        <p className="sc-say">
          <Trans>It’s for whoever you give the link to. You can cancel it in Activity.</Trans>
        </p>
        <Facts>
          <GoesBack h={h} />
        </Facts>
        <div className="sc-foot">
          <Button busy={showing} onClick={() => setShowing(true)}>
            {t`Show it in Activity`}
          </Button>
          <TextButton onClick={closeAsk}>{t`Close`}</TextButton>
        </div>
      </Scene>
    )
  }
  if (mine && h.coin.id !== 'native' && !mine.coins.some((c) => c.id === h.coin.id))
    return (
      <Scene {...top}>
        <Title className="sc-title">{t`This wallet has no room for ${h.coin.code}`}</Title>
        <p className="sc-say">
          <Trans>Add {h.coin.code} first. We keep this link on Home for a day.</Trans>
        </p>
        <Facts>
          <GoesBack h={h} />
        </Facts>
        <div className="sc-foot">
          <Button
            onClick={() => {
              putOff()
              go('/protection/coin', { state: { typed: h.coin.id, meant: h.coin.id } })
            }}
          >
            {t`Add ${h.coin.code}`}
          </Button>
          <TextButton onClick={putOff}>{t`Not now`}</TextButton>
        </div>
      </Scene>
    )
  return (
    <Scene {...top}>
      <Title className="sc-title">{t`Put it in this wallet?`}</Title>
      <Facts>
        <GoesBack h={h} />
        <Fact name={t`Sent by`} whole={h.by}>
          {called(h.by) !== short(h.by) && called(h.by)}
        </Fact>
      </Facts>
      <div className="sc-foot">
        <Button onClick={() => setTaking(true)}>{t`Take it`}</Button>
        <TextButton onClick={putOff}>{t`Not now`}</TextButton>
      </div>
    </Scene>
  )
}

type Now = 'taking' | 'taken' | 'unsent' | { still: string | undefined } | { gone: Held }

/**
 * From the press until the money is in. Nothing is called failed before Stellar shows that it's still there and that our
 * try can't land any more. `isNew`: the wallet was made for this, a moment ago.
 */
function Take({
  h,
  text,
  isNew,
  onDone,
  onLater,
}: {
  h: Held
  text: string
  isNew?: boolean
  onDone: () => void
  onLater: () => void
}) {
  const { wallet } = useAroundWallet()
  const { owner, network } = useSaved()
  const { online } = useAround()
  const called = useCalled()
  const stands = useStands()
  const cache = useQueryClient()
  const [is, setIs] = useState<Now>('taking')
  const slow = useWaited(TIME.slow, is === 'taking')
  const begun = useRef(false)
  const start = async () => {
    const from = readTake(text)
    if (!from) return
    setIs('taking')
    // Our live line can hear of it before Stellar has answered us.
    emptied.add(h.address)
    try {
      const end = await wallet.take(from, h)
      if (end.type === 'still-there') {
        emptied.delete(h.address)
        return setIs({ still: end.why })
      }
      // The link holds nothing now, so it leaves this device before anything else happens.
      wipe(text)
      void cache.invalidateQueries({ queryKey: [network, owner, 'home'] })
      if (end.type === 'gone') return setIs({ gone: end.now })
      tap()
      setIs('taken')
    } catch {
      // It only fails like this before anything was sent, and then nobody knows how the link stands.
      emptied.delete(h.address)
      setIs('unsent')
    }
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the page comes up
  useEffect(() => {
    if (begun.current) return
    begun.current = true
    void start()
  }, [])
  if (typeof is === 'object' && 'gone' in is) return <Gone h={is.gone} mine={owner} onDone={onDone} />
  const top = sentIn(h, called)
  const done = is === 'taken'
  const chip = done
    ? t`In your wallet`
    : is === 'taking'
      ? t`On its way to you`
      : is === 'unsent'
        ? undefined
        : t`Still at the link`
  return (
    <Scene
      // At the link it isn't quantum-safe. The light comes on when it's theirs.
      state={done ? (isNew ? 'safe' : stands) : undefined}
      {...top}
      step={done ? 'done' : typeof is === 'object' ? 'still' : is}
      says=""
      chip={
        chip && (
          <Cross of={chip}>
            <span className="sc-chip">
              {done && <Check size={18} />}
              {chip}
            </span>
          </Cross>
        )
      }
    >
      {done ? (
        <>
          <Title className="sc-title">{isNew ? t`Your wallet is ready` : t`It’s yours`}</Title>
          <p className="sc-say">
            {isNew
              ? t`${amountOf(h)} is in it. Only your passkey can move it.`
              : t`The link is empty now. Only your passkey can move this money.`}
          </p>
          <div className="sc-foot">
            <Button onClick={onDone}>{t`Open my wallet`}</Button>
          </div>
        </>
      ) : is === 'taking' ? (
        <>
          <Title className="sc-title">{t`Putting it in your wallet`}</Title>
          <Steps
            steps={[
              { name: t`Take it from the link`, ms: 1_500 },
              { name: t`Confirm`, ms: 6_000 },
            ]}
            done={0}
            waits={!online}
          />
          <p className="sc-say min-h-12" role="status">
            {!online
              ? t`You’re offline. We look again when you’re back.`
              : slow
                ? t`Taking longer than usual. You can close this.`
                : t`Takes under 10 seconds.`}
          </p>
          {(slow || !online) && (
            // It goes on without this page. If it doesn't get there, the link is on Home.
            <div className="sc-foot">
              <Button quiet onClick={onLater}>{t`Open my wallet`}</Button>
            </div>
          )}
        </>
      ) : (
        <>
          <Title className="sc-title">
            {is === 'unsent' ? t`Couldn’t reach Stellar` : t`That didn’t work`}
          </Title>
          <p className="sc-say" role="status">
            {is === 'unsent'
              ? t`Nothing was sent. We keep the link here for a day.`
              : t`The money is still there, and still yours to take.`}
          </p>
          {typeof is === 'object' && is.still && (
            <details className="wl-more">
              <summary>
                <ChevronRight size={16} />
                <Trans>See details</Trans>
              </summary>
              <p dir="ltr">{is.still}</p>
            </details>
          )}
          <Facts>
            <GoesBack h={h} />
          </Facts>
          <div className="sc-foot">
            <Wrong>{!online && offline()}</Wrong>
            <Button disabled={!online} onClick={() => void start()}>
              {t`Try again`}
            </Button>
            <TextButton onClick={onLater}>{t`Not now`}</TextButton>
          </div>
        </>
      )}
    </Scene>
  )
}

/** Their wallet was made to have this money, so it goes in by itself. */
export function IntoNew({ text, onDone }: { text: string; onDone: () => void }) {
  const q = useBehind(text)
  const asked = useAsked()
  const { owner } = useSaved()
  // Seen before the wallet was made. If it's gone since, taking it finds that out.
  const [known, setKnown] = useState(asked?.held?.state === 'open' ? asked.held : undefined)
  if (!known && q.data?.state === 'open') setKnown(q.data)
  const done = () => {
    closeAsk()
    onDone()
  }
  const later = () => {
    putOff()
    onDone()
  }
  if (known) return <Take {...{ text }} h={known} isNew onDone={done} onLater={later} />
  if (q.data) return <Gone h={q.data} mine={owner} onDone={done} />
  return (
    <Scene state="safe" says="" above={t`Sent to you`} held={<span className="ghost sc-waits" />}>
      <Title className="sc-title">{t`Your wallet is ready`}</Title>
      <p className="sc-say" role="status">
        {q.isError ? t`We couldn’t see the money at your link yet.` : t`Looking at your link.`}
      </p>
      <div className="sc-foot">
        <Button quiet onClick={later}>{t`Open my wallet`}</Button>
      </div>
    </Scene>
  )
}

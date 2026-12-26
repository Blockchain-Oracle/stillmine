/**
 * Dollars on their way here, on a page of its own. It can be closed at any time: our server carries on. What it says is
 * always where they are now, and "arrived" is only said once Stellar's own record shows them.
 */
import { t } from '@lingui/core/macro'
import { lasts, saidAbout, toStellar } from '@stillmine/core/across/circle'
import { OTHERS, TIME, USDC } from '@stillmine/core/config'
import { placeAt } from '@stillmine/core/config/others'
import { toUnits } from '@stillmine/core/money'
import { clock } from '@stillmine/core/read/view'
import { short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Check } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useNow, useSaved, useWaited } from '../bindings.tsx'
import { Title, useBack, useOpen } from '../frame.tsx'
import { tap } from '../landing.ts'
import { exact, Fact, Facts, fullDate, OnRecord, TextButton } from '../pieces.tsx'
import { Own, useStands } from '../protection/own.tsx'
import { Coins, Cross, Scene, Steps } from '../scene.tsx'
import { drop, kept } from './kept.ts'
import { comingAtKey } from './keys.ts'
import { dollars } from './says.ts'

export function ArrivingPage({ id }: { id: string }) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const { data: home } = useHome()
  const { online } = useAround()
  const [, go] = useLocation()
  const open = useOpen()
  const close = useBack()
  const stands = useStands()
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
  const was = useRef(over)
  useEffect(() => {
    if (over && !was.current) tap()
    was.current = over
  }, [over])
  const ended = over || c?.state === 'gone'
  useEffect(() => {
    if (ended) drop(id)
  }, [ended, id])

  if (!c) {
    const lost = c === null
    return (
      <Own step={lost ? 'lost' : 'opening'} onBack={close}>
        {lost ? (
          <>
            <Title className="sc-title">{t`We don’t know this one`}</Title>
            <p className="sc-say">{t`Whatever has arrived is in your activity.`}</p>
            <div className="sc-foot">
              <Button onClick={() => go('/activity')}>{t`See your activity`}</Button>
            </div>
          </>
        ) : (
          (q.isError || !online) && (
            <p className="sc-say" role="status">
              {t`Couldn’t reach our server. What’s on its way waits for it, and can’t get lost.`}
            </p>
          )
        )}
      </Own>
    )
  }

  const place = OTHERS[c.from].name
  const units = toStellar(BigInt(c.units))
  const got = row?.amount === undefined ? undefined : toUnits(row.amount)
  const seconds = lasts(c.from, c.quick)
  const left = c.left ?? c.made
  const soon = seconds < 60
  const late = c.state === 'left' && now - left > (soon ? TIME.across : seconds * 1_500)
  const { step, chip, inside } = over ? here() : c.state === 'gone' ? gone() : c.waits ? waits() : going()

  function here() {
    return {
      ...{ step: 'over', chip: t`Arrived` },
      inside: (
        <>
          <Title className="sr-only">{t`${dollars(got ?? units)} arrived`}</Title>
          <Facts>
            {got !== undefined && got !== units && <Fact name={t`You got`}>{dollars(got)}</Fact>}
            <Fact name={t`Fee`}>{got === undefined || got === units ? t`None` : dollars(units - got)}</Fact>
            <Fact name={t`When`}>{fullDate(row?.at ?? now)}</Fact>
            <Fact name={t`From`} whole={c?.by}>
              {place}
            </Fact>
          </Facts>
          <div className="sc-foot">
            <Button onClick={() => go('/')}>{t`Done`}</Button>
            {c?.here && <OnRecord network={network} hash={c.here} />}
          </div>
        </>
      ),
    }
  }
  function gone() {
    return {
      ...{ step: 'gone', chip: '' },
      inside: (
        <>
          <div role="status">
            <Title className="sc-title">{t`It never left`}</Title>
            <p className="sc-say">{t`Your money is still on ${place}, in ${short(c?.by ?? '')}.`}</p>
          </div>
          <div className="sc-foot">
            <Button onClick={() => go('/add/from', { replace: true })}>{t`Try again`}</Button>
            <TextButton onClick={() => go('/')}>{t`Close`}</TextButton>
          </div>
        </>
      ),
    }
  }
  function waits() {
    return {
      ...{ step: 'waits', chip: '' },
      inside: (
        <>
          <div role="status">
            <Title className="sc-title">{t`Add ${'USDC'} to let it in`}</Title>
            <p className="sc-say">{t`It has left ${place}, and waits until this wallet can hold it. It can’t get lost.`}</p>
          </div>
          <div className="sc-foot">
            <Button
              onClick={() => open('/protection/coin', { typed: USDC[network], meant: USDC[network] })}
            >{t`Add ${'USDC'}`}</Button>
          </div>
        </>
      ),
    }
  }
  function going() {
    const sent = c?.state !== 'asked'
    return {
      ...{ step: 'going', chip: '' },
      inside: (
        <>
          <Title className="sc-title">
            {!sent ? t`Waiting for ${place}` : late ? t`Taking longer than usual` : t`On its way`}
          </Title>
          <Steps
            steps={[
              { name: t`Leave ${place}`, ms: 12_000 },
              { name: t`Arrive here`, ms: seconds * 1_000 },
            ]}
            done={sent ? 1 : 0}
            waits={!online}
          />
          <p className="sc-say min-h-12" role="status">
            {!online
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
                      : t`${place} takes its time to be sure. It’s here around ${clock(left + seconds * 1_000, now)}. You can close this.`}
          </p>
          <div className="sc-foot">
            <Button quiet onClick={() => go('/')}>{t`Close`}</Button>
            {sent &&
              c?.hash &&
              (late ? <ByHand from={c.from} hash={c.hash} /> : <RecordThere at={c.from} hash={c.hash} />)}
          </div>
        </>
      ),
    }
  }
  return (
    <Scene
      {...{ step }}
      state={stands}
      above={t`From ${place}`}
      held={<Coins amount={exact(units)} code="USDC" />}
      says=""
      chip={
        // Its room is there before the words are, so the sheet stays where it is.
        <Cross of={chip}>
          <span className="sc-chip">
            {chip && <Check size={18} />}
            {chip}
          </span>
        </Cross>
      }
    >
      {inside}
    </Scene>
  )
}

/**
 * Circle's own words about it, once it's late. They're all it takes to bring it to its end, and anyone may do that: whose
 * it is stands in them.
 */
export function ByHand({ from, hash }: { from: Parameters<typeof saidAbout>[1]; hash: string }) {
  const { network } = useSaved()
  return (
    <a
      href={saidAbout(network, from, hash)}
      target="_blank"
      rel="noreferrer"
      className="wl-text grid place-items-center"
    >
      {t`See what Circle says`}
    </a>
  )
}
/** The other network's own public record of it. */
export function RecordThere({ at, hash }: { at: Parameters<typeof placeAt>[1]; hash: string }) {
  const { network } = useSaved()
  const { record } = placeAt(network, at)
  return (
    <a
      href={`${record}/tx/${hash}`}
      target="_blank"
      rel="noreferrer"
      className="wl-text grid place-items-center"
    >
      {t`See it on ${OTHERS[at].name}`}
    </a>
  )
}

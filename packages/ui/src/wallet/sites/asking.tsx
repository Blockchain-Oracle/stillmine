/**
 * What a site asks them to sign, read by this device and tried out on Stellar. First what leaves and what comes, each coin
 * with its logo. Then everything else it would do, and only at the end of all that can it be approved.
 */
import { t } from '@lingui/core/macro'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import type { SiteAsk, SiteWho } from '@stillmine/core/server'
import type { Asked, Moves, SiteNo } from '@stillmine/core/sites'
import { short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useCalled, useHome, useNow, useSaved, useWaited, useWallet } from '../bindings.tsx'
import { Title, useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { codeOf } from '../pieces.tsx'
import { Details, offline, SeeRest, TextButton } from '../pieces-more.tsx'
import { Ends } from '../send/ends.tsx'
import { Foot, Line, Lines } from '../swap/deal.tsx'
import { useWhole } from '../whole.ts'
import { SiteLogo } from './logo.tsx'
import { type Around, Moving, Reach, Says, Stage, useHold } from './parts.tsx'
import { isContract, refusal, useSays } from './says.ts'
import { closes, siteName, unreached } from './visit.tsx'

/** Prices move while somebody reads. What's signed is the site's own paper either way. */
const RENEWS = 20_000

export function Asking({
  site,
  who,
  ask,
  hold,
  onAnswered,
}: Around & { site: string; who: SiteWho; ask: SiteAsk; onAnswered: () => void }) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { online } = useAround()
  const { busy, problem, ask: withKey, say } = usePasskey()
  const [refusing, setRefusing] = useState(false)
  const here = useWhileHere()
  useHold(hold, !!busy || refusing)
  const q = useQuery({
    queryKey: [network, owner, 'site-ask', site, ask.id],
    queryFn: () => wallet.readAsk(ask),
    refetchInterval: busy ? false : RENEWS,
    ...{
      staleTime: RENEWS,
      retry: 1,
      retryDelay: 300,
      gcTime: 0,
      structuralSharing: false,
      meta: { passing: true },
    },
  })
  const slow = useWaited(6_000, !q.data)
  const refuse = async (why: 'refused' | 'cant') => {
    setRefusing(true)
    say(undefined)
    try {
      await wallet.refuse(site, ask, why)
      onAnswered()
    } catch {
      setRefusing(false)
      say(unreached(site))
    }
  }
  const name = siteName(who)
  if (!q.data)
    return (
      <Stage is="reading">
        <Reach is="sees" who={who} />
        <Says big={t`${name} asks for something`}>
          {!online
            ? offline()
            : q.isError
              ? t`Couldn’t reach Stellar, so we can’t say what it would do yet.`
              : slow
                ? t`Still finding out what it would do.`
                : t`Finding out what it would do.`}
        </Says>
        {q.isError && online && (
          <Foot>
            <Button busy={q.isFetching} onClick={() => void q.refetch()}>{t`Try again`}</Button>
          </Foot>
        )}
      </Stage>
    )
  if ('no' in q.data)
    return (
      <Refused why={q.data.no} {...{ who, problem, refusing }} onClose={() => refuse('cant')}>
        {q.data.no === 'fails' && (
          <TextButton busy={q.isFetching} disabled={!online || refusing} onClick={() => void q.refetch()}>
            {t`Try it again`}
          </TextButton>
        )}
      </Refused>
    )
  const asked = q.data
  return (
    <Reading
      {...{ asked, who, refusing, problem }}
      busy={!!busy}
      onRefuse={() => refuse('refused')}
      onYes={() => void withKey('change', () => wallet.approve(site, ask, asked, here()))}
    />
  )
}

/** Something we never sign. The site hears that it won't happen. */
function Refused({
  why,
  who,
  problem,
  refusing,
  onClose,
  children,
}: {
  why: SiteNo
  who: SiteWho
  problem?: string | undefined
  refusing?: boolean
  onClose: () => void
  children?: ReactNode
}) {
  const [title, text] = refusal(why, siteName(who))
  return (
    <Stage is={why}>
      <Reach is="sees" who={who} />
      <Says big={title}>{text}</Says>
      <Foot wrong={problem}>
        <Button busy={refusing} onClick={onClose}>{t`Close`}</Button>
        {children}
      </Foot>
    </Stage>
  )
}

/**
 * Stellar tried out anything with a contract in it. A plain step isn't tried, so what they have is looked at here. The
 * fee comes out of the same XLM.
 */
function lacking(a: Asked, have: Held[]): (Moves & { has: bigint }) | undefined {
  const needs = new Map<string, bigint>()
  const add = (coin: string, units: bigint) => needs.set(coin, (needs.get(coin) ?? 0n) + units)
  for (const m of a.leaves) if (m.item === undefined && !isContract(m.coin)) add(m.coin, m.units)
  if (a.fee) add('native', a.fee)
  for (const [coin, units] of needs) {
    const has = have.find((h) => h.id === coin)?.free ?? 0n
    if (units > has) return { coin, units, has }
  }
  return undefined
}

/** A coin itself, and who made it. */
function Named({ id, coins }: { id: string; coins: Asked['coins'] }) {
  const { by, code } = useSays(coins)({ coin: id, units: 0n })
  return (
    <>
      {code ?? codeOf(id)}
      {by && <small>{t`Made by ${by}`}</small>}
    </>
  )
}

function Reading({
  asked: a,
  who,
  busy,
  refusing,
  problem,
  onRefuse,
  onYes,
}: {
  asked: Asked
  who: SiteWho
  busy: boolean
  refusing: boolean
  problem: string | undefined
  onRefuse: () => void
  onYes: () => void
}) {
  const { online } = useAround()
  const says = useSays(a.coins)
  const called = useCalled()
  const { sites, actions } = useWallet()
  const { data: home } = useHome()
  const now = useNow(5_000)
  const { visit } = sites ?? {}
  const name = siteName(who)

  // How much would arrive moves with the price. Anything else that changes is another request, to be read again.
  const parts = [...a.leaves, ...a.others, a.fee, a.memo, a.adds, a.drops, a.offers.length]
    .map((x) =>
      x && typeof x === 'object' && 'units' in x ? `${x.coin} ${x.item} ${x.units} ${x.to}` : `${x}`,
    )
    .join(' ')
  const { end, seen, down } = useWhole(parts)
  const lacks = home && lacking(a, holdings(home, actions))
  const others = a.others.filter((m) => m.plain)
  const to = [...new Set(a.leaves.flatMap((m) => m.to ?? []))]
  const still = ![a.leaves, a.arrives, a.adds, a.drops, a.offers, others].some((x) => x.length)
  return (
    <Stage is="asks">
      <header className="si-from">
        <SiteLogo of={who} size={44} />
        <div>
          <Title className="">{name}</Title>
          <small>{t`Asks for this`}</small>
        </div>
      </header>
      <Moving name={t`You give`} of={a.leaves} coins={a.coins} sign="−" />
      <Moving
        name={a.calls.length ? t`You get about` : t`You get at least`}
        of={a.arrives}
        coins={a.coins}
        sign="+"
      />
      {still && (
        <p className="ck-says">
          {t`We see no money moving. It can still change something you have on that site.`}
        </p>
      )}
      <Lines>
        {still && !!a.calls.length && (
          <Line name={t`It runs`}>{[...new Set(a.calls.map((c) => c.name))].join(', ')}</Line>
        )}
        {to.map((one) => (
          <Line key={one} name={t`Goes to`}>
            {called(one) !== short(one) && <span className="block">{called(one)}</span>}
            <Ends of={one} copies={false} />
            {to.length > 1 && (
              <small>
                {a.leaves
                  .filter((m) => m.to === one)
                  .map((m) => says(m).text)
                  .join(', ')}
              </small>
            )}
            {one.startsWith('C') && <small>{t`An app, not a person`}</small>}
          </Line>
        ))}
        {others.map((m) => (
          <Line key={`${m.coin} ${m.item} ${m.to}`} name={t`Someone else gets`}>
            {says(m).text}
            {says(m).by && <small>{t`Made by ${says(m).by ?? ''}`}</small>}
            {m.to && <Ends of={m.to} copies={false} />}
          </Line>
        ))}
        {a.adds.map((id) => (
          <Line key={id} name={t`New coin on your address`}>
            <Named id={id} coins={a.coins} />
          </Line>
        ))}
        {a.drops.map((id) => (
          <Line key={id} name={t`Coin taken off your address`}>
            <Named id={id} coins={a.coins} />
          </Line>
        ))}
        {a.offers.map((o) => (
          <Line
            key={`${o.sells.coin} ${o.buys.coin} ${o.sells.units}`}
            name={o.over ? t`Takes back an offer` : t`Leaves an offer`}
          >
            {o.over ? (
              <Named id={o.sells.coin} coins={a.coins} />
            ) : (
              <>
                {t`${says(o.sells).text} for ${says(o.buys).text}`}
                <small>{t`Until somebody takes it`}</small>
              </>
            )}
          </Line>
        ))}
        {a.memo && <Line name={t`Memo`}>{a.memo}</Line>}
        <Line name={t`Fee`}>
          {a.fee ? (
            <>
              {t`At most ${says({ coin: 'native', units: a.fee }).text}`}
              <small>{t`From your own XLM`}</small>
            </>
          ) : (
            t`None. The site pays it.`
          )}
        </Line>
        <Line name={t`Your address`}>
          {visit ? (
            <>
              {t`Open already`}
              <small>{closes(visit.until && visit.until - now)}</small>
            </>
          ) : (
            <>
              {t`Opens for ten minutes`}
              <small>{t`Not quantum-safe until it closes`}</small>
            </>
          )}
        </Line>
      </Lines>
      {!!a.calls.length && (
        <Details>{[...new Set(a.calls.map((c) => `${c.name} · ${short(c.contract)}`))].join('\n')}</Details>
      )}
      {a.twice && <p className="ck-says">{t`Once your address is open, ${name} has to ask again.`}</p>}
      <span ref={end} />
      <Foot
        wrong={
          problem ??
          (lacks &&
            t`It needs ${says(lacks).text}, and you have ${says({ ...lacks, units: lacks.has }).text}.`)
        }
      >
        {seen ? (
          <Button busy={busy} disabled={busy || refusing || !online || !!lacks} onClick={onYes}>
            {!online ? (
              t`You’re offline`
            ) : busy ? (
              t`Waiting`
            ) : (
              <>
                {t`Approve`} <FaceId size={20} />
              </>
            )}
          </Button>
        ) : (
          <SeeRest onClick={down} />
        )}
        <TextButton busy={refusing} disabled={busy || !online} onClick={onRefuse}>{t`Refuse`}</TextButton>
      </Foot>
    </Stage>
  )
}

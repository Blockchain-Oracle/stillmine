/**
 * What a site asks them to sign, read by this device and tried out on Stellar. The same page as a payment of their own:
 * what leaves is the big number, and everything else about it is under it.
 */
import { t } from '@lingui/core/macro'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import type { SiteAsk, SiteWho } from '@stillmine/core/server'
import type { Asked, Moves, SiteNo } from '@stillmine/core/sites'
import { short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useAround } from '../../../data.tsx'
import { FaceId } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import {
  useAroundWallet,
  useCalled,
  useHome,
  useMoney,
  useNow,
  useSaved,
  useWaited,
  useWallet,
} from '../../bindings.tsx'
import { Coins } from '../../drawn.tsx'
import { Title, useWhileHere } from '../../frame.tsx'
import { usePasskey } from '../../outside.tsx'
import { codeOf, Details, Fact, Facts, offline, SeeRest, TextButton, Wrong } from '../../pieces.tsx'
import { Own, useStands } from '../../protection/own.tsx'
import { Scene } from '../../scene.tsx'
import { useWhole } from '../../whole.ts'
import { isContract, refusal, useSays } from '../says.ts'
import { closes, siteName, unreached, useSiteBack } from '../visit.tsx'

/** Prices move while somebody reads. What's signed is the site's own paper either way. */
const RENEWS = 20_000

export function RequestPage({
  site,
  who,
  ask,
  onAnswered,
}: {
  site: string
  who: SiteWho
  ask: SiteAsk
  onAnswered: () => void
}) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { online } = useAround()
  const back = useSiteBack()
  const { busy, problem, ask: withKey, say } = usePasskey()
  const [refusing, setRefusing] = useState(false)
  const here = useWhileHere()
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
      <Own step="reading" onBack={back}>
        <Title className="sc-title">{t`${name} asks for something`}</Title>
        <p className="sc-say" role="status">
          {!online
            ? offline()
            : q.isError
              ? t`Couldn’t reach Stellar, so we can’t say what it would do yet.`
              : slow
                ? t`Still finding out what it would do.`
                : t`Finding out what it would do.`}
        </p>
        <div className="sc-foot">
          {q.isError && online && (
            <Button busy={q.isFetching} onClick={() => void q.refetch()}>{t`Try again`}</Button>
          )}
        </div>
      </Own>
    )
  if ('no' in q.data)
    return (
      <Refused why={q.data.no} {...{ name, problem, refusing }} onClose={() => refuse('cant')}>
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
      {...{ asked, name, refusing, problem }}
      busy={!!busy}
      onBack={busy ? undefined : back}
      onRefuse={() => refuse('refused')}
      onYes={() => void withKey('change', () => wallet.approve(site, ask, asked, here()))}
    />
  )
}

/** Something we never sign. The site hears that it won't happen. */
export function Refused({
  why,
  name,
  problem,
  refusing,
  onClose,
  children,
}: {
  why: SiteNo
  name: string
  problem?: string | undefined
  refusing?: boolean
  onClose: () => void
  children?: ReactNode
}) {
  const [title, text] = refusal(why, name)
  return (
    <Own step={why}>
      <Title className="sc-title">{title}</Title>
      <p className="sc-say" role="alert">
        {text}
      </p>
      <div className="sc-foot">
        <Wrong>{problem}</Wrong>
        <Button busy={refusing} onClick={onClose}>{t`Close`}</Button>
        {children}
      </div>
    </Own>
  )
}

/** What's on top: the one coin that leaves. With several, or none, it's what the wallet holds. */
export function useOnTop(asked: Asked | undefined) {
  const says = useSays(asked?.coins ?? {})
  const { money } = useMoney()
  const [one, ...more] = asked?.leaves ?? []
  const is = one && !more.length ? says(one) : undefined
  return is?.amount && is.code
    ? {
        above: t`You give`,
        held: <Coins amount={is.amount} code={is.code} />,
        says: is.usd === undefined ? '' : money(is.usd),
      }
    : undefined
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
  name,
  busy,
  refusing,
  problem,
  onBack,
  onRefuse,
  onYes,
}: {
  asked: Asked
  name: string
  busy: boolean
  refusing: boolean
  problem: string | undefined
  onBack: (() => void) | undefined
  onRefuse: () => void
  onYes: () => void
}) {
  const { online } = useAround()
  const state = useStands()
  const says = useSays(a.coins)
  const called = useCalled()
  const { sites, actions } = useWallet()
  const { data: home } = useHome()
  const now = useNow(5_000)
  const top = useOnTop(a)
  const { visit } = sites ?? {}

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
  const line = (m: Moves, key: string) => {
    const { text, by } = says(m)
    return (
      <span key={key} className="block">
        {text}
        {by && <small>{t`Made by ${by}`}</small>}
      </span>
    )
  }
  const inside = (
    <>
      <Title className="sc-title">{t`${name} asks for this`}</Title>
      {still && (
        <p className="sc-say">
          {t`We see no money moving. It can still change something you have on that site.`}
        </p>
      )}
      {a.twice && <p className="sc-say">{t`Once your address is open, ${name} has to ask again.`}</p>}
      <Facts>
        {still && !!a.calls.length && (
          <Fact name={t`It runs`}>{[...new Set(a.calls.map((c) => c.name))].join(', ')}</Fact>
        )}
        {!top && !!a.leaves.length && (
          <Fact name={t`You give`}>{a.leaves.map((m) => line(m, `${m.coin} ${m.item} ${m.to}`))}</Fact>
        )}
        {top && a.leaves[0] && says(a.leaves[0]).by && <Fact name={t`Made by`}>{says(a.leaves[0]).by}</Fact>}
        {!!a.arrives.length && (
          <Fact name={a.calls.length ? t`You get about` : t`You get at least`}>
            {a.arrives.map((m) => line(m, `${m.coin} ${m.item}`))}
          </Fact>
        )}
        {to.map((who) => (
          <Fact key={who} name={t`Goes to`} whole={who}>
            {to.length > 1 && a.leaves.filter((m) => m.to === who).map((m) => line(m, `${m.coin} ${m.item}`))}
            {called(who) !== short(who) && <span className="block">{called(who)}</span>}
            {who.startsWith('C') && t`An app, not a person`}
          </Fact>
        ))}
        {others.map((m) => (
          <Fact key={`${m.coin} ${m.item} ${m.to}`} name={t`Someone else gets`} whole={m.to}>
            {line(m, m.coin)}
          </Fact>
        ))}
        {a.adds.map((id) => (
          <Fact key={id} name={t`New coin on your address`}>
            <Named id={id} coins={a.coins} />
          </Fact>
        ))}
        {a.drops.map((id) => (
          <Fact key={id} name={t`Coin taken off your address`}>
            <Named id={id} coins={a.coins} />
          </Fact>
        ))}
        {a.offers.map((o) => (
          <Fact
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
          </Fact>
        ))}
        {a.memo && <Fact name={t`Memo`}>{a.memo}</Fact>}
        <Fact name={t`Fee`}>
          {a.fee ? (
            <>
              {t`At most ${says({ coin: 'native', units: a.fee }).text}`}
              <small>{t`From your own XLM`}</small>
            </>
          ) : (
            t`None. The site pays it.`
          )}
        </Fact>
        <Fact name={t`Your address`}>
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
        </Fact>
      </Facts>
      {!!a.calls.length && (
        <Details>{[...new Set(a.calls.map((c) => `${c.name} · ${short(c.contract)}`))].join('\n')}</Details>
      )}
      <span ref={end} />
      <div className="sc-foot">
        <Wrong>
          {problem ??
            (lacks &&
              t`It needs ${says(lacks).text}, and you have ${says({ ...lacks, units: lacks.has }).text}.`)}
        </Wrong>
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
      </div>
    </>
  )
  return top ? (
    <Scene {...{ state, onBack }} {...top} step="asks">
      {inside}
    </Scene>
  ) : (
    <Own step="asks" onBack={onBack}>
      {inside}
    </Own>
  )
}

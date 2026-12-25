import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import NumberFlow, { type Format } from '@number-flow/react'
import { TIME } from '@stillmine/core/config'
import { oneTimeOf } from '@stillmine/core/flow'
import { toUnits } from '@stillmine/core/money'
import { inNetwork } from '@stillmine/core/prefs'
import { activity } from '@stillmine/core/read/activity'
import { type Held, holdings, theirOwn, unpriced, worth } from '@stillmine/core/read/holdings'
import type { Home as HomeData, Leftover } from '@stillmine/core/read/home'
import { notesFor } from '@stillmine/core/read/view'
import { locale, ltr } from '@stillmine/core/say'
import { CHANGING, changeStopped, mayLeave, STANDS, WHY } from '@stillmine/core/words'
import { type CSSProperties, type RefObject, useEffect, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { AlertCircle, ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, ShieldTick } from '../icons.tsx'
import { Button } from '../parts.tsx'
import {
  useAroundWallet,
  useCalled,
  useHealth,
  useHome,
  useMoney,
  useSaved,
  useWaited,
  useWallet,
} from './bindings.tsx'
import { useBringBack } from './bringback.ts'
import { Page, useWide } from './frame.tsx'
import { ItemsGrid } from './items.tsx'
import { useLanding } from './landing.ts'
import { openAsk, useAsked } from './link.ts'
import {
  Again,
  brief,
  changed,
  codeOf,
  exact,
  fromWhom,
  Ghost,
  Logo,
  offline,
  places,
  sum,
  Unread,
  Words,
  Wrong,
} from './pieces.tsx'
import { trouble } from './protection/says.ts'
import { Rest } from './rest.tsx'
import { Rows } from './rows.tsx'
import type { Showing } from './sheets.tsx'
import { Tips } from './tips.tsx'

/** Under this much, a test wallet is offered some more. */
const LOW = 1_000_000_000n

export function HomePage({
  seen,
  show,
  free,
}: {
  seen: RefObject<HomeData | undefined>
  show: (s: Showing) => void
  /** Home is all they're looking at, so a question may come up. */
  free: boolean
}) {
  const q = useHome()
  const { actions, prefs } = useWallet()
  const { place, name, network, guard, words } = useSaved()
  const { wallet } = useAroundWallet()
  const called = useCalled()
  const { money } = useMoney()
  const around = useAround()
  const [, go] = useLocation()
  const { top, rows, news, first, late } = useLanding(q.data, seen, oneTimeOf(actions))

  const [seeing, setSeeing] = useState<'coins' | 'items'>(() =>
    window.history.state === 'items' || window.location.pathname.includes('/item') ? 'items' : 'coins',
  )
  const above = top && holdings(top, actions)
  const every = rows && holdings(rows, actions)
  const list = every?.filter((h) => !prefs.hiddenCoins.includes(inNetwork(network, h.id)))
  const away = every?.filter((h) => prefs.hiddenCoins.includes(inNetwork(network, h.id))) ?? []
  const total = above && worth(above)
  const empty = !!top && !top.opened
  // A wallet here is on Stellar from its first second. Only the test network ever forgets one: it starts over at times.
  const wiped = empty && !!place.friendbot
  const failed = !top && (q.isError || !around.online)
  const loading = !top && !failed
  // A fresh answer usually takes less than this. Said any sooner, the line would only flicker.
  const waited = useWaited(2_000)
  const slow = useWaited(TIME.slow) && loading
  /** We can't say how it stands now, only how it stood. */
  const own = !!prefs.servers?.[network]
  const old = top && (q.isError || !around.online || waited) ? notesFor(q, around, own)[0] : undefined
  const none = above ? unpriced(above) : 0
  const but =
    total === undefined
      ? t`No price right now`
      : none
        ? plural(none, { one: '# coin has no price', other: '# coins have no price' })
        : ''
  // On the first money ever, the good news gets its moment and the warning follows it.
  const xlm = list?.find((h) => h.id === 'native')
  const needs = useNeeds(rows, first)
  const { ask, warn, due } = needs
  // Once, after the money has landed and been read. Whatever they answer, it won't come up by itself again.
  const asks = due && free && !news && rows === q.data
  useEffect(() => {
    if (asks) void wallet.wordsAsked().then(() => go('/backup'))
  }, [asks, wallet, go])

  const wide = useWide()
  const all = activity(actions, rows?.history?.rows ?? [], { now: around.now, guard })
  const items = [...all.now, ...all.months.flatMap((m) => m.items)]
  const isNew = (hash: string) => !!news?.hashes.includes(hash)
  // The oldest one closes as the new one opens, so the list never jumps.
  const latest = items.slice(0, 3 + items.filter((i) => i.from === 'stellar' && isNew(i.row.hash)).length)

  return (
    <main className="wl-page">
      <header className="wl-head">
        <button type="button" className="wl-who" onClick={() => show({ kind: 'wallets' })}>
          {name} <ChevronDown size={16} />
        </button>
        {place.friendbot && (
          <span className="wl-net">
            <Trans>Test money</Trans>
          </span>
        )}
      </header>

      <section className="wl-money" aria-label={t`Balance`}>
        <h1 className="sr-only">
          <Trans>Home</Trans>
        </h1>
        {total !== undefined ? (
          <Total usd={total} />
        ) : failed || top ? (
          <p className="wl-total wl-none">—</p>
        ) : (
          <p className="wl-total" role="status" aria-label={t`Loading your balance`}>
            <span className="ghost" style={{ width: 220, height: 46 }} />
          </p>
        )}
        <p className="wl-line" role="status">
          {news ? (
            <span key="news" className="wl-news">
              {t`${ltr(`+${brief(news.amount)} ${news.code}`)} from ${fromWhom(news, called)}`}
            </span>
          ) : old ? (
            <span key="old">{old}</span>
          ) : top && !top.oldKey && ask?.unsure ? (
            <span key="unsure">{[ask.unsure, but].filter(Boolean).join(' · ')}</span>
          ) : top && !top.oldKey ? (
            <span key="safe" className="wl-safe">
              <ShieldTick size={18} /> <Trans>Quantum-safe</Trans>
              {but && <small> · {but}</small>}
            </span>
          ) : wiped ? (
            ' '
          ) : top ? (
            <span key="not-yet">{but ? `${t`Not quantum-safe`} · ${but}` : t`Not quantum-safe yet`}</span>
          ) : slow ? (
            <span key="slow">
              <Trans>Still trying to reach Stellar</Trans>
            </span>
          ) : loading ? (
            <span className="ghost" style={{ width: 128, height: 16 }} />
          ) : (
            ' '
          )}
        </p>
      </section>

      <div className="wl-do">
        <Button
          quiet={!top || empty || ask?.cut || q.isError}
          disabled={!top || empty || !around.online || ask?.cut}
          onClick={() => go('/send', { state: Date.now() })}
        >
          <ArrowUp size={20} /> {t`Send`}
        </Button>
        <Button
          quiet={!empty || wiped}
          disabled={wiped}
          onClick={() => go('/receive', { state: Date.now() })}
        >
          <ArrowDown size={20} /> {t`Receive`}
        </Button>
      </div>

      {top?.trouble && (
        <p className="wl-ask" data-calm role="status">
          <AlertCircle size={20} />
          <span>
            <Trans>Stellar has a problem right now</Trans>
            <small>
              <Trans>
                <bdi>{top.trouble}</bdi> Your money is safe.
              </Trans>
            </small>
          </span>
        </p>
      )}
      {top && q.isError && around.online && own && (
        <Link href="/settings/network" className="wl-ask">
          <AlertCircle size={20} />
          <span>
            <Trans>Your server isn’t answering</Trans>
            <small>
              <Trans>Go back to ours</Trans>
            </small>
          </span>
          <ChevronRight size={20} />
        </Link>
      )}
      <NeedsYou needs={needs} show={show} late={late} />

      {/* One thing at a time: a warning comes before any tip, and so does the first money. */}
      {rows?.opened && !warn && !ask && !needs.waits && !old && !first && words && <Tips late={late} />}

      {/* Its words never change, so they're there from the first moment and nothing under them jumps. */}
      {(rows?.opened || loading) && (
        <Words
          name={t`What you have`}
          all={[
            ['coins', t`Coins`],
            ['items', t`Collectibles`],
          ]}
          now={seeing}
          onPick={setSeeing}
        />
      )}
      <section className="wl-coins" aria-label={seeing === 'items' ? t`Your collectibles` : t`Your coins`}>
        {seeing === 'items' && rows?.opened ? (
          <ItemsGrid />
        ) : wiped ? (
          // On a wide screen the panel says it.
          !wide && (
            <div className="wl-broken">
              <h2>{startedOver()}</h2>
              <p>{forgets()}</p>
              <Button className="mt-4 !h-12 !w-auto" onClick={() => wallet.add(network)}>
                {t`Make a new wallet`}
              </Button>
            </div>
          )
        ) : empty ? (
          <div className="wl-broken">
            <h2>
              <Trans>No money here yet</Trans>
            </h2>
            <p>
              <Trans>Receive some and you’ll see it land.</Trans>
            </p>
          </div>
        ) : list ? (
          <ul>
            {list.map((h) => (
              <Coin key={h.id} coin={h} onPress={() => go(`/coin/${h.id}`)} />
            ))}
            {rows?.opened && !rows.oldKey && !ask?.cut && (
              <li>
                <Link href="/protection/coin" className="wl-row wl-quiet">
                  <span className="wl-mark">
                    <Plus size={20} />
                  </span>
                  <span className="wl-name">
                    <Trans>Add a coin</Trans>
                  </span>
                </Link>
              </li>
            )}
            {away.length > 0 && (
              <li>
                {/* The total above still counts them. */}
                <Link href="/settings/hidden" className="wl-extra">
                  <Trans>{away.length} hidden</Trans>
                  <span>
                    {!!worth(away) && `· ${money(worth(away) ?? 0)} `}· <u>{t`Show`}</u>
                  </span>
                </Link>
              </li>
            )}
          </ul>
        ) : failed ? (
          <Unread online={around.online} busy={q.isFetching} onAgain={() => q.refetch()} />
        ) : (
          <ul role="status" aria-label={t`Loading your coins`}>
            {[124, 56].map((w) => (
              <li key={w}>
                <Ghost name={w} mark="wl-logo" />
              </li>
            ))}
            <li>
              <Ghost name={88} mark="wl-mark" plain />
            </li>
          </ul>
        )}
      </section>

      {place.friendbot && !old && !wiped && xlm && xlm.units < LOW && <TestMoney />}

      {loading && (
        <div className="wl-latest" aria-hidden="true">
          <h2>
            <span className="ghost" style={{ width: 48, height: 14 }} />
          </h2>
          {[132, 120, 126].map((w) => (
            <Ghost key={w} name={w} mark="wl-mark" />
          ))}
        </div>
      )}
      {seeing === 'coins' && (!!latest.length || (rows && !rows.history)) && (
        <section className="wl-latest" aria-label={t`Latest`}>
          <h2>
            <Trans>Latest</Trans>
          </h2>
          <Rows
            items={latest}
            show={show}
            keyOf={(i) => (i.from === 'here' ? i.id : `${i.row.hash}${i.row.kind}${i.row.coin?.id}`)}
            look={(i, n) =>
              i.from === 'stellar' && isNew(i.row.hash) ? 'wl-fresh' : n > 2 ? 'wl-leaving' : ''
            }
          />
          {rows && !rows.history && <Again onClick={() => void q.refetch()}>{t`Couldn’t load this.`}</Again>}
        </section>
      )}
    </main>
  )
}

const startedOver = () => t`The test network started over`
const forgets = () => t`It does at times, and forgets everyone. Real money never does this.`
/** On a wide screen, in place of an address nothing can be sent to. */
export function StartedOver() {
  const { wallet } = useAroundWallet()
  const { network } = useSaved()
  return (
    <Page title={startedOver()} rest={<Rest asks />}>
      <p className="wl-say">{forgets()}</p>
      <div className="wl-foot">
        <Button onClick={() => wallet.add(network)}>{t`Make a new wallet`}</Button>
      </div>
    </Page>
  )
}

/** Everything waiting for the person, on Home and on top of Activity. `first`: the good news goes before it. */
export function useNeeds(home?: HomeData, first?: boolean) {
  const { actions, change } = useWallet()
  const { network, words, asked } = useSaved()
  const settled = !!home?.opened && !first
  const ask = useAsk(settled && !home.oldKey)
  const { data: h } = useHealth(false)
  const link = useAsked()
  return {
    stuck: actions.find((a) => a.state === 'halfway' && a.stuck),
    // One that's still being handled has its own row. This is for money nobody is looking after.
    left: home?.leftovers?.find((l) => !actions.some((a) => a.job.onward?.helper === l.helper)),
    warn: settled && home.oldKey && home.coins.some((c) => toUnits(c.amount) > 0n),
    ask,
    /** What a link asked for, while they get the money for it. */
    waits: link?.later && link.link.kind === 'ask' ? link.link : undefined,
    /** Money of their own is here, and nobody has asked them for a backup yet. Anything wrong with the wallet goes first. */
    due: settled && !home.oldKey && !!h && !ask && !change && !words && !asked && theirOwn(home, network),
  }
}

export function NeedsYou({
  needs: { stuck, left, warn, ask, waits },
  show,
  late,
}: {
  needs: ReturnType<typeof useNeeds>
  show: (s: Showing) => void
  late?: boolean
}) {
  const called = useCalled()
  const [at] = useLocation()
  /** The page it leads to is open beside it, and says the same. */
  const wide = useWide()
  const beside = wide && (at.startsWith('/protection') || (!!warn && at.startsWith('/bring')))
  return (
    <>
      {stuck && (
        <button type="button" className="wl-ask" onClick={() => show({ kind: 'action', id: stuck.id })}>
          <AlertCircle size={20} />
          <span>
            <Trans>
              {called(stuck.what.to)} didn’t take {sum(stuck.what)}
            </Trans>
            <small>
              <Trans>It’s still yours. Finish it, or bring it back</Trans>
            </small>
          </span>
          <ChevronRight size={20} />
        </button>
      )}
      {!stuck && left && <LeftOver key={left.helper} of={left} />}
      {/* It's why they came, so it goes before a backup. Not before anything that's wrong. */}
      {waits && !warn && (!ask || ask.to === '/backup') ? (
        <button type="button" className="wl-ask" data-calm onClick={() => openAsk(waits)}>
          <Logo id={waits.ask.coin ?? 'native'} code={codeOf(waits.ask.coin)} />
          <span>
            {waits.ask.amount
              ? t`Pay ${ltr(`${exact(toUnits(waits.ask.amount))}\u00a0${codeOf(waits.ask.coin)}`)}`
              : t`Pay in ${codeOf(waits.ask.coin)}`}
            <small>{t`To ${called(waits.ask.to)}`}</small>
          </span>
          <ChevronRight size={20} />
        </button>
      ) : (
        !warn &&
        ask &&
        !beside && (
          <Link href={ask.to} className={`wl-ask ${late ? 'wl-late' : ''}`} data-calm={ask.calm || undefined}>
            {ask.coin ? (
              <Logo {...ask.coin} />
            ) : ask.calm ? (
              <ShieldTick size={20} />
            ) : (
              <AlertCircle size={20} />
            )}
            <span>
              {ask.title}
              <small>{ask.text}</small>
            </span>
            <ChevronRight size={20} />
          </Link>
        )
      )}
      {warn && !beside && (
        <Link href="/bring" className={`wl-ask ${late ? 'wl-late' : ''}`}>
          <AlertCircle size={20} />
          <span>
            <Trans>Your old key can still move money</Trans>
            <small>
              <Trans>Get quantum-safe</Trans>
            </small>
          </span>
          <ChevronRight size={20} />
        </Link>
      )}
    </>
  )
}

const notFully = () => t`Not fully safe yet`
interface Ask {
  title: string
  text: string
  to: string
  calm?: boolean
  /** What's said over it in place of "Quantum-safe". */
  unsure?: string
  /** The coin it's about. */
  coin?: { id: string; code: string }
  /** This device can't open the wallet anymore. */
  cut?: boolean
}
/** What the wallet itself needs from them, the most pressing first. `ready`: it's on Stellar, and that has settled. */
function useAsk(ready: boolean): Ask | undefined {
  const { change } = useWallet()
  const { words, asked, key } = useSaved()
  // It takes Stellar's whole library, so it waits until Home has been seen.
  const seen = useWaited(4_000)
  const { data: h } = useHealth(ready && seen && !change)
  if (change) {
    const says = CHANGING[change.want.kind](change.want)
    const id = change.want.kind === 'coin' ? change.want.coin : undefined
    const coin = id && { coin: { id, code: id.split(':')[0] ?? id } }
    if (change.stopped)
      return {
        title: changeStopped(change.stopped, mayLeave(change)).title,
        text: says.doing,
        to: '/protection',
        unsure: change.stopped.open ? t`Change not finished` : undefined,
      }
    // Before our server has it, or when it's away, closing the wallet would stop it.
    const stay = change.alone || change.step === 'reading' || change.step === 'storing'
    return change.step === 'done'
      ? {
          ...{ title: says.done, text: t`See it`, to: '/protection', calm: true, ...coin },
          // Another wallet's key opens it from here on, and that one is an ordinary key.
          unsure: change.want.kind === 'leave' ? t`Not quantum-safe` : undefined,
        }
      : {
          title: says.doing,
          text: stay ? t`Keep this open` : t`It finishes by itself`,
          to: '/protection',
          calm: true,
          ...coin,
        }
  }
  if (h && h.stands !== 'left' && !h.keys.includes(key))
    return {
      ...{ title: t`This device was removed`, text: t`See what you can do`, to: '/protection' },
      ...{ unsure: h.stands === 'open' || h.stands === 'loose' ? notFully() : undefined, cut: true },
    }
  const wrong = trouble(h) ?? (h?.stands === 'left' ? STANDS.left : undefined)
  if (h && wrong)
    return {
      ...{ title: wrong.title, text: wrong.fix, to: '/protection' },
      unsure:
        h.stands === 'open'
          ? t`Change not finished`
          : h.stands === 'loose'
            ? notFully()
            : h.stands === 'left'
              ? t`Not quantum-safe`
              : undefined,
    }
  // They were asked on a page of its own, and put it off.
  if (ready && !words && asked)
    return {
      title: t`Back up your wallet`,
      text: t`The way back if you lose your passkey`,
      to: '/backup',
    }
  return undefined
}

/** Digits roll like a counter coming to rest. */
const ROLL = { duration: 800, easing: 'cubic-bezier(.2, .9, .25, 1)' }

function Total({ usd }: { usd: number }) {
  const { money, parts } = useMoney()
  const { value, format } = parts(usd)
  // Its width in its own size, so a long balance shrinks to fit and never wraps.
  const wide = [...money(usd)].reduce((w, c) => w + (/[,.\s]/.test(c) ? 0.3 : 0.64), 0)
  return (
    <p className="wl-total" style={{ '--wide': wide } as CSSProperties}>
      <NumberFlow
        value={value}
        locales={locale()}
        format={format as Format}
        transformTiming={ROLL}
        spinTiming={ROLL}
        opacityTiming={{ duration: 250, easing: 'ease-out' }}
      />
    </p>
  )
}

function Coin({ coin: h, onPress }: { coin: Held; onPress: () => void }) {
  const { parts, price } = useMoney()
  const day =
    h.usd !== undefined && h.day ? (
      <>
        <span>{changed(h.day)}</span> <span>{t`in 24h`}</span>
      </>
    ) : undefined
  const usd = h.usd === undefined ? undefined : parts(h.usd)
  const n = Number(h.amount)
  const p = places(n)
  return (
    <li data-coin={h.id}>
      <button type="button" className="wl-row" onClick={onPress}>
        <Logo id={h.id} code={h.code} />
        <span className="wl-name">
          {h.name === h.code ? (
            h.name
          ) : (
            <>
              <span className="wl-long">{h.name}</span>
              <span className="wl-short">{h.code}</span>
            </>
          )}
          {h.going > 0n ? (
            <small>{t`Sending ${ltr(`${brief(String(Number(h.going) / 1e7))} ${h.code}`)}`}</small>
          ) : (
            day && <small className="wl-day">{day}</small>
          )}
        </span>
        {/* Only where there's room. Under the name says the same on a phone. */}
        {h.each !== undefined && (
          <span className="wl-each">
            <span>{price(h.each)}</span>
            <span>{day ?? t`No change`}</span>
          </span>
        )}
        <span className="wl-worth">
          <span>
            {usd === undefined ? (
              '—'
            ) : (
              <NumberFlow
                value={usd.value}
                locales={locale()}
                format={usd.format as Format}
                transformTiming={ROLL}
                spinTiming={ROLL}
              />
            )}
          </span>
          <span>
            {n >= 1e9 ? (
              brief(h.amount)
            ) : (
              <NumberFlow
                value={Math.trunc(n * 10 ** p) / 10 ** p}
                locales={locale()}
                format={{ maximumFractionDigits: p }}
                transformTiming={ROLL}
                spinTiming={ROLL}
              />
            )}
            <span className={h.name === h.code ? 'wl-same' : undefined}> {h.code}</span>
          </span>
        </span>
      </button>
    </li>
  )
}

/** Money at a one-time address that did its work: a refund, or something sent to it later. */
function LeftOver({ of: l }: { of: Leftover }) {
  const { online } = useAround()
  const { busy, problem, elsewhere, bring } = useBringBack()
  return (
    <>
      <button type="button" className="wl-ask" disabled={busy || !online} onClick={() => void bring(l)}>
        <AlertCircle size={20} />
        <span>
          {t`${ltr(`${exact(l.xlm)} XLM`)} is at a safe address of yours`}
          <small>{busy ? t`Bringing it home` : t`Bring it home`}</small>
        </span>
        <ChevronRight size={20} />
      </button>
      {(problem || elsewhere || !online) && (
        <div className="mt-3">
          <Wrong>
            {!online
              ? offline()
              : elsewhere
                ? t`Another device sent this. Bring it back from there.`
                : problem}
          </Wrong>
        </div>
      )}
    </>
  )
}

/** Only on the test network, and only while there's next to nothing to try things with. */
export function TestMoney({ main }: { main?: boolean }) {
  const { server } = useAroundWallet()
  const { place, owner } = useSaved()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const ask = async () => {
    setBusy(true)
    setProblem(undefined)
    const a = await server.testMoney(place.id, owner).catch(() => undefined)
    // It stays busy until the money lands: that's what was asked for, not a promise of it.
    if (a?.ok) return
    setBusy(false)
    setProblem(
      a?.reason.code === 'limit'
        ? t`You’ve had today’s test money. Send some here from another wallet.`
        : a
          ? t`${WHY[a.reason.code]}. Try again in a minute.`
          : t`Couldn’t reach our server. Try again.`,
    )
  }
  return (
    <div className={main ? 'contents' : 'mt-3 grid gap-2.5'}>
      <Button quiet={!main} busy={busy} onClick={ask}>
        {busy
          ? t`On its way`
          : t`Get ${ltr(`${new Intl.NumberFormat(locale()).format(10_000)} XLM`)} to test with`}
      </Button>
      <Wrong>{problem}</Wrong>
    </div>
  )
}

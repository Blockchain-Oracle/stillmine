import NumberFlow, { type Format } from '@number-flow/react'
import { TIME } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import { inNetwork } from '@stillmine/core/prefs'
import { activity } from '@stillmine/core/read/activity'
import { type Held, holdings, unpriced, worth } from '@stillmine/core/read/holdings'
import type { Home as HomeData, Leftover } from '@stillmine/core/read/home'
import { notesFor } from '@stillmine/core/read/view'
import { CHANGING, changeStopped, mayLeave, STANDS, WHY } from '@stillmine/core/words'
import { type CSSProperties, type RefObject, useState } from 'react'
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
import { ItemsGrid } from './items.tsx'
import { useLanding } from './landing.ts'
import { brief, exact, fromWhom, Ghost, Logo, OFFLINE, places, sum, Unread, Words, Wrong } from './pieces.tsx'
import { trouble } from './protection/says.ts'
import { useBringBack } from './receipt.tsx'
import { Rows } from './rows.tsx'
import type { Showing } from './sheets.tsx'
import { Tips } from './tips.tsx'

/** Under this much, a test wallet is offered some more. */
const LOW = 1_000_000_000n

export function HomePage({
  seen,
  show,
}: {
  seen: RefObject<HomeData | undefined>
  show: (s: Showing) => void
}) {
  const q = useHome()
  const { actions, prefs } = useWallet()
  const { place, name, network } = useSaved()
  const { wallet } = useAroundWallet()
  const called = useCalled()
  const { money } = useMoney()
  const around = useAround()
  const [, go] = useLocation()
  const { top, rows, news, first, late } = useLanding(q.data, seen)

  const [seeing, setSeeing] = useState<'coins' | 'items'>(() =>
    window.history.state === 'items' ? 'items' : 'coins',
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
  const old = top && (q.isError || !around.online || waited) ? notesFor(q, around)[0] : undefined
  const none = above ? unpriced(above) : 0
  const but =
    total === undefined
      ? ' · No price right now'
      : none
        ? ` · ${none === 1 ? '1 coin has' : `${none} coins have`} no price`
        : ''
  // On the first money ever, the good news gets its moment and the warning follows it.
  const xlm = list?.find((h) => h.id === 'native')
  const needs = useNeeds(rows, first)
  const { ask, warn } = needs

  const all = activity(actions, rows?.history?.rows ?? [], around.now)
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
        {place.friendbot && <span className="wl-net">Test money</span>}
      </header>

      <section className="wl-money" aria-label="Balance">
        <h1 className="sr-only">Home</h1>
        {total !== undefined ? (
          <Total usd={total} />
        ) : failed || top ? (
          <p className="wl-total wl-none">—</p>
        ) : (
          <p className="wl-total" role="status" aria-label="Loading your balance">
            <span className="ghost" style={{ width: 220, height: 46 }} />
          </p>
        )}
        <p className="wl-line" role="status">
          {news ? (
            <span key="news" className="wl-news">
              +{brief(news.amount)} {news.code} from {fromWhom(news, called)}
            </span>
          ) : old ? (
            <span key="old">{old}</span>
          ) : top && !top.oldKey && ask?.unsure ? (
            <span key="unsure">{but.slice(3) || ' '}</span>
          ) : top && !top.oldKey ? (
            <span key="safe" className="wl-safe">
              <ShieldTick size={18} /> Quantum-safe
              {but && <small>{but}</small>}
            </span>
          ) : wiped ? (
            ' '
          ) : top ? (
            <span key="not-yet">Not quantum-safe{but || ' yet'}</span>
          ) : slow ? (
            <span key="slow">Still trying to reach Stellar</span>
          ) : loading ? (
            <span className="ghost" style={{ width: 128, height: 16 }} />
          ) : (
            ' '
          )}
        </p>
      </section>

      <div className="wl-do">
        <Button
          quiet={!top || empty || ask?.cut}
          disabled={!top || empty || !around.online || ask?.cut}
          onClick={() => go('/send')}
        >
          <ArrowUp size={20} /> Send
        </Button>
        <Button quiet={!empty || wiped} disabled={wiped} onClick={() => go('/receive')}>
          <ArrowDown size={20} /> Receive
        </Button>
      </div>

      {top?.trouble && (
        <p className="wl-ask" data-calm role="status">
          <AlertCircle size={20} />
          <span>
            Stellar has a problem right now
            <small>{top.trouble} Your money is safe.</small>
          </span>
        </p>
      )}
      {top && q.isError && around.online && prefs.servers?.[network] && (
        <Link href="/settings/network" className="wl-ask">
          <AlertCircle size={20} />
          <span>
            Your server isn’t answering
            <small>Go back to ours</small>
          </span>
          <ChevronRight size={20} />
        </Link>
      )}
      <NeedsYou needs={needs} show={show} late={late} />

      {/* One thing at a time: a warning comes before any tip, and so does the first money. */}
      {rows?.opened && !warn && !ask && !old && !first && <Tips late={late} />}

      {rows?.opened && (
        <Words
          name="What you have"
          all={[
            ['coins', 'Coins'],
            ['items', 'Collectibles'],
          ]}
          now={seeing}
          onPick={setSeeing}
        />
      )}
      <section className="wl-coins" aria-label={seeing === 'items' ? 'Your collectibles' : 'Your coins'}>
        {seeing === 'items' && rows?.opened ? (
          <ItemsGrid />
        ) : wiped ? (
          <div className="wl-broken">
            <h2>The test network started over</h2>
            <p>It does at times, and forgets everyone. Real money never does this.</p>
            <Button className="mt-4 !h-12 !w-auto" onClick={() => wallet.add(network)}>
              Make a new wallet
            </Button>
          </div>
        ) : empty ? (
          <div className="wl-broken">
            <h2>No money here yet</h2>
            <p>Receive some and you’ll see it land.</p>
          </div>
        ) : list ? (
          <ul>
            {list.map((h) => (
              <Coin key={h.id} coin={h} onPress={() => go(`/coin/${h.id}`)} />
            ))}
            {rows?.opened && !rows.oldKey && (
              <li>
                <Link href="/protection/coin" className="wl-row wl-quiet">
                  <span className="wl-mark">
                    <Plus size={20} />
                  </span>
                  <span className="wl-name">Add a coin</span>
                </Link>
              </li>
            )}
            {away.length > 0 && (
              <li>
                {/* The total above still counts them. */}
                <Link href="/settings/hidden" className="wl-extra">
                  {away.length} hidden{!!worth(away) && ` · ${money(worth(away) ?? 0)}`}
                </Link>
              </li>
            )}
          </ul>
        ) : failed ? (
          <Unread online={around.online} busy={q.isFetching} onAgain={() => q.refetch()} />
        ) : (
          <ul role="status" aria-label="Loading your coins">
            {[124, 56].map((w) => (
              <li key={w}>
                <Ghost name={w} mark="wl-logo" />
              </li>
            ))}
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
        <section className="wl-latest" aria-label="Latest">
          <h2>Latest</h2>
          <Rows
            items={latest}
            show={show}
            keyOf={(i) => (i.from === 'here' ? i.id : `${i.row.hash}${i.row.kind}${i.row.coin?.id}`)}
            look={(i, n) =>
              i.from === 'stellar' && isNew(i.row.hash) ? 'wl-fresh' : n > 2 ? 'wl-leaving' : ''
            }
          />
          {rows && !rows.history && <p className="wl-say !mt-1">Couldn’t load this right now.</p>}
        </section>
      )}
    </main>
  )
}

/** Everything waiting for the person, on Home and on top of Activity. `first`: the good news goes before it. */
export function useNeeds(home?: HomeData, first?: boolean) {
  const { actions } = useWallet()
  const settled = !!home?.opened && !first
  return {
    stuck: actions.find((a) => a.state === 'halfway' && a.stuck),
    // One that's still being handled has its own row. This is for money nobody is looking after.
    left: home?.leftovers?.find((l) => !actions.some((a) => a.job.onward?.helper === l.helper)),
    warn: settled && home.oldKey && home.coins.some((c) => toUnits(c.amount) > 0n),
    ask: useAsk(settled && !home.oldKey),
  }
}

export function NeedsYou({
  needs: { stuck, left, warn, ask },
  show,
  late,
}: {
  needs: ReturnType<typeof useNeeds>
  /** Missing: the payment has a row of its own on this page. */
  show?: (s: Showing) => void
  late?: boolean
}) {
  const called = useCalled()
  return (
    <>
      {show && stuck && (
        <button type="button" className="wl-ask" onClick={() => show({ kind: 'action', id: stuck.id })}>
          <AlertCircle size={20} />
          <span>
            {called(stuck.what.to)} didn’t take {sum(stuck.what)}
            <small>It’s still yours. Finish it, or bring it back</small>
          </span>
          <ChevronRight size={20} />
        </button>
      )}
      {!stuck && left && <LeftOver key={left.helper} of={left} />}
      {!warn && ask && (
        <Link href={ask.to} className={`wl-ask ${late ? 'wl-late' : ''}`} data-calm={ask.calm || undefined}>
          {ask.calm ? <ShieldTick size={20} /> : <AlertCircle size={20} />}
          <span>
            {ask.title}
            <small>{ask.text}</small>
          </span>
          <ChevronRight size={20} />
        </Link>
      )}
      {warn && (
        <Link href="/bring" className={`wl-ask ${late ? 'wl-late' : ''}`}>
          <AlertCircle size={20} />
          <span>
            Your old key can still move money
            <small>Get quantum-safe</small>
          </span>
          <ChevronRight size={20} />
        </Link>
      )}
    </>
  )
}

interface Ask {
  title: string
  text: string
  to: string
  calm?: boolean
  /** "Quantum-safe" isn't said over this. */
  unsure?: boolean
  /** This device can't open the wallet anymore. */
  cut?: boolean
}
/** What the wallet itself needs from them, the most pressing first. `ready`: there's money, and it's settled. */
function useAsk(ready: boolean): Ask | undefined {
  const { change } = useWallet()
  const { words, key } = useSaved()
  // It takes Stellar's whole library, so it waits until Home has been seen.
  const seen = useWaited(4_000)
  const { data: h } = useHealth(ready && seen && !change)
  if (change) {
    const says = CHANGING[change.want.kind](change.want)
    if (change.stopped)
      return {
        title: changeStopped(change.stopped, mayLeave(change)).title,
        text: says.doing,
        to: '/protection',
        unsure: change.stopped.open,
      }
    // Before our server has it, or when it's away, closing the wallet would stop it.
    const stay = change.alone || change.step === 'reading' || change.step === 'storing'
    return change.step === 'done'
      ? { title: says.done, text: 'See it', to: '/protection', calm: true }
      : {
          title: says.doing,
          text: stay ? 'Keep this open' : 'It finishes by itself',
          to: '/protection',
          calm: true,
        }
  }
  if (h && h.stands !== 'left' && !h.keys.includes(key))
    return {
      ...{ title: 'This device was removed', text: 'It can’t open this wallet', to: '/protection' },
      ...{ unsure: true, cut: true },
    }
  const wrong = trouble(h) ?? (h?.stands === 'left' ? STANDS.left : undefined)
  if (h && wrong)
    return { title: wrong.title, text: wrong.fix, to: '/protection', unsure: h.stands !== 'renews' }
  if (ready && !words)
    return {
      title: 'Save your backup words',
      text: 'The way back if you lose your passkey',
      to: '/protection/words',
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
        locales="en-US"
        format={format as Format}
        transformTiming={ROLL}
        spinTiming={ROLL}
        opacityTiming={{ duration: 250, easing: 'ease-out' }}
      />
    </p>
  )
}

function Coin({ coin: h, onPress }: { coin: Held; onPress: () => void }) {
  const { parts } = useMoney()
  const usd = h.usd === undefined ? undefined : parts(h.usd)
  const n = Number(h.amount)
  const p = places(n)
  return (
    <li data-coin={h.id}>
      <button type="button" className="wl-row" onClick={onPress}>
        <Logo id={h.id} code={h.code} />
        <span className="wl-name">
          {h.name}
          {h.leaving > 0n ? (
            <small>
              Sending {brief(String(Number(h.leaving) / 1e7))} {h.code}
            </small>
          ) : (
            h.usd !== undefined &&
            !!h.day && (
              <small>
                {h.day < 0 ? 'Down' : 'Up'} {Math.abs(h.day * 100).toFixed(1)}% in 24h
              </small>
            )
          )}
        </span>
        <span className="wl-worth">
          <span>
            {usd === undefined ? (
              '—'
            ) : (
              <NumberFlow
                value={usd.value}
                locales="en-US"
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
                locales="en-US"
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
          {exact(l.xlm)} XLM is at a safe address of yours
          <small>{busy ? 'Bringing it home' : 'Bring it home'}</small>
        </span>
        <ChevronRight size={20} />
      </button>
      {(problem || elsewhere || !online) && (
        <div className="mt-3">
          <Wrong>
            {!online ? OFFLINE : elsewhere ? 'Another device sent this. Bring it back from there.' : problem}
          </Wrong>
        </div>
      )}
    </>
  )
}

/** Only on the test network, and only while there's next to nothing to try things with. */
function TestMoney() {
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
        ? 'You’ve had today’s test money. Send some here from another wallet.'
        : a
          ? `${WHY[a.reason.code]}. Try again in a minute.`
          : 'Couldn’t reach our server. Try again.',
    )
  }
  return (
    <div className="mt-3 grid gap-2.5">
      <Button quiet busy={busy} onClick={ask}>
        {busy ? 'On its way' : 'Get 10,000 test XLM'}
      </Button>
      <Wrong>{problem}</Wrong>
    </div>
  )
}

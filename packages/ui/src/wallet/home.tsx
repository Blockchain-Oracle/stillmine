import NumberFlow from '@number-flow/react'
import { TIME } from '@stillmine/core/config'
import { toUnits } from '@stillmine/core/money'
import { activity } from '@stillmine/core/read/activity'
import { type Held, holdings, unpriced, worth } from '@stillmine/core/read/holdings'
import type { Home as HomeData } from '@stillmine/core/read/home'
import { notesFor } from '@stillmine/core/read/view'
import { CHANGING, changeStopped, mayLeave, STANDS, WHY } from '@stillmine/core/words'
import { type CSSProperties, type RefObject, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { AlertCircle, ArrowDown, ArrowUp, ChevronDown, ChevronRight, ShieldTick } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHealth, useHome, useSaved, useWaited, useWallet } from './bindings.tsx'
import { useLanding } from './landing.ts'
import { brief, cents, dollars, fromWhom, Ghost, Logo, places, Unread, Wrong } from './pieces.tsx'
import { trouble } from './protection/says.ts'
import { Happened } from './rows.tsx'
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
  const { actions } = useWallet()
  const { place, name } = useSaved()
  const around = useAround()
  const [, go] = useLocation()
  const { top, rows, news, late } = useLanding(q.data, seen)

  const above = top && holdings(top, actions)
  const list = rows && holdings(rows, actions)
  const total = above && worth(above)
  const empty = !!top && !top.opened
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
  const warn = rows?.opened && rows.oldKey && rows.coins.some((c) => toUnits(c.amount) > 0n) && !news?.first
  const xlm = list?.find((h) => h.id === 'native')
  const ask = useAsk(!!rows?.opened && !rows.oldKey && !news?.first)

  const all = activity(actions, rows?.history?.rows ?? [], around.now)
  const items = [...all.now, ...all.months.flatMap((m) => m.items)]
  const isNew = (hash: string) => !!news?.hashes.includes(hash)
  // The oldest one closes as the new one opens, so the list never jumps.
  const latest = items.slice(0, 3 + items.filter((i) => i.from === 'stellar' && isNew(i.row.hash)).length)

  return (
    <main className="wl-page">
      <header className="wl-head">
        <button type="button" className="wl-who" onClick={() => show({ kind: 'account' })}>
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
              +{brief(news.amount)} {news.code} from {fromWhom(news)}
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
        <Button quiet={!empty} onClick={() => go('/receive')}>
          <ArrowDown size={20} /> Receive
        </Button>
      </div>

      {!warn && ask && (
        <Link href={ask.to} className="wl-ask" data-calm={ask.calm || undefined}>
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

      {/* One thing at a time: a warning comes before any tip, and so does the first money. */}
      {rows?.opened && !warn && !ask && !old && !news?.first && <Tips late={late} />}

      <section className="wl-coins" aria-label="Your coins">
        {empty ? (
          <div className="wl-broken">
            <h2>No money here yet</h2>
            <p>Receive some and you’ll see it land.</p>
          </div>
        ) : list ? (
          <ul>
            {list.map((h) => (
              <Coin key={h.id} coin={h} onPress={() => show({ kind: 'coin', id: h.id })} />
            ))}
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

      {place.friendbot && !old && (empty || (xlm && xlm.units < LOW)) && <TestMoney />}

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
      {(!!latest.length || (rows && !rows.history)) && (
        <section className="wl-latest" aria-label="Latest">
          <h2>Latest</h2>
          <ul>
            {latest.map((i, n) => (
              <li
                key={i.from === 'here' ? i.id : `${i.row.hash}${i.row.kind}${i.row.coin?.id}`}
                className={i.from === 'stellar' && isNew(i.row.hash) ? 'wl-fresh' : n > 2 ? 'wl-leaving' : ''}
              >
                <Happened item={i} show={show} />
              </li>
            ))}
          </ul>
          {rows && !rows.history && <p className="wl-say !mt-1">Couldn’t load this right now.</p>}
        </section>
      )}
    </main>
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
  // Its width in its own size, so a long balance shrinks to fit and never wraps.
  const wide = [...dollars(usd)].reduce((w, c) => w + (/[,.]/.test(c) ? 0.3 : 0.64), 0)
  return (
    <p className="wl-total" style={{ '--wide': wide } as CSSProperties}>
      <NumberFlow
        value={cents(usd)}
        locales="en-US"
        format={{ style: 'currency', currency: 'USD' }}
        transformTiming={ROLL}
        spinTiming={ROLL}
        opacityTiming={{ duration: 250, easing: 'ease-out' }}
      />
    </p>
  )
}

function Coin({ coin: h, onPress }: { coin: Held; onPress: () => void }) {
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
            {h.usd === undefined ? (
              '—'
            ) : (
              <NumberFlow
                value={cents(h.usd)}
                locales="en-US"
                format={{ style: 'currency', currency: 'USD' }}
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

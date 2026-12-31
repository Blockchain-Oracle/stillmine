/**
 * Before somebody's first one: five short pages with the coin's real price and $10 of nothing. They pull the price
 * themselves and see what becomes of the money, with the same sums as a real trade. One press leaves all of it.
 */
import { t } from '@lingui/core/macro'
import type { TradeCoin } from '@stillmine/core/config'
import { ltr, percent } from '@stillmine/core/say'
import { type By, ONE, thingIdOf, wonAt } from '@stillmine/core/trade/check'
import { costsToClose, costsToOpen, wouldOpen } from '@stillmine/core/trade/sums'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import { Button } from '../../parts.tsx'
import { useWhole } from '../amount/rows.tsx'
import { useAroundWallet, useMoney, useWallet } from '../bindings.tsx'
import { usdOf } from '../rounds/slips.ts'
import { ThingLogo } from '../thing.tsx'
import type { Live } from './live.ts'
import { Strip } from './strip.tsx'
import { nameOf, signed, wayOf } from './words.ts'

const KNOWS = 'long-short'
/** Whether they've been through it, or skipped it. */
export function useTaught() {
  const { prefs } = useWallet()
  const { wallet } = useAroundWallet()
  const is = !!prefs.taught?.includes(KNOWS)
  return {
    taught: is,
    learns: () => void (is || wallet.prefer((p) => ({ taught: [...new Set([...(p.taught ?? []), KNOWS])] }))),
  }
}

/** What there is to play with, in whole units. */
const PUT = 10n * ONE
/** How far the price can be pulled at least, as a part of it, and how many steps that is with an arrow key. */
const [REACH, STEPS] = [0.12, 24]
const KEYS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }
type Lesson = 'what' | 'way' | 'times' | 'end' | 'close'
const LESSONS: Lesson[] = ['what', 'way', 'times', 'end', 'close']

export function First({
  on,
  by,
  most,
  now,
  onDone,
}: {
  on: TradeCoin
  by: By
  most: number
  now: Live
  /** `true`: they came to its end. */
  onDone: (all: boolean) => void
}) {
  const { price, money } = useMoney()
  const whole = useWhole()
  const [at, setAt] = useState(0)
  const [long, setLong] = useState(true)
  const [times, setTimes] = useState(1)
  /** How far they pulled it, as a part of the price. */
  const [far, setFar] = useState(0)
  /** What came back, once they closed it. */
  const [out, setOut] = useState<number>()
  // The price it begins at stays, or everything would move under their finger.
  const [start] = useState(now.units)
  const is = LESSONS[at] ?? 'what'
  const name = nameOf(on)
  const o = wouldOpen({ by, on, long, times, put: PUT }, start)
  // What opening costs isn't told here. The tray says it, to the cent.
  const about = PUT * BigInt(times)
  const costs = usdOf(costsToOpen(by, about) + costsToClose(by, about))
  const end = o.ends ? Number(o.ends) / Number(start) - 1 : undefined
  const reach = Math.max(REACH, end !== undefined && Math.abs(end) < 0.4 ? Math.abs(end) * 1.35 : 0)
  const pulled = Math.max(-reach, Math.min(reach, far))
  const over = end !== undefined && (long ? pulled <= end : pulled >= end)
  const price1 = BigInt(Math.round(Number(start) * (1 + pulled)))
  const won =
    over || !pulled ? (over ? -usdOf(PUT) : 0) : Math.max(-usdOf(PUT), usdOf(wonAt(o, price1)) + costs)
  // Both are read side by side, so what it's worth is counted from the cents that are shown.
  const worth = usdOf(PUT) + Math.round(won * 100) / 100
  const show = (to: number) => {
    const next = LESSONS[to]
    if (!next) return onDone(true)
    setAt(to)
    setOut(undefined)
    // Each one begins where it can be seen best: a few times for the end, and something won for the closing.
    if (next === 'what' || next === 'way') setTimes(1)
    if (next === 'times') setTimes(Math.min(3, most))
    if (next === 'end') setTimes(Math.min(5, most))
    if (next === 'close') [setTimes(Math.min(3, most)), setLong(true)]
    setFar(next === 'close' ? 0.04 : 0)
  }
  const ten = whole(10)
  const title: Record<Lesson, string> = {
    what: t`You say where the price goes`,
    way: t`Long if it rises, short if it falls`,
    times: t`More times, more of both`,
    end: t`Too far, and it ends`,
    close: t`Close it whenever you like`,
  }
  const text: Record<Lesson, string> = {
    what: t`Put in ${ten} and say ${name} goes up. Pull its price, and see what your ${ten} is worth.`,
    way: t`Turn it round and pull the price down. A short wins when it falls.`,
    times: t`At ${ltr(`${times}×`)} your ${ten} moves like ${whole(10 * times)} of ${name}. You never lose more than the ${ten}.`,
    end: t`At ${ltr(`${times}×`)} it’s over when the price gets here. Pull it there. Fewer times, and it’s further away.`,
    close: t`What it’s worth then is back in your wallet. Or set a price, and it closes by itself while you sleep.`,
  }
  const closes = is === 'close'
  return (
    <div className="lv-first">
      <div className="lv-page" key={is}>
        <h2>{title[is]}</h2>
        <p>{text[is]}</p>
      </div>
      <div className="lv-play" data-over={over || undefined}>
        <span data-tone={Math.abs(won) < 0.005 ? 'quiet' : won > 0 ? 'in' : 'out'}>
          <b>{out === undefined ? (over ? money(0) : money(worth)) : money(out)}</b>
          <small>
            {out !== undefined
              ? t`is back in your wallet`
              : over
                ? t`It ended. Your ${ten} is gone.`
                : Math.abs(won) < 0.005
                  ? t`Your ${ten}`
                  : signed(won, money)}
          </small>
        </span>
        <Pull
          {...{ reach, name }}
          at={pulled}
          end={end !== undefined && Math.abs(end) <= reach ? end : undefined}
          long={long}
          off={out !== undefined}
          says={`${price(usdOf(price1))}, ${ltr(`${pulled < 0 ? '−' : '+'}${percent(Math.abs(pulled))}`)}`}
          logo={<ThingLogo of={{ id: thingIdOf(on), code: on }} plain />}
          onAt={setFar}
        />
        {is === 'way' && (
          <fieldset className="or-sides" data-way={long ? 'buy' : 'sell'}>
            <i aria-hidden="true" />
            {[true, false].map((to) => (
              <button key={String(to)} type="button" aria-pressed={to === long} onClick={() => setLong(to)}>
                {wayOf(to)}
              </button>
            ))}
          </fieldset>
        )}
        {(is === 'times' || is === 'end') && <Strip now={times} most={most} onNow={setTimes} />}
        {closes && (
          <Button quiet disabled={over} onClick={() => setOut(out === undefined ? worth : undefined)}>
            {out === undefined ? t`Close` : t`Open it again`}
          </Button>
        )}
      </div>
      <div className="lv-steps">
        <button type="button" className="wl-text" onClick={() => onDone(false)}>
          {t`Skip`}
        </button>
        <span aria-label={t`${at + 1} of ${LESSONS.length}`} role="img">
          {LESSONS.map((l, k) => (
            <i key={l} data-now={k === at || undefined} data-done={k < at || undefined} />
          ))}
        </span>
        <Button onClick={() => show(at + 1)}>
          {closes ? t({ message: 'Start', context: 'After the short pages about long and short' }) : t`Next`}
        </Button>
      </div>
    </div>
  )
}

/** The price itself, to pull either way. Red is lost, green is won, and past the end it's all over. */
function Pull({
  reach,
  at,
  end,
  long,
  off,
  says,
  name,
  logo,
  onAt,
}: {
  reach: number
  at: number
  end: number | undefined
  long: boolean
  off: boolean
  says: string
  name: string
  logo: React.ReactNode
  onAt: (far: number) => void
}) {
  const row = useRef<HTMLDivElement>(null)
  const held = useRef(false)
  const [nudged, setNudged] = useState(false)
  const place = (n: number) => `${(((n + reach) / (2 * reach)) * 100).toFixed(2)}%`
  const under = (e: PointerEvent) => {
    const box = row.current?.getBoundingClientRect()
    if (!box?.width) return
    const part = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width))
    const to = (part * 2 - 1) * reach
    // The middle holds on to it a little, so "no change" can be found again.
    onAt(Math.abs(to) < reach * 0.03 ? 0 : to)
  }
  const [low, high] = [Math.min(0, at), Math.max(0, at)]
  // Until it's been pulled once, it shows that it can be.
  useEffect(() => {
    if (at) setNudged(true)
  }, [at])
  return (
    <div className="lv-pull">
      <p>
        <b>{name}</b> <span>{says}</span>
      </p>
      <div
        ref={row}
        className="lv-pulls"
        dir="ltr"
        role="slider"
        tabIndex={off ? -1 : 0}
        aria-label={t`The price of ${name}`}
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={Math.round((at / reach) * 100)}
        aria-valuetext={says}
        aria-disabled={off}
        data-nudges={(!nudged && !off) || undefined}
        onPointerDown={(e) => {
          if (off) return
          e.currentTarget.setPointerCapture(e.pointerId)
          held.current = true
          under(e)
        }}
        onPointerMove={(e) => held.current && under(e)}
        onPointerUp={() => {
          held.current = false
        }}
        onPointerCancel={() => {
          held.current = false
        }}
        onKeyDown={(e: KeyboardEvent) => {
          const by = KEYS[e.key]
          if (!by || off) return
          e.preventDefault()
          onAt(Math.max(-reach, Math.min(reach, at + (by * reach) / STEPS)))
        }}
      >
        <i className="lv-all-of-it" />
        {end !== undefined && (
          <i
            className="lv-past"
            style={
              (end < 0
                ? { '--at': '0%', '--wide': place(end) }
                : {
                    '--at': place(end),
                    '--wide': `${(100 - Number.parseFloat(place(end))).toFixed(2)}%`,
                  }) as CSSProperties
            }
          />
        )}
        <i
          className="lv-went"
          data-lost={(long ? at < 0 : at > 0) || undefined}
          style={
            {
              '--at': place(low),
              '--wide': `${(((high - low) / (2 * reach)) * 100).toFixed(2)}%`,
            } as CSSProperties
          }
        />
        <i className="lv-middle" />
        <span>
          <i className="lv-hold" style={{ '--at': place(at) } as CSSProperties}>
            {logo}
          </i>
        </span>
      </div>
    </div>
  )
}

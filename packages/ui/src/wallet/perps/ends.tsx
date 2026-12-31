/**
 * Where a trade closes by itself. The large number is the money, the price stands under it, and the two can change
 * places. While they choose, the tag on the graph shows the same and can be pulled.
 */
import { t } from '@lingui/core/macro'
import { ORDER } from '@stillmine/core/config'
import { locale, ltr } from '@stillmine/core/say'
import { showTyped } from '@stillmine/core/send/typing'
import { dollarIn, type Open, wonAt } from '@stillmine/core/trade/check'
import { awayFrom, stopWrong } from '@stillmine/core/trade/sums'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { Sorted } from '../../icons/bold-market.tsx'
import { Field, KEEPS } from '../amount/field.tsx'
import { useSign, useWhole } from '../amount/rows.tsx'
import { cut } from '../amount/sum.ts'
import { useMoney, useSaved } from '../bindings.tsx'
import type { Pull } from '../market/drawing.ts'
import { codeOf } from '../pieces.tsx'
import { usdOf } from '../rounds/slips.ts'
import type { ChangeOf } from './add.tsx'
import { Top, Yes } from './foot.tsx'
import { endsPin, entryPin, goalPin } from './pins.ts'
import { type Goal, landsOn, mayStand, priceAt, STEPS, stepFor } from './sums.ts'
import { useTradeNow } from './trade-now.ts'
import { farOf, nameOf } from './words.ts'
import '../market/trade.css'

/** Of its size, what goes to whoever closes it when the price gets there. Zenex takes its own for closing. */
const CARRIES = { noether: 0.0001, zenex: Number(ORDER.takes) / 10_000, blend: 0.0001 }
/** Less than half a cent isn't money. */
const NONE = 0.005
/** A stop that follows stays this near at least and this far at most, in hundredths of a percent. */
const [NEAR, FAR] = [10, 5_000]

interface Chosen {
  /** Typed as money, or as the coin's price. In their own money, either way. */
  by: 'money' | 'price'
  text: string
  /** Which of the four it came from. */
  step?: number | undefined
  was?: { by: 'money' | 'price'; text: string; step?: number | undefined } | undefined
}

export function EndsTray({
  of: o,
  now,
  pen,
  pins,
  goal,
  onGoal,
  pulled,
  onClose,
  rests,
  onMade,
  holds,
}: ChangeOf & {
  goal: Goal
  onGoal: (goal: Goal) => void
  /** The graph's tag tells it where it was pulled. */
  pulled: RefObject<((p: Pull) => void) | undefined>
}) {
  const { network } = useSaved()
  const { rate, parts, price, money } = useMoney()
  const whole = useWhole()
  const sign = useSign()
  const places = new Intl.NumberFormat('en-US', parts(0).format).resolvedOptions().maximumFractionDigits ?? 2
  const way = goal === 'profit' ? 1 : -1
  const set: Open['stop'] = o[goal]
  const step = stepFor(usdOf(o.put) * rate)
  const quick = STEPS[goal].map((n) => n * step)
  const at = now?.units ?? 0n
  const tidy = (n: number) => {
    const says = cut(n, places)
    return says.includes('.') ? Number(says).toFixed(places) : says
  }
  /** It opens on what's set, or on the first of the four that can be. */
  const begins = (): Chosen => {
    if (set) return { by: 'money', text: tidy(Math.max(0, way * usdOf(wonAt(o, set.at)) * rate + 1e-9)) }
    const k = Math.max(
      0,
      quick.findIndex((n) => mayStand(o, goal, priceAt(o, goal, n / rate), at)),
    )
    return { by: 'money', text: tidy(quick[k] ?? step), step: k }
  }
  const [is, setIs] = useState(begins)
  const [off, setOff] = useState(false)
  const [follows, setFollows] = useState(goal === 'stop' && !!o.stop?.follow)
  // The other of the two starts anew, at what it is.
  const [of, setOf] = useState(goal)
  if (of !== goal) {
    setOf(goal)
    setIs(begins())
    setOff(false)
    setFollows(goal === 'stop' && !!o.stop?.follow)
  }

  /* ---- What they chose, as a price and as money ---- */
  const typed = Number(is.text) || 0
  const chosen = !typed
    ? 0n
    : is.by === 'money'
      ? priceAt(o, goal, typed / rate)
      : BigInt(Math.round((typed / rate) * 1e7))
  /** What they'd make, or lose, in dollars. Always over zero when it's one of its kind. */
  const much = is.by === 'money' ? typed / rate : chosen ? way * usdOf(wonAt(o, chosen)) : 0
  const won = usdOf(wonAt(o, at))
  const name = nameOf(o.on)
  const above = (goal === 'profit') === o.long
  const wrong = chosen && at ? stopWrong(o, goal, chosen, at) : undefined
  const why = off
    ? undefined
    : !at
      ? t`No price right now`
      : !typed
        ? is.by === 'money'
          ? t`Type an amount`
          : t`Type a price`
        : much < NONE || wrong === 'side'
          ? above
            ? t`It has to be above ${price(usdOf(o.from))}`
            : t`It has to be below ${price(usdOf(o.from))}`
          : wrong === 'end' || !chosen
            ? o.ends
              ? t`It ends before that, at ${price(usdOf(o.ends))}`
              : t`That’s more than you put in`
            : wrong
              ? goal === 'profit'
                ? t`You’re already up ${whole(won)}`
                : won < -NONE
                  ? t`You’re already down ${whole(-won)}`
                  : t`The price is there now`
              : undefined
  const far = chosen && at ? awayFrom(chosen, at) : 0
  const behind = Math.max(NEAR, Math.min(FAR, Math.round(far * 10_000)))
  const goes = goal === 'stop' && follows
  const same =
    !off &&
    !!set &&
    (goes === !!set.follow || goal === 'profit') &&
    (goes ? set.follow === behind : Math.abs(usdOf(chosen) / usdOf(set.at) - 1) < 2e-5)

  /* ---- Asked on Stellar ---- */
  const dollar = dollarIn(network, o.by)
  const it = useTradeNow(
    {
      key: `set ${o.id} ${o.version} ${goal} ${off || (goes ? `f${behind}` : chosen)}`,
      price: now?.units,
      ...{ held: true, only: !!why || same, rests },
      what: () => ({
        ...{ kind: 'trade', does: 'set', by: o.by, on: o.on, long: o.long, times: o.times },
        ...{ id: o.id, version: o.version, coin: { id: dollar, code: codeOf(dollar) }, amount: '0' },
        ...(o.by === 'blend' && {
          ...{ stop: `${o.stop?.follow ? 0n : (o.stop?.at ?? 0n)}`, profit: `${o.profit?.at ?? 0n}` },
          ...(o.stop?.follow && { follow: o.stop.follow }),
        }),
        ...(goal === 'profit'
          ? { profit: off ? '0' : `${chosen}` }
          : goes && !off
            ? { follow: behind, stop: '0' }
            : { stop: off ? '0' : `${chosen}`, ...(o.by === 'blend' && { follow: 0 }) }),
        ...(o.by !== 'blend' && set?.order && { off: [set.order] }),
      }),
    },
    (id) =>
      onMade(id, {
        ...{ goal, off, money: way * much, at: usdOf(chosen) },
        ...(goes && { follows: behind / 10_000 }),
      }),
  )
  holds.current = it.busy

  /* ---- The graph shows it too ---- */
  const tag = chosen || priceAt(o, goal, (quick[0] ?? step) / rate)
  const held = useRef(false)
  const shows = () => {
    const other: Goal = goal === 'stop' ? 'profit' : 'stop'
    const its = o[other]
    const pin = goalPin(o, goal, off ? (set?.at ?? tag) : tag, pen, why && !off ? undefined : way * much)
    pins.set({
      list: [
        entryPin(o, pen),
        // A stop stands between the two, so where it ends would only lie under it.
        ...(o.ends && goal === 'profit' ? [endsPin(o.ends, o.long, pen)] : []),
        ...(its ? [goalPin(o, other, its.at, pen)] : []),
        ...(off ? [] : [pin]),
      ],
      ...{ sees: off ? undefined : goal, held: held.current },
    })
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: the rest is new with every price, and says the same
  useEffect(shows, [pins, goal, `${tag}`, off, why, pen.rate, `${o.ends}`])
  pulled.current = (p) => {
    if (p.id !== goal || it.busy) return
    held.current = p.held
    const each = landsOn(usdOf(o.put) * rate)
    const mine =
      p.by !== undefined
        ? much * rate + (p.by * (o.long ? 1 : -1) * way * step) / 5
        : way * usdOf(wonAt(o, BigInt(Math.max(0, Math.round(((p.usd ?? 0) / rate) * 1e7))))) * rate
    const lands = Math.max(each, Math.round(mine / each) * each)
    setOff(false)
    setIs(({ by }) => ({
      by,
      text: by === 'money' ? tidy(lands) : cut(usdOf(priceAt(o, goal, lands / rate)) * rate, 7),
    }))
    if (!p.held) shows()
  }

  const type = (text: string) => {
    const [n = '', part] = text.split('.')
    const most = is.by === 'money' ? places : 7
    setOff(false)
    setIs({ by: is.by, text: part === undefined || !most ? n : `${n}.${part.slice(0, most)}` })
  }
  const turn = () => {
    const was = { by: is.by, text: is.text, step: is.step }
    if (is.was) return setIs({ ...is.was, was })
    setIs(
      is.by === 'money'
        ? { by: 'price', text: chosen ? plain(usdOf(chosen) * rate) : '', was }
        : { by: 'money', text: much > NONE ? tidy(much * rate) : '', was },
    )
  }
  const press = (k: number) => {
    const n = quick[k] ?? step
    setOff(false)
    setIs({
      ...{ by: is.by, step: k },
      text: is.by === 'money' ? tidy(n) : plain(usdOf(priceAt(o, goal, n / rate)) * rate),
    })
  }
  const minus = goal === 'profit' ? '+' : '−'
  /** An amount in their own money, whole when it is. */
  const says = (n: number) =>
    ltr(`${minus}${sign.before}${showTyped(tidy(n), locale())}${sign.after && `\u00a0${sign.after}`}`)
  const comes = Math.max(0, usdOf(o.put) + way * much)
  const zenex = o.by === 'zenex'
  // The cent of the one that was there pays for the next.
  const cost = usdOf(o.size) * CARRIES[o.by] + (zenex && !set ? usdOf(ORDER.costs) : 0)
  const back = whole(Math.round(comes * 100) / 100)
  return (
    <div className="or lv-ends-tray" data-goal={goal}>
      <Top busy={it.busy} onClose={onClose}>
        <fieldset className="or-sides" data-way={goal === 'profit' ? 'buy' : 'sell'}>
          <i aria-hidden="true" />
          {(['profit', 'stop'] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={g === goal}
              disabled={it.busy}
              onClick={() => onGoal(g)}
            >
              {g === 'profit' ? t`Take profit` : t`Stop loss`}
            </button>
          ))}
        </fieldset>
      </Top>
      <div className="am">
        <div className="am-row">
          {off ? (
            <span className="am-sum lv-none">{t`None`}</span>
          ) : (
            <Field
              text={is.text}
              before={is.by === 'money' ? `${minus}${sign.before}` : sign.before}
              after={sign.after}
              label={
                is.by === 'price'
                  ? t`The price of ${name} it closes at`
                  : goal === 'profit'
                    ? t`How much you’d make, in ${parts(0).used}`
                    : t`How much you’d lose, in ${parts(0).used}`
              }
              over={!!why && !!typed}
              turns={!!is.was}
              onType={type}
            />
          )}
          {set && (
            <button
              type="button"
              className="lv-off"
              aria-pressed={off}
              disabled={it.busy}
              onClick={() => [setOff(!off), off && setIs(begins())]}
            >
              {t({ message: 'Remove', context: 'Taking a stop loss or a take profit off a trade' })}
            </button>
          )}
        </div>
        <div className="am-row">
          <button
            type="button"
            className="am-same"
            {...{ [KEEPS]: '' }}
            disabled={off}
            aria-label={
              off ? undefined : is.by === 'money' ? t`Type the price instead` : t`Type the money instead`
            }
            onClick={turn}
          >
            {!off && <Sorted size={16} />}
            <span>
              {off && set
                ? t`It’s at ${price(usdOf(set.at))} now`
                : is.by === 'money'
                  ? t`when ${name} is at ${chosen ? price(usdOf(chosen)) : '…'}`
                  : much > NONE
                    ? goal === 'profit'
                      ? t`you make ${whole(Math.round(much * 100) / 100)}`
                      : t`you lose ${whole(Math.round(much * 100) / 100)}`
                    : t`type the money instead`}
            </span>
          </button>
          {!off && !!far && (
            <span className="am-has">{chosen > at ? t`${farOf(far)} higher` : t`${farOf(far)} lower`}</span>
          )}
        </div>
      </div>
      <fieldset className="am-quick" aria-label={t`How much`}>
        {quick.map((n, k) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: always the same four
            key={k}
            type="button"
            {...{ [KEEPS]: '' }}
            aria-pressed={
              !off && (is.step === k || (is.step === undefined && Math.abs(much * rate - n) < 1e-4 * n))
            }
            disabled={it.busy || !mayStand(o, goal, priceAt(o, goal, n / rate), at)}
            onClick={() => press(k)}
          >
            {says(n)}
          </button>
        ))}
      </fieldset>
      <div className="lv-lines">
        <dl className="or-lines">
          <div>
            <dt>{t`You get back`}</dt>
            <dd>
              {off ? t`Nothing changes` : much < NONE ? '…' : goes ? t`${back} or more` : t`about ${back}`}
            </dd>
          </div>
          <div>
            <dt>{off ? t`To remove it` : t`To set it`}</dt>
            <dd>
              {off
                ? t`Free`
                : zenex
                  ? t`about ${money(Math.ceil(cost * 100) / 100)}, with closing`
                  : cost < 0.01
                    ? t`Free. Under 1¢ when it closes`
                    : t`Free. ${money(cost)} when it closes`}
            </dd>
          </div>
        </dl>
        {goal === 'stop' && !zenex && (
          <button
            type="button"
            className="lv-follow"
            role="switch"
            aria-checked={follows}
            disabled={off || !!why || it.busy}
            onClick={() => [navigator.vibrate?.(5), setFollows(!follows)]}
          >
            <span>
              <b>{o.long ? t`Follow the price up` : t`Follow the price down`}</b>
              <small>
                {follows && !why
                  ? o.long
                    ? t`Always ${farOf(behind / 10_000)} under its highest`
                    : t`Always ${farOf(behind / 10_000)} over its lowest`
                  : o.long
                    ? t`The stop rises with it, never back down`
                    : t`The stop falls with it, never back up`}
              </small>
            </span>
            <i className="lv-switch" />
          </button>
        )}
      </div>
      <Yes
        now={it}
        why={why ?? (same ? t`That’s what it is now` : undefined)}
        says={off ? t`Slide to remove` : set ? t`Slide to change` : t`Slide to set`}
        {...(!off && { tone: goal === 'profit' ? 'in' : 'out' })}
      />
    </div>
  )
}
/** A price as they'd type it: as many digits as it's shown with. */
const plain = (n: number) => cut(n, n >= 10 ? 2 : n >= 1 ? 3 : 5)

/** What they joined, and how the last rounds ended. Both stand in one drawer, with the graph in sight above it. */
import { t } from '@lingui/core/macro'
import { endsAt, type Round, roundName } from '@stillmine/core/rounds/check'
import { phaseOf } from '@stillmine/core/rounds/turns'
import { ltr } from '@stillmine/core/say'
import { type PointerEvent, useEffect, useMemo, useRef } from 'react'
import { Down, Up } from '../../icons/bold.tsx'
import { Onward } from '../../icons/bold-market.tsx'
import { Spinner } from '../../parts.tsx'
import { One } from '../need.tsx'
import { Again, Badged } from '../pieces.tsx'
import { useSlide } from '../slide.ts'
import { ThingLogo } from '../thing.tsx'
import { useEarlier, useRound, type useSlips } from './asks.ts'
import { useWhen } from './clock.ts'
import { useCollect } from './collect.tsx'
import { asOf, type Slip, usdOf } from './slips.ts'
import { came } from './ticket.tsx'
import { nameOf, SIDE, thingOf, timesOf } from './words.ts'
import { clockAt, useSums, useWritten } from './written.ts'

export type List = 'mine' | 'earlier'
export function Lists({ now, onPick }: { now: List; onPick: (to: List) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const names: Record<List, string> = {
    mine: t({ message: 'Yours', context: 'Rounds they joined' }),
    earlier: t`Earlier`,
  }
  useSlide(box, '[aria-pressed="true"]', `${now} ${names.mine}`)
  return (
    <fieldset ref={box as never} className="ud-which" aria-label={t`Rounds`}>
      <i />
      {(['mine', 'earlier'] as const).map((k) => (
        <button key={k} type="button" aria-pressed={k === now} onClick={() => onPick(k)}>
          {names[k]}
        </button>
      ))}
    </fieldset>
  )
}

type Slips = ReturnType<typeof useSlips>
export function Yours({ of, onSlip }: { of: Slips; onSlip: (key: string) => void }) {
  const { slips, waits, more, older, busy } = of
  const { money } = useSums()
  const over = slips.filter((x) => x.is !== 'in')
  const sum = over.reduce((n, x) => n + usdOf(x.got - x.put), 0)
  const won = over.filter((x) => x.is === 'won').length
  const unpaid = useCollect()
  if (!slips.length && !unpaid)
    return (
      <div className="ud-list">
        {waits ? <Spinner /> : <p className="ud-empty">{t`Rounds you join will be here`}</p>}
      </div>
    )
  return (
    <div className="ud-list">
      {unpaid && <One of={unpaid} />}
      {over.length > 0 && (
        <div className="ud-sum">
          <b data-tone={sum > 0 ? 'in' : undefined}>{ltr(`${sum < 0 ? '−' : '+'}${money(Math.abs(sum))}`)}</b>
          <small>{t`${won} of ${over.length} won`}</small>
        </div>
      )}
      {slips.map((x) => (
        <Line key={x.key} slip={x} onPress={() => onSlip(x.key)} />
      ))}
      {more && (
        <button type="button" className="wl-text ud-older" disabled={busy} onClick={older}>
          {busy ? <Spinner /> : t`Show older ones`}
        </button>
      )}
    </div>
  )
}

function Line({ slip, onPress }: { slip: Slip; onPress: () => void }) {
  const { round, side } = slip
  const is = useRound(round)
  const x = asOf(slip, is)
  const sums = useSums()
  const phase = useWhen((now) => phaseOf(round, now))
  const { sum } = came(x, sums)
  const name = nameOf(round.coin)
  const stands = { bet: t`Starts soon`, made: t`Starts soon`, runs: t`Live`, asks: t`Deciding` }[phase]
  return (
    <button type="button" className="ud-line" data-side={side} onClick={onPress}>
      <Badged Icon={side === 'up' ? Up : Down}>
        <ThingLogo of={{ id: thingOf(round.coin), code: round.coin }} plain />
      </Badged>
      <span>
        <b>{side === 'up' ? t`${name} up` : t`${name} down`}</b>
        <small>{timesOf(round)}</small>
      </span>
      <span className="ud-came">
        <b data-tone={x.is === 'won' ? 'in' : undefined}>{x.is === 'in' ? sums.whole(usdOf(x.put)) : sum}</b>
        {x.is === 'in' ? <small>{stands}</small> : x.is === 'back' && <small>{t`Given back`}</small>}
      </span>
    </button>
  )
}

/** How high the row of a round they were in is. */
const HAD = 60
/** Bars at a time. */
const [FEW, MANY] = [24, 30]
export function Earlier({
  r,
  wide,
  slips,
  onSee,
  onSlip,
}: {
  r: Round
  wide: boolean
  slips: readonly Slip[]
  /** `chosen`: they did, and not this list by itself. */
  onSee: (r: Round, chosen: boolean) => void
  onSlip: (key: string) => void
}) {
  const { coin, minutes } = r
  const { data, isError, refetch, isFetching } = useEarlier(coin, minutes)
  const { far } = useWritten()
  const sums = useSums()
  const box = useRef<HTMLDivElement>(null)
  const all = useMemo(
    () =>
      (data ?? [])
        .slice(0, wide ? MANY : FEW)
        .reverse()
        .map(([start, from, to]) => ({ start, from, by: to - from })),
    [data, wide],
  )
  const now = all.findIndex((x) => x.start === r.start)
  const last = all.at(-1)?.start
  const see = useRef(onSee)
  see.current = onSee
  // It opens on the last one that ended, and the graph above shows it.
  useEffect(() => {
    if (now < 0 && last !== undefined) see.current({ coin, minutes, start: last }, false)
  }, [now, last, coin, minutes])
  if (isError && !data)
    return (
      <div className="ud-list">
        <Again busy={isFetching} onClick={() => void refetch()}>
          {t`Couldn’t read the earlier rounds`}
        </Again>
      </div>
    )
  if (!data)
    return (
      <div className="ud-list">
        <Spinner />
      </div>
    )
  if (!all.length)
    return (
      <div className="ud-list">
        <p className="ud-empty">{t`Nothing yet`}</p>
      </div>
    )
  const it = all[now] ?? all.at(-1)
  const highest = Math.max(...all.map((x) => Math.abs(x.by)), 1e-9)
  const ups = all.filter((x) => x.by > 0).length
  const ended = (at: number) => clockAt(endsAt({ coin, minutes, start: at }))
  const of = it && { coin, minutes, start: it.start }
  const inIt = (one: Round) => slips.filter((x) => roundName(x.round) === roundName(one))
  const theirs = of ? inIt(of) : []
  // There's always room for what they had in one of these, or the bars would move away from under a finger.
  const room = Math.max(0, ...all.map((x) => inIt({ coin, minutes, start: x.start }).length))
  const written = (x: { by: number; from: number }) => ltr(`${x.by < 0 ? '−' : '+'}${far(x.by, x.from)}`)
  // Along the bars with a finger, the graph follows.
  const at = (e: PointerEvent) => {
    const el = box.current
    if (!el || !(e.buttons & 1)) return
    const { left, width } = el.getBoundingClientRect()
    const to = all[Math.floor(((e.clientX - left) / width) * all.length)]
    if (to && to.start !== it?.start) onSee({ coin, minutes, start: to.start }, true)
  }
  return (
    <div className="ud-list">
      {it && of && (
        <div className="ud-seen">
          <b>{timesOf(of)}</b>
          <b data-tone={it.by > 0 ? 'in' : it.by < 0 ? 'out' : undefined}>{written(it)}</b>
        </div>
      )}
      <div ref={box} className="ud-bars" dir="ltr" onPointerDown={at} onPointerMove={at}>
        {all.map((x) => (
          <button
            key={x.start}
            type="button"
            data-side={x.by > 0 ? 'up' : 'down'}
            aria-current={x === it ? 'true' : undefined}
            aria-label={`${ended(x.start)}, ${written(x)}`}
            onClick={() => onSee({ coin, minutes, start: x.start }, true)}
          >
            <i style={{ height: `${Math.max(4, (Math.abs(x.by) / highest) * 50).toFixed(0)}px` }} />
          </button>
        ))}
      </div>
      <div className="ud-ends" dir="ltr">
        <span>{ended(all[0]?.start ?? 0)}</span>
        <span>{t`${ups} up, ${all.length - ups} down`}</span>
        <span>{ended(last ?? 0)}</span>
      </div>
      {room > 0 && (
        <div className="ud-had" style={{ minHeight: `${room * HAD}px` }}>
          {theirs.map((x) => {
            const { says, sum } = came(x, sums)
            const [put, on] = [sums.whole(usdOf(x.put)), SIDE[x.side]]
            const Icon = x.side === 'up' ? Up : Down
            return (
              <button key={x.key} type="button" className="ud-more" onClick={() => onSlip(x.key)}>
                <span className="ud-round" data-side={x.side}>
                  <Icon size={20} />
                </span>
                <span>
                  <b>{t`You had ${put} on ${on}`}</b>
                  {x.is !== 'in' && <small>{`${says} ${sum}`}</small>}
                </span>
                <Onward size={18} />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

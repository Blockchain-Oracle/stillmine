/** Who's in: the two sides face each other, and the woven band between them shows who has more. */
import { t } from '@lingui/core/macro'
import { fromUnits } from '@stillmine/core/money'
import { endsAt, isAlone, type Round, type Side, type Sides } from '@stillmine/core/rounds/check'
import { short } from '@stillmine/core/words'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Down, Up } from '../../icons/bold.tsx'
import { useNames, useSaved } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { Mark } from '../name.tsx'
import { type RoundIs, useWho } from './asks.ts'
import { useWhen } from './clock.ts'
import { SIDE } from './words.ts'
import { useSums } from './written.ts'

const usd = (units: bigint) => Number(fromUnits(units))
/** The band: its height, how far its strands go from the middle, and how close to an edge its two halves can meet. */
const [HIGH, OPENS, EDGE] = [28, 9.5, 26]

export function Who({ r, is, mine }: { r: Round; is: RoundIs; mine: Sides }) {
  const { owner } = useSaved()
  const names = useNames()
  const { whole } = useSums()
  const { data } = useWho(r, true)
  const over = useWhen((now) => now > endsAt(r))
  // Their own bet is there before our server says so, and our server still says it once the round is paid.
  const said = data?.people.find((p) => p.address === owner)
  const own = (side: Side) => {
    const at = BigInt(said?.[side] ?? 0)
    return at > mine[side] ? at : mine[side]
  }
  const column = (side: Side) => {
    const all = (data?.people ?? []).flatMap((p) => {
      const units = BigInt(p[side])
      return units && p.address !== owner ? [{ ...p, units }] : []
    })
    const others = all.filter((p) => !p.ours).sort((a, b) => (a.units < b.units ? 1 : -1))
    const ours = all.find((p) => p.ours)
    return (
      <ul>
        {own(side) > 0n && (
          <li>
            <Face of={owner} name={names(owner)} size={30} />
            <span>{t`You`}</span>
            <b>{whole(usd(own(side)))}</b>
          </li>
        )}
        {others.map((p) => (
          <li key={p.address}>
            <Face of={p.address} name={names(p.address)} size={30} />
            <span>{names(p.address) ?? short(p.address)}</span>
            <b>{whole(usd(p.units))}</b>
          </li>
        ))}
        {ours && (
          <li>
            <Mark size={30} />
            <span>Stillmine</span>
            <b>{whole(usd(ours.units))}</b>
          </li>
        )}
        {!!data && !own(side) && !all.length && (
          <li className="ud-none">{over ? t`Nobody` : t`Nobody yet`}</li>
        )}
      </ul>
    )
  }
  const all = is.up + is.down
  const part = all ? Number((is.up * 1_000n) / all) / 1_000 : 0.5
  const alone = all > 0n && isAlone(is)
  return (
    <div className="ud-duel">
      <div className="ud-heads">
        {(['up', 'down'] as const).map((side) => (
          <span key={side} data-side={side}>
            <em>
              {side === 'up' && <Up size={16} />}
              {SIDE[side]}
              {side === 'down' && <Down size={16} />}
            </em>
            <b>{whole(Math.round(usd(is[side])))}</b>
          </span>
        ))}
      </div>
      <Band part={part} none={!all} />
      <div className="ud-people">
        {column('up')}
        {column('down')}
      </div>
      {alone && !over && (
        <p className="ud-alone">{t`If nobody takes the other side, your money comes back`}</p>
      )}
    </div>
  )
}

function Band({ part, none }: { part: number; none: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(340)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setWide((w) => el.offsetWidth || w)
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const at = Math.max(EDGE, Math.min(wide - EDGE, part * wide))
  const [up, down] = useMemo(() => [strands(0, at - 3, at), strands(at + 3, wide, at)], [at, wide])
  return (
    <div ref={box} className="ud-band" aria-hidden="true">
      {!none && (
        <svg width={wide} height={HIGH} viewBox={`0 0 ${wide} ${HIGH}`} aria-hidden="true">
          <path d={up} data-side="up" />
          <path d={down} data-side="down" />
        </svg>
      )}
    </div>
  )
}
/** Four strands from `a` to `b`, tied together where the two sides meet. */
function strands(a: number, b: number, at: number): string {
  let d = ''
  for (let k = 0; k < 4; k++)
    for (let x = a; x <= b; x += 2) {
      const open = Math.min(1, Math.abs(x - at) / 16 + 0.15)
      const y = HIGH / 2 + OPENS * Math.sin((x - at) / 13 + (k * Math.PI) / 2) * open
      d += `${x === a ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    }
  return d
}

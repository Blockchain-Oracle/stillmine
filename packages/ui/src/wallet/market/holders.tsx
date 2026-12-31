/** Who has it: the biggest accounts as discs as large as their part, everybody else as a crowd around them, then the same as a list. */
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { Thing } from '@stillmine/core/market'
import type { Facts, Holder, HolderKind } from '@stillmine/core/market/facts'
import { ltr, percent } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Swap } from '../../icons/bold.tsx'
import { Fire } from '../../icons/bold-coin.tsx'
import { File } from '../../icons/bold-find.tsx'
import { useAroundWallet } from '../bindings.tsx'
import { drawn } from '../shape.ts'
import { Crowd } from './figures.tsx'
import { drawnDiscs, pack } from './pack.ts'
import { counted } from './since.ts'

const WHAT: Record<HolderKind, () => string> = {
  account: () => t`Nobody has named it`,
  maker: () => t`Who made it`,
  exchange: () => t`An exchange, for its customers`,
  pool: () => t`Where people swap it`,
  contract: () => t`Kept in a contract on Stellar`,
  burnt: () => t`Nobody can ever use these`,
}
/** From here on it's said that most of it is with whoever made it. */
const MOST = 0.3
/** How tall the picture is, on a phone and on a computer, and never wider than this. In pixels. */
const [TALL, TALLER, WIDEST] = [246, 300, 560]
/** From this radius on there's room for a picture in a disc, and from this one for its number too. */
const [PICTURE, NUMBER] = [13, 34]
const ROW = 38

export function Holders({ of: it, facts, wide }: { of: Thing; facts: Facts | undefined; wide: boolean }) {
  const [picked, setPicked] = useState<number>()
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setRoom(Math.min(WIDEST, el.clientWidth))
    const watch = new ResizeObserver(fit)
    watch.observe(el)
    fit()
    return () => watch.disconnect()
  }, [])
  const held = facts?.held
  const tall = wide ? TALLER : TALL
  const { discs, crowd } = useMemo(
    () =>
      held && room
        ? pack(
            held.top.map((h) => h.part),
            room,
            tall,
          )
        : { discs: [], crowd: [] },
    [held, room, tall],
  )
  const around = useMemo(() => drawnDiscs(crowd), [crowd])
  const nameOf = (h: Holder) =>
    h.name ?? (h.kind === 'pool' ? t`Pools on Stellar` : h.kind === 'burnt' ? t`Burned` : short(h.who ?? ''))

  if (facts && !held)
    return (
      <section>
        <h3 className="cp-h">
          {it.holders
            ? plural(it.holders, {
                one: '# account has some',
                other: `${counted(it.holders)} accounts have some`,
              })
            : t`Holders`}
        </h3>
        {it.by && <p className="cp-soft">{t`Made by ${it.by}.`}</p>}
      </section>
    )
  const top = held?.top ?? []
  const alive = top.filter((h) => h.kind !== 'burnt').toSorted((a, b) => b.part - a.part)
  const made = top.reduce((sum, h) => sum + (h.kind === 'maker' ? h.part : 0), 0)
  const three = alive.slice(0, 3).reduce((sum, h) => sum + h.part, 0)
  const rest = Math.max(0, 1 - top.reduce((sum, h) => sum + h.part, 0))
  const is = picked === undefined ? undefined : top[picked]
  const many = held?.many ?? 0
  const accounts = plural(many, { one: '# account', other: `${counted(many)} accounts` })
  const pick = (i: number) => setPicked((was) => (was === i ? undefined : i))
  return (
    <>
      <section>
        <p className="hd-says" role="status">
          {!held ? (
            <span className="ghost" />
          ) : is ? (
            <>
              <b>{nameOf(is)}</b> {partOf(is.part)}
            </>
          ) : made > MOST ? (
            <Trans>
              <b>{accounts}</b>, {percent(made, 0)} with its makers
            </Trans>
          ) : (
            <Trans>
              <b>{accounts}</b>, the three biggest have {percent(three, 0)}
            </Trans>
          )}
        </p>
        <div ref={box}>
          <div
            className="hd-discs"
            dir="ltr"
            data-picked={is ? '' : undefined}
            style={{ width: room || undefined, height: tall }}
          >
            {held && (
              <svg width={room} height={tall} aria-hidden="true">
                <path d={around} />
              </svg>
            )}
            <i className="hd-fades" />
            {top.map((h, i) => {
              const d = discs[i]
              if (!d) return null
              const [size, inside] = [d.r * 2, d.r > PICTURE]
              const picture = Math.min(d.r > NUMBER ? d.r * 0.84 : d.r * 1.3, 46)
              return (
                <button
                  // Several can be one kind and have no address of their own.
                  key={h.who ?? h.kind}
                  type="button"
                  className="hd-disc"
                  data-is={h.kind}
                  aria-pressed={i === picked}
                  aria-label={`${nameOf(h)}, ${partOf(h.part)}`}
                  style={{ left: d.x - d.r, top: d.y - d.r, width: size, height: size }}
                  onClick={() => pick(i)}
                >
                  {inside && <Who of={h} size={Math.round(picture)} />}
                  {d.r > NUMBER && <em>{percent(h.part, h.part < 0.1 ? 1 : 0)}</em>}
                </button>
              )
            })}
          </div>
        </div>
      </section>
      <section className="hd-rows">
        {top.map((h, i) => (
          <button
            key={h.who ?? h.kind}
            type="button"
            className="cp-line"
            aria-pressed={i === picked}
            onClick={() => pick(i)}
          >
            <Who of={h} size={ROW} />
            <span>
              <b dir="auto">{nameOf(h)}</b>
              <small>{h.name && h.kind === 'account' ? short(h.who ?? '') : WHAT[h.kind]()}</small>
            </span>
            <span>{partOf(h.part)}</span>
          </button>
        ))}
        {held && rest > 0.005 && (
          <div className="cp-line">
            <span className="hd-rest">
              <Crowd parts={NONE} w={24} h={24} />
            </span>
            <span>
              <b>{t`Everybody else`}</b>
              <small>
                {plural(many - top.length, {
                  one: '# account',
                  other: `${counted(many - top.length)} accounts`,
                })}
              </small>
            </span>
            <span>{partOf(rest)}</span>
          </div>
        )}
      </section>
    </>
  )
}
const NONE: number[] = []
const partOf = (part: number) => ltr(percent(part, part < 0.1 ? 2 : 1))

/** Their real logo, or what kind of place it is. Somebody nobody named has the ring their address makes. */
function Who({ of: h, size }: { of: Holder; size: number }) {
  const { server } = useAroundWallet()
  const [failed, setFailed] = useState(false)
  const inside = (): ReactNode => {
    if (h.logo && !failed)
      return <img src={server.marketLogo(h.logo)} alt="" loading="lazy" onError={() => setFailed(true)} />
    if (h.kind === 'burnt') return <Fire size={Math.round(size * 0.52)} />
    if (h.kind === 'pool') return <Swap size={Math.round(size * 0.5)} />
    if (h.kind === 'contract' && !h.name) return <File size={Math.round(size * 0.5)} />
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" aria-hidden="true">
        <path
          {...{ d: drawn(h.who ?? '', size < 34, false), strokeWidth: size < 34 ? 2.8 : 2.2 }}
          {...{ fill: 'none', stroke: 'currentColor' }}
        />
      </svg>
    )
  }
  return (
    <span
      className="hd-who"
      data-is={h.logo && !failed ? 'logo' : h.kind}
      style={{ width: size, height: size } as CSSProperties}
      aria-hidden="true"
    >
      {inside()}
    </span>
  )
}

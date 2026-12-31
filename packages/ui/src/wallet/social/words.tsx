/** What Social says about a trade, and the rows and faces every part of it has. */
import { plural, t } from '@lingui/core/macro'
import { soFar, type Trade } from '@stillmine/core/market/results'
import { day, ltr } from '@stillmine/core/say'
import type { Did, Lately } from '@stillmine/core/social'
import { short } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { useWhole } from '../amount/rows.tsx'
import { useMoney } from '../bindings.tsx'
import { Face } from '../face.tsx'
import { since, some } from '../market/since.ts'
import { timesOf } from '../perps/words.ts'
import { ThingLogo } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'
import { type Its, useThing, whenOf } from './asks.ts'

/** What stands open on top of the lists, or beside them on a computer. */
export type Stands =
  | { k: 'person'; who: string }
  /** One trade of somebody with a page. */
  | { k: 'trade'; who: string; id: string }
  /** One swap from Stellar's Mainnet, by whoever it was. */
  | { k: 'swap'; who: string; id: string }
  | { k: 'me' }
export const pathOf = (s: Stands) =>
  s.k === 'me'
    ? '/social/me'
    : s.k === 'person'
      ? `/social/p/${s.who}`
      : `/social/${s.k === 'swap' ? 'l' : 't'}/${s.who}/${encodeURIComponent(s.id)}`
export function standsAt(at: string): Stands | undefined {
  if (at === '/social/me') return { k: 'me' }
  const [, what, who, id] = /^\/social\/([plt])\/([A-Z0-9]{56})(?:\/([^/]+))?$/.exec(at) ?? []
  if (!who) return undefined
  if (what === 'p') return { k: 'person', who }
  return id ? { k: what === 'l' ? 'swap' : 'trade', who, id: decodeURIComponent(id) } : undefined
}
export type Opens = (s: Stands) => void

/** Somebody is the name they picked, or their address. */
export const calledOf = (address: string, name?: string) => name ?? short(address)

/** A long name makes way for its letters. */
const LONG = 13
export const coinOf = (it: Its) => {
  const name = nameOf(it)
  return name.length > LONG ? it.code : name
}

/** Money in cents, as Social writes it. */
export function useCents() {
  const { money } = useMoney()
  const whole = useWhole()
  /** Nobody reads the cents of a thousand. */
  const plain = (cents: number) => {
    const v = Math.abs(cents) / 100
    return v >= 1_000 ? whole(Math.floor(v)) : Number.isInteger(v) ? whole(v) : money(v)
  }
  return {
    plain,
    usd: (dollars: number) => (dollars >= 1_000 ? whole(Math.floor(dollars)) : money(dollars)),
    /** "+$12.40", and nothing before a zero. */
    plus: (cents: number) =>
      cents === 0
        ? whole(0)
        : ltr(
            `${cents < 0 ? '−' : '+'}${Math.abs(cents) >= 100_000 ? plain(cents) : money(Math.abs(cents) / 100)}`,
          ),
    /** For a row that has little room. */
    brief: (cents: number) =>
      cents === 0
        ? whole(0)
        : ltr(
            `${cents < 0 ? '−' : '+'}${Math.abs(cents) >= 10_000 ? whole(Math.floor(Math.abs(cents) / 100)) : money(Math.abs(cents) / 100)}`,
          ),
  }
}
export const toneOf = (cents: number | undefined) =>
  !cents ? undefined : cents < 0 ? ('out' as const) : ('in' as const)

const [MINUTE, HOUR, DAY] = [60, 3_600, 86_400]
/** How long something was held, in seconds. */
export const spanOf = (long: number) => {
  if (long < MINUTE) return t`under a minute`
  if (long < HOUR) return t`${Math.round(long / MINUTE)} min`
  if (long < 2 * DAY) return t`${Math.round(long / HOUR)} h`
  return plural(Math.round(long / DAY), { one: '# day', other: '# days' })
}
/** `at` and `now` in seconds. */
export const agoOf = (at: number, now: number) =>
  now - at < MINUTE ? t`just now` : since(at * 1_000, now * 1_000)
export const dayOf = (at: number) => day(at * 1_000, 'short')

/** What somebody did, after their name: "bought Lumens". */
export function didOf({ kind, up, closed }: Pick<Trade, 'kind' | 'up' | 'closed'>, coin: string) {
  if (kind === 'coin') return closed === undefined ? t`bought ${coin}` : t`sold ${coin}`
  if (kind === 'round') return up ? t`said Up on ${coin}` : t`said Down on ${coin}`
  if (closed === undefined) return up ? t`went long on ${coin}` : t`went short on ${coin}`
  return up ? t`closed a long on ${coin}` : t`closed a short on ${coin}`
}
/** What a trade is called: "Bitcoin long". */
export function tradeName({ kind, up }: Pick<Trade, 'kind' | 'up'>, coin: string) {
  if (kind === 'coin') return coin
  if (kind === 'round') return up ? t`${coin} up` : t`${coin} down`
  return up ? t`${coin} long` : t`${coin} short`
}
export const timesSaid = (x: Pick<Trade, 'kind' | 'times'>) =>
  x.kind === 'perp' && x.times ? timesOf(x.times) : undefined
export const swapDid = (s: Pick<Lately, 'bought'>, much: string) =>
  s.bought ? t`Bought ${much}` : t`Sold ${much}`
export const muchOf = (units: number, code: string) => ltr(`${some(units)} ${code}`)

/* ---- Rows ---- */
/** Somebody, with the coin they traded on them. */
export const Pair = ({
  who,
  name,
  coin,
  size = 42,
}: {
  who: string
  name?: string | undefined
  coin: Its
  size?: number
}) => (
  <span className="so-pair" aria-hidden="true">
    <Face of={who} name={name} size={size} />
    <ThingLogo of={coin} plain />
  </span>
)
export function Row({
  children,
  name,
  under,
  sum,
  tone,
  small,
  now,
  badge,
  onPress,
}: {
  /** What stands at its start. */
  children: ReactNode
  name: string
  under: string
  sum: string
  tone?: 'in' | 'out' | undefined
  small: string
  /** It stands open beside the list. */
  now?: boolean | undefined
  badge?: string | undefined
  onPress: () => void
}) {
  return (
    <button type="button" className="sc-row so-row" data-now={now || undefined} onClick={onPress}>
      {children}
      <span className="sc-what">
        <b>
          <span>{name}</span>
          {badge && <em>{badge}</em>}
        </b>
        <small>{under}</small>
      </span>
      <span className="wl-worth">
        <b data-tone={tone}>{sum}</b>
        <small>{small}</small>
      </span>
    </button>
  )
}
const isNow = (now: Stands | undefined, k: Stands['k'], id: string) =>
  !!now && now.k === k && ('id' in now ? now.id === id : 'who' in now && now.who === id)

export function SwapRow({
  of: s,
  at,
  now,
  own,
  onOpen,
}: {
  of: Lately
  at: number
  now?: Stands | undefined /** On their own page, so it isn't said again whose it is. */
  own?: boolean
  onOpen: Opens
}) {
  const it = useThing()(s.coin)
  const { usd } = useCents()
  const much = muchOf(s.units, it.code)
  return (
    <Row
      name={own ? swapDid(s, coinOf(it)) : calledOf(s.who)}
      under={own ? much : swapDid(s, much)}
      sum={usd(s.usd)}
      small={agoOf(s.at, at)}
      now={isNow(now, 'swap', s.id)}
      onPress={() => onOpen({ k: 'swap', who: s.who, id: s.id })}
    >
      {own ? <ThingLogo of={it} plain /> : <Pair who={s.who} coin={it} />}
    </Row>
  )
}
/** What somebody with a page did, in a list of many. */
export function DidRow({
  of: { address, name, trade: x },
  at,
  now,
  onOpen,
}: {
  of: Did
  at: number
  now?: Stands | undefined
  onOpen: Opens
}) {
  const it = useThing()(x.coin)
  const { plus, plain } = useCents()
  const v = x.closed === undefined ? soFar(x, it.usd) : x.won
  return (
    <Row
      name={calledOf(address, name)}
      under={[didOf(x, coinOf(it)), timesSaid(x)].filter(Boolean).join(', ')}
      sum={v === undefined ? plain(x.put) : plus(v)}
      tone={toneOf(v)}
      small={agoOf(whenOf(x), at)}
      now={isNow(now, 'trade', x.id)}
      onPress={() => onOpen({ k: 'trade', who: address, id: x.id })}
    >
      <Pair who={address} name={name} coin={it} />
    </Row>
  )
}
/** One trade on the page of whoever made it. */
export function TradeRow({ of: x, at, onPress }: { of: Trade; at: number; onPress: () => void }) {
  const it = useThing()(x.coin)
  const { plus, plain } = useCents()
  const over = x.closed !== undefined
  const long = over ? spanOf((x.closed ?? 0) - x.opened) : ''
  const when = over ? dayOf(x.closed ?? 0) : agoOf(x.opened, at)
  const v = over ? x.won : soFar(x, it.usd)
  return (
    <Row
      name={tradeName(x, coinOf(it))}
      badge={timesSaid(x)}
      under={over ? t`Held ${long}, ${when}` : x.kind === 'coin' ? t`Bought ${when}` : t`Opened ${when}`}
      sum={v === undefined ? plain(x.put) : plus(v)}
      tone={toneOf(v)}
      small={v === undefined ? t`put in` : over ? t`on ${plain(x.put)}` : t`so far`}
      onPress={onPress}
    >
      <ThingLogo of={it} plain />
    </Row>
  )
}

/** Rows that are on their way, as high as they'll be. */
export const Ghosts = ({ many, label }: { many: number; label: string }) => (
  <div role="status" aria-label={label}>
    {Array.from({ length: many }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: they're all alike
      <div key={i} className="sc-row so-row" aria-hidden="true">
        <span className="ghost so-round" />
        <span className="sc-what">
          <span className="ghost" style={{ width: 118, height: 15 }} />
          <span className="ghost" style={{ width: 80, height: 13, marginTop: 7 }} />
        </span>
        <span className="wl-worth">
          <span className="ghost" style={{ width: 56, height: 15 }} />
        </span>
      </div>
    ))}
  </div>
)
/** A list that was narrowed until nearly nothing is left goes on with what was left out. */
export const Part = ({ title, also, children }: { title: string; also?: ReactNode; children: ReactNode }) => (
  <section className="so-part">
    <header>
      <h2>{title}</h2>
      {also}
    </header>
    {children}
  </section>
)
export const None = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => (
  <div className="so-none">
    <b>{title}</b>
    {text && <p>{text}</p>}
    {children}
  </div>
)

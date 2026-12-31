/** What a search finds: the people, coins, places and settings with that name, and what can be done with a sentence. */
import { t } from '@lingui/core/macro'
import { readOther } from '@stillmine/core/across/address'
import { OTHERS, ROUND, ROUNDS, type RoundCoin, USDC } from '@stillmine/core/config'
import { isCoinKind, type Thing, thingOf } from '@stillmine/core/market'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { meant } from '@stillmine/core/people/typed'
import { plain } from '@stillmine/core/read/find'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import { realCoin } from '@stillmine/core/read/price'
import { ltr } from '@stillmine/core/say'
import { siteCode } from '@stillmine/core/sites/code'
import { hasTrades } from '@stillmine/core/trade/query'
import { short, WHY } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Down, Swap, Up } from '../../icons/bold.tsx'
import { Chain, Plugs, Users, Warning } from '../../icons/bold-find.tsx'
import type { Icon } from '../../icons/few.tsx'
import { pageUnder, way } from '../above.ts'
import {
  useHide,
  useHome,
  useMarket,
  useMoney,
  useNames,
  usePaused,
  useSaved,
  useSeen,
  useWallet,
} from '../bindings.tsx'
import { writeDraft, writeWho } from '../draft.ts'
import { type Someone, useEveryone } from '../everyone.tsx'
import { Face } from '../face.tsx'
import { Flag } from '../flag.tsx'
import { useOpen } from '../frame.tsx'
import { openAsk } from '../link.ts'
import { NOTHING } from '../paid/asked.ts'
import { useStranger } from '../pay/payee.ts'
import { MOST as MOST_TIMES, onlyPerp, perpAt, perpsOf } from '../perps/at.ts'
import { titleOf, wayOf } from '../perps/words.ts'
import { useAlikeSays } from '../person/alike.tsx'
import { usePays } from '../person/pays.ts'
import { brief, codeOf } from '../pieces.tsx'
import { NextIn } from '../rounds/clock.ts'
import { nameOf as roundOf, thingOf as roundsThing } from '../rounds/words.ts'
import { SiteLogo } from '../sites/logo.tsx'
import { placesOn, whoOf } from '../sites/places.ts'
import { siteName } from '../sites/visit.tsx'
import { type One, useCoinName, useTraded } from '../swap/coins-there.ts'
import { writeSwap } from '../swap/draft.ts'
import { Coin, Mark } from '../swap/note.tsx'
import { useRoute } from '../swap/says.ts'
import { ThingLogo, useThingPage } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'
import { closest, nearest, nearness } from './near.ts'
import { type Place, usePlaces } from './places.tsx'
import { said, saidTrade } from './said.ts'

/** The kinds of things there are to look for. A place or a setting is none of them, so it's only found among all. */
export const KINDS = ['all', 'people', 'coins', 'real', 'rounds', 'perps', 'earn', 'sites'] as const
export type Kind = (typeof KINDS)[number]

export interface Answer {
  id: string
  kind?: Kind
  /** It's on the one list, so its line says what it costs and what it did today. */
  thing?: Thing
  /** Long or short on that thing, and not the thing itself. */
  as?: 'perp'
  /** A coin's own letters. Others can have the same. */
  code?: string
  /** In the size it's asked for: the first answer's is larger. */
  picture: (size: number) => ReactNode
  /** It stands in the middle of its own fine lines. */
  lines?: string
  name: string
  small?: ReactNode
  /** How much it is, is being asked. */
  waits?: boolean
  /** At the other end of the line. */
  end?: string | undefined
  /** What came, or what went. */
  tone?: 'in' | 'out'
  under?: string | undefined
  /** A setting, and whether it's this one now. */
  on?: boolean | undefined
  /** Something isn't right with it, so the small line says what. */
  wrong?: boolean
  run: () => void
  /** What else can be done with it, the first of them on its own button. */
  acts?: { name: string; Icon: Icon; run: () => void }[]
}
type Near = Answer & { near: number }

/** What else people call it. Names, so they're the same in every language. */
const ALSO: Record<string, string> = { ETH: 'Ethereum', XRP: 'Ripple', native: 'Stellar', SP500: 'SP500' }
const calledOf = (it: Thing) => [it.code, nameOf(it), it.name, ALSO[it.id]]
const kindOf = (it: Thing): Kind => (isCoinKind(it.kind) ? 'coins' : 'real')

/** The coins with rounds, each leading to its next one. */
export const roundsOf = (open: (to: string) => void): Answer[] =>
  (Object.keys(ROUND.coins) as RoundCoin[]).map((coin) => ({
    ...{ id: `round ${coin}`, kind: 'rounds', name: roundOf(coin) },
    picture: () => <ThingLogo of={{ id: roundsThing(coin), code: coin }} plain />,
    small: <NextIn />,
    run: () => open(`/round/${coin}/5`),
  }))

/** Beyond these, another letter finds it sooner than a longer list. */
const [MOST, MOST_OF_ONE] = [8, 40]

export function useKnowing() {
  const { data: home, isLoading } = useHome()
  const { actions, wallets, sites } = useWallet()
  const { owner, network } = useSaved()
  const { all, waits } = useEveryone()
  const market = useMarket()
  const things = market.data?.things ?? []
  const { known } = useTraded()
  const named = useCoinName()
  const held = home ? holdings(home, actions) : []
  const has = new Set(all.map((p) => p.of))
  // Their other wallets are somebody to pay too.
  const mine = wallets
    .filter((w) => w.network === network && w.owner !== owner && !has.has(w.owner))
    .map((w): Someone => ({ of: w.owner, name: w.name }))
  const theirs: One[] = held.map((h) => ({ id: h.id, code: h.code, name: named(h.id) ?? h.name }))
  const ids = new Set(theirs.map((c) => c.id))
  const sure = [...theirs.filter((c) => named(c.id)), ...known.filter((c) => !ids.has(c.id))]
  return {
    ...{ home, held, market, things, waits: waits || isLoading },
    people: [...all, ...mine],
    /** The ones they're connected to first. */
    connected: (sites?.all ?? []).flatMap((s) => (s.at === 'here' ? [s] : [])),
    /** The known ones first. */
    coins: [...sure, ...theirs.filter((c) => !named(c.id))],
  }
}
type Knowing = ReturnType<typeof useKnowing>

/** Everything that fits, the best one first. `read`: they wrote a sentence, and this is what it says. `lost`: whoever it's for isn't here. */
export function useAnswers(
  text: string,
  knows: Knowing,
  kind: Kind,
): {
  answers: Answer[]
  /** The first of them is one thing they wrote or pasted, and what can be done with it. */
  one?: boolean
  read?: boolean
  /** The name they nearly typed. */
  like?: string | undefined
  lost?: string | undefined
} {
  const { home, held, people, coins, things, connected } = knows
  const { id, owner, network, place: net } = useSaved()
  const names = useNames()
  const { money, currency, price: usdPrice } = useMoney()
  const { saw } = useSeen()
  const pageOf = useThingPage()
  const hide = useHide()
  const { online } = useAround()
  const open = useOpen()
  const pays = usePays()
  const [at, go] = useLocation()
  const places = usePlaces()
  const is = meant(text)
  const itsThing = (c: string) => thingOf(things, realCoin(network, c) ?? '')
  /** What's on the list and nowhere on this network: it has a price here, and nothing to pay or swap with. */
  const taken = new Set(coins.map((c) => itsThing(c.id)?.id))
  const away = things.filter((it) => !taken.has(it.id))
  const says = (among: readonly One[]) => (text.trim() ? said(text, people, among) : undefined)
  const near = says(coins)
  const s =
    near && !near.lost
      ? near
      : (says([...coins, ...away.map((it) => ({ id: it.id, code: it.code, name: nameOf(it) }))]) ?? near)
  const far = (c?: string) => away.find((it) => it.id === c)
  // An address, by itself, in a link or in a sentence.
  const to =
    is.is === 'address'
      ? is.to
      : is.is === 'link' && is.link.kind === 'ask'
        ? is.link.ask.to
        : (s?.who[0] ?? '')
  const { known: like } = useStranger({ to: people.some((p) => p.of === to) ? '' : to, said: {} })
  const alike = useAlikeSays(like)
  // What it brings is Swap's own answer. World prices can be far from what a coin trades for here.
  const swaps = !!s?.coin && !!s.into && !far(s.coin) && !far(s.into)
  const units = swaps && s.amount ? toUnits(s.amount) : 0n
  const asked = usePaused(units, 300)
  const brings = useRoute(
    swaps ? (s.coin ?? '') : '',
    swaps ? (s.into ?? '') : '',
    units && asked === units ? units : undefined,
  )
  const typed = plain(text.trim())
  if (!typed) return { answers: [] }

  /** Somewhere to go takes the search's own step in the history. */
  const move = (path: string, state?: object) =>
    go(path, { replace: true, state: { ...(way().from && { from: pageUnder(at) }), ...state } })
  const price = (coin: string) => home?.prices[coin]?.usd ?? (far(coin) ?? itsThing(coin))?.usd
  const has = (coin: string) => held.find((h) => h.id === coin)
  const sum = (amount: string, coin: string) => ltr(`${brief(amount)}\u00a0${codeOf(coin)}`)
  const inHand = (h: Held) => t`You have ${hide(sum(fromUnits(h.units), h.id))}`
  const swap = (d: { give?: string | undefined; into?: string | undefined; amount?: string | undefined }) => {
    writeSwap(id, {
      ...{ amount: d.amount ?? '', giveAt: undefined, intoAt: undefined },
      ...{ of: undefined, to: undefined, onto: undefined },
      ...(d.give && { give: d.give }),
      ...(d.into && { into: d.into }),
    })
    move('/swap')
  }

  const person = (p: Someone): Answer => ({
    ...{ id: p.of, kind: 'people', lines: p.of, name: p.name ?? short(p.of) },
    picture: (size) => <Face of={p.of} name={p.name} size={size} />,
    small: p.star ?? (p.name ? short(p.of) : t`Not saved`),
    ...(p.last && {
      end: ltr(`${p.last.worth < 0 ? '−' : '+'}${hide(brief(p.last.amount))}\u00a0${codeOf(p.last.coin)}`),
      tone: p.last.worth < 0 ? ('out' as const) : ('in' as const),
    }),
    run: () => open(`/people/${p.of}`),
    acts: [
      { name: t`Pay`, Icon: Up, run: () => pays(p.of) },
      p.name || p.star
        ? {
            name: t({ message: 'Ask', context: 'A button: ask this person for money' }),
            Icon: Down,
            run: () => open('/receive/ask', { ...NOTHING, who: p.of }),
          }
        : {
            name: t({ message: 'Save', context: 'A button: keep this person among the ones they know' }),
            Icon: Users,
            run: () => open('/people/new', { typed: p.of }),
          },
    ],
  })
  const coin = (c: One): Answer => {
    const h = has(c.id)
    const usd = price(c.id)
    return {
      ...{ id: c.id, kind: 'coins', code: c.code, lines: c.id, name: c.name ?? c.code },
      picture: (size) => <Coin of={{ coin: c.id, at: 'stellar' }} size={size} />,
      // Testnet has coins with the names of real ones. Here they say where they are.
      small: net.friendbot ? t`${c.code} on ${net.name}` : c.name && c.name !== c.code ? c.code : undefined,
      ...(h && h.units > 0n
        ? {
            end: hide(brief(fromUnits(h.units))),
            under: h.usd === undefined ? undefined : hide(money(h.usd)),
          }
        : usd !== undefined && { end: money(usd) }),
      run: () => open(`/coin/${c.id}`),
      acts: [
        ...(h && h.units > 0n
          ? [
              {
                ...{ name: t`Pay`, Icon: Up },
                run: () => [writeDraft(id, { amount: '', coin: c.id, item: undefined }), move('/send')],
              },
            ]
          : []),
        { name: t`Swap`, Icon: Swap, run: () => swap(h && h.units > 0n ? { give: c.id } : { into: c.id }) },
      ],
    }
  }
  const thing = (it: Thing): Answer => ({
    ...{ id: it.id, kind: kindOf(it), thing: it, code: it.code, name: nameOf(it) },
    picture: () => null,
    run: () => [saw(it.id), open(pageOf(it))],
  })
  const perps = hasTrades(network) ? perpsOf(things) : []
  /** "long btc 5x" is a page with that filled in. */
  const trade = (): Answer | undefined => {
    const names = perps.map(({ on, it }) => ({ id: on, names: calledOf(it).filter((n) => !!n) as string[] }))
    const is = saidTrade(text, names)
    const its = is && perps.find(({ on }) => on === is.id)
    if (!is || !its) return undefined
    const times = Math.min(MOST_TIMES, Math.max(1, is.times ?? 1))
    const { long, amount } = is
    const run = () => [saw(its.it.id), open(perpAt(its.on), { long, times, ...(amount && { amount }) })]
    return {
      ...{ id: `perp ${its.on}`, kind: 'perps', name: titleOf({ on: its.on, long, times }) },
      picture: () => <ThingLogo of={its.it} plain />,
      small: t`At ${usdPrice(its.it.usd)}. You check it before it opens.`,
      run,
      acts: [{ name: wayOf(long), Icon: long ? Up : Down, run }],
    }
  }
  const place = (p: Place): Answer => ({
    ...{ id: p.id, name: p.name, on: p.on, run: p.run, small: p.now },
    picture: (size) =>
      p.flag ? (
        <Flag of={p.flag} size={size} />
      ) : (
        <span className="fd-mark" style={{ width: size, height: size }}>
          <p.Icon size={size > 50 ? 26 : 20} />
        </span>
      ),
  })
  const mark = (Icon: Icon) => (size: number) => (
    <span className="fd-mark" style={{ width: size, height: size }}>
      <Icon size={size > 50 ? 26 : 20} />
    </span>
  )

  const pasted = (): Answer[] | undefined => {
    // What was pasted is one thing, whatever else has those letters in it.
    if (siteCode(text))
      return [
        {
          ...{ id: 'site', name: t`A site wants to connect`, picture: mark(Plugs) },
          small: t`See what it asks for`,
          run: () => move('/sites/connect', { code: text }),
        },
      ]
    if (is.is === 'link')
      return [
        {
          ...{ id: 'link', picture: mark(Chain) },
          name: is.link.kind === 'take' ? t`Money sent to you by link` : t`A payment link`,
          small: is.link.kind === 'ask' ? (names(to) ?? short(to)) : undefined,
          run: () => [move('/'), openAsk(is.link)],
        },
      ]
    if (is.is === 'address') {
      if (to === owner)
        return [
          {
            ...{ id: to, lines: to, name: t`This is your address`, small: short(to) },
            picture: (size) => <Face of={to} name={names(to)} size={size} />,
            run: () => open('/receive'),
            acts: [{ name: t`Get paid`, Icon: Down, run: () => open('/receive') }],
          },
        ]
      const who = person(people.find((p) => p.of === to) ?? { of: to, name: names(to) })
      if (!like) return [who]
      // Paying it isn't offered here. The next view shows the two addresses side by side.
      const acts = [{ name: t`Compare them`, Icon: Users, run: who.run }]
      return [{ ...who, name: t`Look twice`, small: alike, wrong: true, acts }]
    }
    if (is.is === 'star' && !people.some((p) => p.star && plain(p.star) === typed))
      return [
        {
          ...{ id: is.name, name: is.name, picture: mark(Chain), small: t`Look them up` },
          run: () => open('/people/new', { typed: is.name }),
          acts: [
            {
              ...{ name: t`Pay`, Icon: Up },
              run: () => [
                writeWho(id, '', { typed: is.name, amount: '', coin: 'native', item: undefined }),
                go('/send', { state: 'on' }),
              ],
            },
          ],
        },
      ]
    const other = is.is === 'other' ? readOther(is.text) : undefined
    if (other && 'to' in other) {
      const on = 'on' in other ? other.on : undefined
      const far = () => [writeWho(id, '', { typed: other.to, amount: '', item: undefined }), move('/send')]
      return [
        {
          id: other.to,
          name: ltr(short(other.to)),
          small: on ? t`An address on ${OTHERS[on].name}` : t`An address on another network`,
          picture: on
            ? (size) => (
                <span className="fd-mark" style={{ width: size, height: size }}>
                  <Mark at={on} />
                </span>
              )
            : mark(Up),
          run: far,
          acts: [{ name: t`Pay`, Icon: Up, run: far }],
        },
      ]
    }
    if ((other && 'part' in other && other.wrong) || (is.is === 'part' && is.wrong))
      return [
        {
          ...{ id: 'wrong', name: t`Check the address`, picture: mark(Warning), wrong: true },
          ...{ small: t`A letter is missing or wrong.`, run: () => undefined },
        },
      ]
    return undefined
  }
  const sentence = (): Answer[] | undefined => {
    // A sentence: what they'd do with it, and what else it could have meant.
    if (s && !s.lost) {
      const { amount, does } = s
      const usd = s.coin && price(s.coin)
      // It can be looked at here, and what they have of it is nothing.
      const into = far(s.into)
      // Testnet has coins with a real one's letters and no price. What it's worth is asked about the real one.
      const namesake = s.coin && !usd && !s.who.length && !s.into && codeOf(s.coin)
      const from = far(s.coin) ?? (namesake ? away.find((it) => it.code === namesake) : undefined)
      if (into || (from && (s.who.length || !amount)))
        return [into, from].flatMap((it) => (it ? thing(it) : []))
      if (from) {
        const { name, run } = thing(from)
        return [
          {
            ...{ id: from.id, kind: 'coins', name: money(Number(amount) * from.usd), run },
            picture: () => <ThingLogo of={from} />,
            small: `${sum(amount ?? '', from.id)}, ${name}`,
          },
          ...coins.filter((c) => c.id === s.coin).map(coin),
        ]
      }
      if (s.who.length && amount) {
        const usual = (of: string) => {
          const last = people.find((p) => p.of === of)?.last?.coin
          const full = held.filter((h) => h.units > 0n)
          return (
            full.find((h) => h.id === last) ??
            full.find((h) => h.id === USDC[network]) ??
            full.find((h) => h.id === 'native') ??
            full[0]
          )?.id
        }
        const one = (of: string, c: string): Answer => {
          const p = people.find((x) => x.of === of)
          const name = p?.name ?? short(of)
          const lacks = does !== 'ask' && (has(c)?.free ?? 0n) < toUnits(amount)
          const run = () =>
            does === 'ask'
              ? open('/receive/ask', { ...NOTHING, who: of, amount, coin: c })
              : pays(of, { amount, coin: c })
          const h = has(c)
          // Paying it isn't offered here. The next view shows the two addresses side by side.
          if (like && of === to) {
            const see = () => open(`/people/${of}`)
            return {
              ...{ id: of, lines: of, name: t`Look twice`, small: alike, wrong: true, run: see },
              picture: (size) => <Face of={of} size={size} />,
              acts: [{ name: t`Compare them`, Icon: Users, run: see }],
            }
          }
          // A dollar is said as dollars, to somebody who counts in them.
          const each = price(c)
          const plain = c === USDC[network] && currency === 'USD'
          const much = plain ? money(Number(amount)) : sum(amount, c)
          const also = plain ? sum(amount, c) : each && t`About ${money(Number(amount) * each)}`
          return {
            ...{
              id: `${of} ${c}`,
              name: does === 'ask' ? t`Ask ${name} for ${much}` : t`Pay ${name} ${much}`,
            },
            picture: (size) => <Face of={of} name={p?.name} size={size} />,
            ...(lacks
              ? { small: h ? inHand(h) : t`You have none of it`, wrong: true }
              : {
                  small:
                    does === 'ask'
                      ? also || undefined
                      : [also && `${also}.`, t`You check it before it goes.`].filter(Boolean).join(' '),
                }),
            run,
          }
        }
        const [first = ''] = s.who
        const c = s.coin ?? usual(first) ?? 'native'
        // Which coin wasn't said, so the others they have are one line away.
        const others = s.coin ? [] : held.filter((h) => h.id !== c && h.free >= toUnits(amount)).slice(0, 2)
        return [
          one(first, c),
          ...others.map((h) => one(first, h.id)),
          ...s.who.slice(1, 4).map((of) => one(of, s.coin ?? usual(of) ?? c)),
        ]
      }
      if (s.who.length)
        return s.who
          .slice(0, MOST)
          .flatMap((of) => people.filter((p) => p.of === of))
          .map(person)
      if (s.into) {
        const [give, into] = [s.coin, s.into]
        const got = brings.data?.gives === units ? brings.data : undefined
        const none = !!units && brings.data === null
        return [
          {
            ...{ id: `${give} ${into}`, lines: into },
            picture: (size) => <Coin of={{ coin: into, at: 'stellar' }} size={size} />,
            name: got
              ? t`About ${sum(fromUnits(got.gets), into)}`
              : (coins.find((x) => x.id === into)?.name ?? codeOf(into)),
            waits: online && !!units && !got && !none && !brings.isError,
            small: give ? t`For ${amount ? sum(amount, give) : codeOf(give)}` : undefined,
            ...(none && { under: WHY['no-route'], wrong: true }),
            run: () => swap({ give, into, amount }),
            acts: [{ name: t`Swap`, Icon: Swap, run: () => swap({ give, into, amount }) }],
          },
        ]
      }
      if (s.coin && amount) {
        const c = s.coin
        const h = has(c)
        const one = { id: c, code: codeOf(c) }
        return [
          {
            ...coin(coins.find((x) => x.id === c) ?? one),
            name: usd === undefined || usd === '' ? sum(amount, c) : money(Number(amount) * usd),
            small: usd === undefined || usd === '' ? h && inHand(h) : sum(amount, c),
            ...{ end: undefined, under: usd && h ? inHand(h) : undefined },
            acts: [
              {
                ...{ name: t`Pay`, Icon: Up },
                run: () => [writeDraft(id, { amount, coin: c, item: undefined }), move('/send')],
              },
              { name: t`Swap`, Icon: Swap, run: () => swap({ give: c, amount }) },
            ],
          },
        ]
      }
      if (s.coin && does === 'swap') {
        const c = coins.find((x) => x.id === s.coin)
        if (c) return [{ ...coin(c), run: () => swap({ give: c.id }) }]
      }
    }
    return undefined
  }
  // An amount for a whole address is a sentence, though its letters don't read as an address with the rest around it.
  const whole = s?.amount && !s.lost ? undefined : pasted()
  if (whole) return { answers: whole, one: true }
  const opens = trade()
  if (opens) return { answers: [opens], one: true, read: true }
  const meansIt = sentence()
  if (meansIt) return { answers: meansIt, one: !meansIt[0]?.thing && !!s?.amount, read: true }

  // A name, or the start of one.
  const fits = (a: Answer, ...by: (number | undefined)[]): Near[] => {
    const near = nearest(by)
    return near === undefined ? [] : [{ ...a, near }]
  }
  const named = (words: readonly (string | undefined)[]) => words.map((w) => nearness(w, typed))
  const hosts = new Set(connected.map((c) => c.who.says))
  const found: Near[] = [
    ...people.flatMap((p) => {
      const inside = typed.length > 3 && plain(p.of).includes(typed) ? 3 : undefined
      return fits(person(p), ...named([p.name, p.star]), inside)
    }),
    ...things.flatMap((it) => fits(thing(it), ...named(calledOf(it)))),
    ...coins.flatMap((c) => (itsThing(c.id) ? [] : fits(coin(c), ...named([c.code, c.name])))),
    // A coin nobody can buy on Stellar is its perp already, so among all it stands there once.
    ...perps.flatMap(({ on, it }): Near[] => {
      const near = nearest(named(calledOf(it)))
      if (near === undefined || (kind !== 'perps' && onlyPerp(network, it))) return []
      const run = () => [saw(it.id), open(perpAt(on))]
      return [{ ...thing(it), id: `perp ${on}`, kind: 'perps', as: 'perp', run, near: near + 0.5 }]
    }),
    // After the coin itself: whoever types its name more often wants that.
    ...(ROUNDS[network] ? roundsOf(open) : []).flatMap((r) => {
      const it = things.find((x) => `round ${x.id === 'native' ? 'XLM' : x.id}` === r.id)
      const near = nearest(named([r.name, ...(it ? calledOf(it) : [])]))
      const name = kind === 'rounds' ? r.name : t`${r.name}, Up or Down`
      return near === undefined ? [] : [{ ...r, name, near: near + 0.6 }]
    }),
    ...connected.flatMap((c) => {
      const name = c.who.name || siteName(c.who)
      const site: Answer = {
        ...{ id: c.id, kind: 'sites', name, small: t`Connected` },
        picture: (size) => <SiteLogo of={c.who} size={size} />,
        run: () => open(`/sites/${c.id}`),
      }
      return fits(site, ...named([name, c.who.says]))
    }),
    ...placesOn(network).flatMap((p) => {
      const site: Answer = {
        ...{ id: `at ${p.id}`, kind: 'sites', name: p.name, small: p.host },
        picture: (size) => <SiteLogo of={whoOf(p)} size={size} />,
        run: () => open('/sites/connect', { place: p.id }),
      }
      return hosts.has(p.host) ? [] : fits(site, ...named([p.name, ...p.host.split('.')]))
    }),
    ...places.flatMap((p) => {
      // Another word for it counts a little less than its own name, and never by letters in its middle.
      const words = typed.length > 2 ? named((p.words ?? '').split(/[,،]/).map((w) => w.trim())) : []
      const near = nearest([
        nearness(p.name, typed),
        ...words.map((n) => (n === undefined || n > 2 ? undefined : n + 0.5)),
      ])
      return near === undefined ? [] : [{ ...place(p), near: near + (p.many ? 1.1 : 0) }]
    }),
  ]
  const wanted =
    kind === 'all' ? found : found.filter((a) => (kind === 'earn' ? a.thing?.rate : a.kind === kind))
  const everyName = () => [
    ...people.map((p) => p.name),
    ...things.flatMap(calledOf),
    ...coins.flatMap((c) => [c.code, c.name]),
    ...placesOn(network).map((p) => p.name),
    ...places.filter((p) => !p.many).map((p) => p.name),
  ]
  return {
    answers: wanted.sort((a, b) => a.near - b.near).slice(0, kind === 'all' ? MOST : MOST_OF_ONE),
    ...{ lost: s?.lost, like: found.length ? undefined : closest(typed, everyName()) },
  }
}

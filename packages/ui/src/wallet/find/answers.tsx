/** What a search finds: the people, coins, places and settings with that name, and what can be done with a sentence. */
import { t } from '@lingui/core/macro'
import { readOther } from '@stillmine/core/across/address'
import { OTHERS, USDC } from '@stillmine/core/config'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { meant } from '@stillmine/core/people/typed'
import { plain } from '@stillmine/core/read/find'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import { ltr } from '@stillmine/core/say'
import { siteCode } from '@stillmine/core/sites/code'
import { short, WHY } from '@stillmine/core/words'
import type { ReactNode } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Down, Swap, Up } from '../../icons/bold.tsx'
import { Chain, Plugs, Users, Warning } from '../../icons/bold-find.tsx'
import type { Icon } from '../../icons/few.tsx'
import { pageUnder, way } from '../above.ts'
import { useHide, useHome, useMoney, useNames, usePaused, useSaved, useWallet } from '../bindings.tsx'
import { writeDraft, writeWho } from '../draft.ts'
import { type Someone, useEveryone } from '../everyone.tsx'
import { Face } from '../face.tsx'
import { Flag } from '../flag.tsx'
import { useOpen } from '../frame.tsx'
import { openAsk } from '../link.ts'
import { NOTHING } from '../paid/asked.ts'
import { useStranger } from '../pay/payee.ts'
import { useAlikeSays } from '../person/alike.tsx'
import { usePays } from '../person/pays.ts'
import { brief, codeOf } from '../pieces.tsx'
import { type One, useCoinName, useTraded } from '../swap/coins-there.ts'
import { writeSwap } from '../swap/draft.ts'
import { Coin, Mark } from '../swap/note.tsx'
import { useRoute } from '../swap/says.ts'
import { type Place, usePlaces } from './places.tsx'
import { said } from './said.ts'

export interface Answer {
  id: string
  /** In the size it's asked for: the first answer's is larger. */
  picture: (size: number) => ReactNode
  /** It stands in the middle of its own fine lines. */
  lines?: string
  name: string
  small?: string | undefined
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

/** How well it fits: it is that, it starts with it, a word of it does, or it's somewhere in it. */
function nearness(of: string | undefined, typed: string): number | undefined {
  if (!of) return undefined
  const s = plain(of)
  if (s === typed) return 0
  if (s.startsWith(typed)) return 1
  if (s.split(/[\s·*]+/).some((w) => w.startsWith(typed))) return 2
  return typed.length > 2 && s.includes(typed) ? 3 : undefined
}
const nearest = (all: (number | undefined)[]) => {
  const some = all.filter((n) => n !== undefined)
  return some.length ? Math.min(...some) : undefined
}
/** Beyond these, another letter finds it sooner than a longer list. */
const MOST = 6

export function useKnowing() {
  const { data: home, isLoading } = useHome()
  const { actions, wallets } = useWallet()
  const { owner, network } = useSaved()
  const { all, waits } = useEveryone()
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
    ...{ home, held, waits: waits || isLoading },
    people: [...all, ...mine],
    /** The known ones first. */
    coins: [...sure, ...theirs.filter((c) => !named(c.id))],
  }
}
type Knowing = ReturnType<typeof useKnowing>

/** Everything that fits, the best one first. `read`: they wrote a sentence, and this is what it says. `lost`: whoever it's for isn't here. */
export function useAnswers(
  text: string,
  knows: Knowing,
): {
  answers: Answer[]
  read?: boolean
  lost?: string | undefined
} {
  const { home, held, people, coins } = knows
  const { id, owner, network } = useSaved()
  const names = useNames()
  const { money } = useMoney()
  const hide = useHide()
  const { online } = useAround()
  const open = useOpen()
  const pays = usePays()
  const [at, go] = useLocation()
  const places = usePlaces()
  const is = meant(text)
  const s = text.trim() ? said(text, people, coins) : undefined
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
  const units = s?.coin && s.into && s.amount ? toUnits(s.amount) : 0n
  const asked = usePaused(units, 300)
  const brings = useRoute(s?.coin ?? '', s?.into ?? '', units && asked === units ? units : undefined)
  const typed = plain(text.trim())
  if (!typed) return { answers: [] }

  /** Somewhere to go takes the search's own step in the history. */
  const move = (path: string, state?: object) =>
    go(path, { replace: true, state: { ...(way().from && { from: pageUnder(at) }), ...state } })
  const price = (coin: string) => home?.prices[coin]?.usd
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
    ...{ id: p.of, lines: p.of, name: p.name ?? short(p.of) },
    picture: (size) => <Face of={p.of} name={p.name} size={size} />,
    small: p.star ?? (p.name ? short(p.of) : t`Not saved`),
    ...(p.last && {
      end: ltr(`${p.last.worth < 0 ? '−' : '+'}${hide(brief(p.last.amount))}\u00a0${codeOf(p.last.coin)}`),
      tone: p.last.worth < 0 ? ('out' as const) : ('in' as const),
    }),
    run: () => open(`/people/${p.of}`),
    acts: [
      { name: t`Pay`, Icon: Up, run: () => pays(p.of) },
      {
        name: t({ message: 'Ask', context: 'A button: ask this person for money' }),
        Icon: Down,
        run: () => open('/receive/ask', { ...NOTHING, who: p.of }),
      },
    ],
  })
  const coin = (c: One): Answer => {
    const h = has(c.id)
    const usd = price(c.id)
    return {
      ...{ id: c.id, lines: c.id, name: c.name ?? c.code },
      picture: (size) => <Coin of={{ coin: c.id, at: 'stellar' }} size={size} />,
      small: c.name && c.name !== c.code ? c.code : undefined,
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
          const pay = () => pays(of, { amount, coin: c })
          const ask = () => open('/receive/ask', { ...NOTHING, who: of, amount, coin: c })
          const both = [
            { name: t`Pay`, Icon: Up, run: pay },
            {
              name: t({ message: 'Ask', context: 'A button: ask this person for money' }),
              Icon: Down,
              run: ask,
            },
          ]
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
          return {
            ...{ id: `${of} ${c}`, lines: of, name: sum(amount, c) },
            picture: (size) => <Face of={of} name={p?.name} size={size} />,
            small: does === 'ask' ? t`From ${name}` : t`To ${name}`,
            ...(lacks && { under: h ? inHand(h) : t`You have none of it`, wrong: true }),
            run: does === 'ask' ? ask : pay,
            acts: does === 'ask' ? both.reverse() : both,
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
  if (whole) return { answers: whole }
  const says = sentence()
  if (says) return { answers: says, read: true }

  // A name, or the start of one.
  const found: Near[] = [
    ...people.flatMap((p) => {
      const far = typed.length > 3 && plain(p.of).includes(typed) ? 3 : undefined
      const near = nearest([nearness(p.name, typed), nearness(p.star, typed), far])
      return near === undefined ? [] : [{ ...person(p), near }]
    }),
    ...coins.flatMap((c) => {
      const near = nearest([nearness(c.code, typed), nearness(c.name, typed)])
      return near === undefined ? [] : [{ ...coin(c), near }]
    }),
    ...places.flatMap((p) => {
      // Another word for it counts a little less than its own name, and never by letters in its middle.
      const words =
        typed.length > 2 ? (p.words ?? '').split(/[,،]/).map((w) => nearness(w.trim(), typed)) : []
      const near = nearest([
        nearness(p.name, typed),
        ...words.map((n) => (n === undefined || n > 2 ? undefined : n + 0.5)),
      ])
      return near === undefined ? [] : [{ ...place(p), near: near + (p.many ? 1.1 : 0) }]
    }),
  ]
  return { answers: found.sort((a, b) => a.near - b.near).slice(0, MOST), lost: s?.lost }
}

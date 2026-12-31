/**
 * Search. One field for a coin, a person, a payment, a site, a place or a setting, and for a sentence like "pay Ana 5".
 * The first answer is always the one Enter takes. Nothing is ever sent from here: paying goes to the last look. What the
 * market has is looked through on this device, so nobody of ours learns what somebody looks for.
 */
import { plural, t } from '@lingui/core/macro'
import { ROUNDS } from '@stillmine/core/config'
import { inOrder, isCoinKind, type Thing } from '@stillmine/core/market'
import { activity } from '@stillmine/core/read/activity'
import { readCoin, readMaker } from '@stillmine/core/read/assets'
import { fits } from '@stillmine/core/read/find'
import { hasTrades } from '@stillmine/core/trade/query'
import { short } from '@stillmine/core/words'
import {
  type FormEvent,
  Fragment,
  type PointerEvent,
  type RefObject,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Caret, Page, Plus, Search } from '../../icons/bold.tsx'
import { Enter, Warning } from '../../icons/bold-find.tsx'
import { Close, Tick } from '../../icons/bold-more.tsx'
import { pageUnder, way } from '../above.ts'
import { useHome, useKnown, useMaker, usePaused, useSaved, useSeen, useWallet } from '../bindings.tsx'
import { useFound } from '../coin-asks.ts'
import type { Someone } from '../everyone.tsx'
import { PriceRow, paying, RateRow } from '../explore/row.tsx'
import { SiteRow } from '../explore/sites.tsx'
import { Kinds } from '../explore/words.tsx'
import { Face } from '../face.tsx'
import { useMarked, useSays } from '../finding.tsx'
import { keep, keeps, useKept, useOpen } from '../frame.tsx'
import { useHistory } from '../history.ts'
import { perpAt, perpOf, perpsOf } from '../perps/at.ts'
import { TextButton } from '../pieces-more.tsx'
import { Rows } from '../rows.tsx'
import { Portrait } from '../send/portrait.tsx'
import type { Shown } from '../sheet.tsx'
import { type Place, placesOn } from '../sites/places.ts'
import { Coin } from '../swap/note.tsx'
import { NoPrices, ThingLogo, ThingsWait, useThingPage } from '../thing.tsx'
import { nameOf } from '../thing-names.ts'
import { Part } from '../watch.tsx'
import { type Answer, KINDS, type Kind, roundsOf, useAnswers, useKnowing } from './answers.tsx'
import { isSecret } from './said.ts'
import '../explore/explore.css'
import './find.css'

/** Payments and unknown coins under the first answers, faces before anything is typed, and lines of each kind there. */
const [PAID, COINS, FACES, EACH] = [3, 3, 12, 3]
/** Coins that only share a name. Further down nobody holds them. */
const SAME = 20

export function useFinding(at: string): Shown | undefined {
  const here = at === '/find'
  const [is, set] = useState({ here: false, words: '', caught: false })
  // Back finds it as it was left. Opened anew, it's empty.
  if (here !== is.here) {
    const { words } = keeps()
    set({ here, words: here ? (typeof words === 'string' ? words : '') : is.words, caught: false })
  }
  const field = useRef<HTMLInputElement>(null)
  /** What Enter does. The list below knows. */
  const take = useRef<() => void>(undefined)
  const step = useRef<(by: 1 | -1) => void>(undefined)
  const write = (words: string) => {
    // It isn't kept, looked for or sent anywhere, and it doesn't stay on the screen.
    if (isSecret(words)) return [keep({ words: '' }), set({ here, words: '', caught: true })]
    keep({ words: words.length <= 120 ? words : '' })
    set({ here, words, caught: false })
  }
  if (!here) return undefined
  const { words, caught } = is
  return {
    ...{ name: t`Search`, view: at },
    field: <Field {...{ words, field, take, step }} onWords={write} />,
    children: <Found {...{ words, caught, take, step }} onWords={write} />,
  }
}

interface Hands {
  take: RefObject<(() => void) | undefined>
  step: RefObject<((by: 1 | -1) => void) | undefined>
}
function Field({
  words,
  field,
  take,
  step,
  onWords,
}: Hands & { words: string; field: RefObject<HTMLInputElement | null>; onWords: (w: string) => void }) {
  // Coming back to what was found, a phone's keyboard would only cover it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it opens
  useEffect(() => {
    if (!words || matchMedia('(hover: hover)').matches) field.current?.focus()
  }, [])
  return (
    <search>
      <form
        className="fd-field"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          take.current?.()
        }}
      >
        <Search size={20} />
        <input
          ref={field}
          value={words}
          onChange={(e) => onWords(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
            e.preventDefault()
            step.current?.(e.key === 'ArrowDown' ? 1 : -1)
          }}
          placeholder={t`Coins, people or “pay Ana 5”`}
          aria-label={t`Search for a coin, a person, a payment or a setting`}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
        />
        {words && (
          <button
            type="button"
            className="fd-clear"
            aria-label={t`Clear`}
            onClick={() => [onWords(''), field.current?.focus()]}
          >
            <Close size={16} />
          </button>
        )}
      </form>
    </search>
  )
}

const LINES = '.fd-slip, .pk-row, .sc-row'
/**
 * The shape behind the line that Enter takes. There's one of it, and it moves from line to line: with the arrows, and
 * under a mouse. A phone has neither, so there it isn't drawn.
 */
function useLens({ take, step }: Hands, words: string, kind: string) {
  const list = useRef<HTMLDivElement>(null)
  const lens = useRef<HTMLElement>(null)
  const on = useRef<HTMLElement>(undefined)
  const lines = () => [...(list.current?.querySelectorAll<HTMLElement>(LINES) ?? [])]
  const put = (el?: HTMLElement) => {
    if (on.current !== el) delete on.current?.dataset.on
    on.current = el
    const it = lens.current
    if (!it) return
    if (!el || !list.current) return void delete it.dataset.on
    el.dataset.on = ''
    const [a, b] = [el.getBoundingClientRect(), list.current.getBoundingClientRect()]
    // The first time it's simply there. It has nowhere to come from.
    if (it.dataset.on === undefined) it.style.transition = 'none'
    it.style.setProperty('--y', `${a.top - b.top}px`)
    it.style.setProperty('--h', `${a.height}px`)
    if (it.dataset.on === undefined) {
      it.getBoundingClientRect()
      it.style.transition = ''
      it.dataset.on = ''
    }
  }
  const was = useRef(words + kind)
  /** They went to that line themselves. */
  const went = useRef(false)
  // Other words are other answers, and the first of them is the one that's meant. Prices come later than names, and with
  // them other firsts.
  useLayoutEffect(() => {
    const all = lines()
    if (was.current !== words + kind) went.current = false
    const stays = went.current && on.current && all.includes(on.current)
    was.current = words + kind
    put(stays ? on.current : words ? all[0] : undefined)
  })
  take.current = () => {
    const el = on.current ?? (words ? lines()[0] : undefined)
    ;(el?.matches('.fd-slip') ? el.querySelector<HTMLElement>('.fd-tap') : el)?.click()
  }
  step.current = (by) => {
    const all = lines()
    const i = on.current ? all.indexOf(on.current) : -1
    const next = all[Math.max(0, Math.min(all.length - 1, i + by))]
    went.current = true
    put(next)
    next?.scrollIntoView({ block: 'nearest' })
  }
  const move = (e: PointerEvent) => {
    // The list moving under a mouse that rests isn't somebody pointing.
    if (e.pointerType !== 'mouse' || (!e.movementX && !e.movementY)) return
    const el = (e.target as Element).closest<HTMLElement>(LINES)
    if (!el || el === on.current) return
    went.current = true
    put(el)
  }
  return { list, lens, move }
}

const saysKind = (k: Kind) =>
  ({
    all: () => t`All`,
    people: () => t`People`,
    coins: () => t`Coins`,
    real: () => t`Real assets`,
    rounds: () => t`Up or Down`,
    perps: () => t`Perps`,
    earn: () => t`Earn`,
    sites: () => t`Sites`,
  })[k]()

function Found({
  words,
  caught,
  onWords,
  ...hands
}: Hands & { words: string; caught: boolean; onWords: (w: string) => void }) {
  const [kind, pick] = useKept<Kind>('kind', 'all')
  const knows = useKnowing()
  const { network } = useSaved()
  const isHere = (k: Kind) => (k === 'rounds' ? !!ROUNDS[network] : k !== 'perps' || hasTrades(network))
  const text = words.trim()
  const { answers, one, read, lost, like } = useAnswers(text, knows, kind)
  const open = useOpen()
  const { list, lens, move } = useLens(hands, words, kind)
  const paid = usePayments(kind === 'all' ? text : '')
  const same = useOthers(kind === 'all' || kind === 'coins' ? text : '', knows)
  // A sentence is understood, not looked for, so none of its words is marked.
  useMarked(list, read ? '' : text, answers.length + paid.items.length)
  const [first, ...rest] = answers
  /** The real one with that name. The others stand folded under it, never beside it. */
  const real = one ? undefined : answers.find((a) => a.code?.toLowerCase() === text.toLowerCase())
  const lines = one ? rest : answers
  const alone = !real && same.rows.length > 0
  const none = !!text && !first && !paid.items.length && !alone
  return (
    <div className="fd" onPointerMove={move}>
      <Kinds
        name={t`What to look for`}
        all={KINDS.filter(isHere).map((k) => [k, saysKind(k)] as const)}
        now={kind}
        onPick={(k) => [pick(k), list.current?.scrollTo(0, 0)]}
      />
      <div className="fd-list" ref={list} data-typed={!!text || undefined}>
        <i className="fd-lens" ref={lens} aria-hidden="true" />
        {caught && (
          <div className="fd-caught" role="alert">
            <Warning size={26} />
            <p>
              <b>{t`Never type your key anywhere`}</b>
              {t`That opens a wallet. We emptied the field, and nothing was kept or sent.`}
            </p>
          </div>
        )}
        {!text && <Nothing kind={kind} knows={knows} onKind={pick} />}
        {one && first && <Slip key={first.id} of={first} />}
        {lines.length > 0 && (
          <ul>
            {lines.map((a) => (
              <Fragment key={a.id}>
                {a.thing && kind === 'earn' ? (
                  <RateRow of={a.thing} onOpen={a.run} />
                ) : a.thing ? (
                  <PriceRow
                    of={a.thing}
                    as={a.as}
                    alike={kind === 'perps'}
                    by="volume"
                    onOpen={a.run}
                    sealed={a === real && !!same.rows.length}
                  />
                ) : (
                  <li>
                    <Line of={a} />
                  </li>
                )}
                {a === real && same.rows.length > 0 && <Same rows={same.rows} name={a.code ?? text} />}
              </Fragment>
            ))}
          </ul>
        )}
        {alone && (
          <section>
            {(first || same.made) && <Part name={same.made ? t`Coins they made` : t`On Stellar`} />}
            <ul>
              {same.rows.slice(0, COINS).map((a) => (
                <li key={a.id}>
                  <Line of={a} />
                </li>
              ))}
              {same.rows.length > COINS && <Same rows={same.rows.slice(COINS)} name={text} />}
            </ul>
          </section>
        )}
        {paid.items.length > 0 && (
          <section className="fd-paid">
            <Part
              name={t`Payments`}
              {...((paid.items.length > PAID || paid.more) && { all: t`See all`, onAll: paid.all })}
            />
            <Rows items={paid.items.slice(0, PAID)} notes />
          </section>
        )}
        {none &&
          (same.looks || knows.market.isLoading ? (
            <p className="fd-wait" role="status" aria-label={t`Looking for coins`}>
              <span className="ghost" />
              <span className="ghost" />
            </p>
          ) : (
            <div className="fd-none">
              <h2 role="status">{lost ? t`Nobody here with that name.` : t`Nothing called “${text}”.`}</h2>
              {like && (
                <button type="button" className="fd-like" onClick={() => onWords(like)}>
                  {t`Did you mean ${like}?`}
                </button>
              )}
              {kind !== 'all' && <TextButton onClick={() => pick('all')}>{t`Look in everything`}</TextButton>}
              {paid.more && <TextButton onClick={paid.all}>{t`Look in all your activity`}</TextButton>}
              {lost ? (
                <Does
                  {...{ Icon: Plus, name: t`Add someone`, small: t`By their address or their name` }}
                  onPress={() => open('/people/new')}
                />
              ) : (
                <Does
                  {...{ Icon: Page, name: t`Paste an issuer’s address` }}
                  small={t`For a coin that isn’t on our list`}
                  onPress={() => open('/protection/coin')}
                />
              )}
            </div>
          ))}
      </div>
    </div>
  )
}
/** What can still be done when nothing has that name. */
const Does = ({
  Icon,
  name,
  small,
  onPress,
}: {
  Icon: typeof Plus
  name: string
  small: string
  onPress: () => void
}) => (
  <button type="button" className="sc-row fd-does" onClick={onPress}>
    <span className="ex-scan">
      <Icon size={20} />
    </span>
    <span className="sc-what">
      <b>{name}</b>
      <small>{small}</small>
    </span>
  </button>
)

/** Everybody can make a coin with any name. So the others are counted, and only seen by whoever wants to. */
function Same({ rows, name }: { rows: Answer[]; name: string }) {
  const [shows, setShows] = useState(false)
  return (
    <>
      <li>
        <button type="button" className="fd-fold" aria-expanded={shows} onClick={() => setShows(!shows)}>
          {plural(rows.length, {
            one: `# other uses the name ${name}`,
            other: `# others use the name ${name}`,
          })}
          <Caret size={14} />
        </button>
      </li>
      {shows &&
        rows.slice(0, SAME).map((a) => (
          <li key={a.id}>
            <Line of={a} />
          </li>
        ))}
    </>
  )
}

/** The first answer: who or what it is, in its own fine lines, and what can be done with it. */
function Slip({ of: a }: { of: Answer }) {
  const [main, ...more] = a.acts ?? []
  return (
    <article className="fd-slip" data-wrong={a.wrong || undefined}>
      <button type="button" className="fd-tap" onClick={a.run} aria-current={a.on || undefined}>
        {a.lines ? (
          <Portrait by={a.lines} size={54}>
            {a.picture(54)}
          </Portrait>
        ) : (
          a.picture(56)
        )}
        <span className="fd-what">
          <b data-long={(!a.waits && a.name.length > 16) || undefined} aria-busy={a.waits || undefined}>
            {a.waits ? <span className="ghost" /> : a.name}
          </b>
          {a.small && <small data-wrong={a.wrong || undefined}>{a.small}</small>}
          {a.under && !a.end && <small>{a.under}</small>}
        </span>
        {a.end ? (
          <span className="pk-has">
            <b data-tone={a.tone}>{a.end}</b>
            {a.under && <small>{a.under}</small>}
          </span>
        ) : a.on ? (
          <Tick size={20} />
        ) : null}
        <Enter size={18} className="fd-enter" />
      </button>
      {main && (
        <div className="fd-acts">
          {[main, ...more].map(({ name, Icon, run }, i) => (
            <button key={name} type="button" onClick={run} data-main={!i || undefined}>
              <Icon size={18} /> {name}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}
const Line = ({ of: a }: { of: Answer }) => (
  <button type="button" className="pk-row" onClick={a.run} data-wrong={a.wrong || undefined}>
    {a.picture(42)}
    <span className="pk-what">
      <b>{a.name}</b>
      {a.small && <small>{a.small}</small>}
    </span>
    {a.end ? (
      <span className="pk-has">
        <b data-tone={a.tone}>{a.end}</b>
        {a.under && <small>{a.under}</small>}
      </span>
    ) : (
      a.on && <Tick size={20} />
    )}
  </button>
)

/** What happened, by any word of it. */
function usePayments(text: string) {
  const { actions } = useWallet()
  const { guard } = useSaved()
  const { pages } = useHistory()
  const { data: home } = useHome()
  const [at, go] = useLocation()
  const around = useAround()
  const says = useSays()
  const known = useKnown(pages?.rows)
  const now = Math.floor(around.now / 60_000) * 60_000
  const prices = home?.prices
  // Typing never waits for a long list.
  const typed = useDeferredValue(text)
  const items = useMemo(() => {
    if (typed.length < 2 && !/\d/.test(typed)) return []
    const how = { now, known, guard, only: fits({ words: typed }, says), ...(prices && { prices }) }
    const { now: going, months } = activity(actions, pages?.rows ?? [], how)
    return [...going, ...months.flatMap((m) => m.items)]
  }, [typed, actions, pages, now, known, guard, prices, says])
  const from = way().from && { from: pageUnder(at) }
  return {
    items,
    /** There's more of the past that hasn't been read. */
    more: !!pages?.more,
    all: () => go('/activity', { replace: true, state: { ...from, words: text, sent: Date.now() } }),
  }
}

/**
 * Coins on Stellar with that name that nobody here has and no list knows, or everything one address made. Stellar itself is
 * asked, once they've stopped typing.
 */
function useOthers(text: string, { coins, things, home }: ReturnType<typeof useKnowing>) {
  const { online } = useAround()
  const maker = useMaker()
  const open = useOpen()
  const asked = usePaused(text, 350)
  const made = !!readMaker(text)
  // One letter is hardly ever a coin, and an amount never is.
  const could = (w: string) =>
    !!readMaker(w) || (w.length > 1 && !/^[\d.,]+$/.test(w) && !!readCoin(w) && !isSecret(w))
  const q = useFound(asked, online && !!home && could(asked))
  const has = new Set([...coins.map((c) => c.id), ...things.map((it) => it.on)])
  const rows = (text === asked && could(text) ? (q.data ?? []) : [])
    .filter((a) => a.holders > 0 && !has.has(a.id))
    .map(
      (a): Answer => ({
        ...{ id: a.id, name: a.code, small: maker(a) },
        picture: (size) => <Coin of={{ coin: a.id, at: 'stellar' }} size={size} />,
        under: plural(a.holders, { one: '# holds it', other: '# hold it' }),
        run: () => open(`/coin/${a.id}`),
      }),
    )
  return { rows, made, looks: online && could(text) && (text !== asked || q.isFetching) }
}

/** Before anything is typed: what they opened last, their people, and a few of each kind. Or all of the one they picked. */
function Nothing({
  kind,
  knows: { people, waits, market, things },
  onKind,
}: {
  kind: Kind
  knows: ReturnType<typeof useKnowing>
  onKind: (k: Kind) => void
}) {
  const open = useOpen()
  const { network } = useSaved()
  const { seen, saw, forget } = useSeen()
  const { online } = useAround()
  const pageOf = useThingPage()
  const onOpen = (it: Thing) => [saw(it.id), open(pageOf(it))]
  const onPerp = (it: Thing) => {
    const on = perpOf(network, it)
    if (on) [saw(it.id), open(perpAt(on))]
  }
  const adds = () => open('/people/new')
  if (kind === 'people')
    return (
      <ul>
        {people.map((p) => (
          <li key={p.of}>
            <Line of={faceOf(p, () => open(`/people/${p.of}`))} />
          </li>
        ))}
        <li>
          <Does
            {...{ Icon: Plus, name: t`Add someone`, small: t`By their address or their name` }}
            onPress={adds}
          />
        </li>
      </ul>
    )
  if (kind === 'sites') return <Places of={placesOn(network)} />
  const rounds = ROUNDS[network] ? roundsOf(open) : []
  if (kind === 'rounds') return <Lines of={rounds} />
  const last = seen.flatMap((id) => things.find((it) => it.id === id) ?? [])
  // What can be bought on Stellar comes before what can only be looked at.
  const most = inOrder(things, 'volume')
  const coins = most.filter((it) => isCoinKind(it.kind)).sort((a, b) => Number(!!b.on) - Number(!!a.on))
  const real = most.filter((it) => !isCoinKind(it.kind))
  const pays = paying(things)
  const perps = hasTrades(network) ? perpsOf(things).map(({ it }) => it) : []
  const waiting = !things.length && !market.isError
  const lists: { is: Kind; all: Thing[]; few: Thing[] }[] = [
    { is: 'coins', all: coins, few: coins.slice(0, EACH) },
    // One of each sort says better what's in there than the three largest.
    {
      is: 'real',
      all: real,
      few: (['cash', 'metal', 'stock'] as const).flatMap(
        (k) => real.find((it) => it.kind === k && (it.on || k !== 'cash')) ?? [],
      ),
    },
    ...(perps.length ? [{ is: 'perps' as const, all: perps, few: perps.slice(0, EACH) }] : []),
    { is: 'earn', all: pays, few: pays.slice(0, EACH) },
  ]
  const row = (is: Kind, it: Thing) =>
    is === 'earn' ? (
      <RateRow key={it.id} of={it} onOpen={onOpen} />
    ) : is === 'perps' ? (
      <PriceRow key={it.id} of={it} by="volume" as="perp" alike onOpen={onPerp} />
    ) : (
      <PriceRow key={it.id} of={it} by="volume" onOpen={onOpen} />
    )
  const picked = lists.find(({ is }) => is === kind)
  const couldnt = !things.length && (market.isError || !online) && <NoPrices />
  if (picked)
    return couldnt || waiting ? (
      couldnt || <ThingsWait many={8} label={t`Loading prices`} />
    ) : (
      <ul>{picked.all.map((it) => row(kind, it))}</ul>
    )
  const part = ({ is, all, few }: (typeof lists)[number]) =>
    (waiting || few.length > 0) && (
      <section key={is}>
        <Part
          name={saysKind(is)}
          {...(all.length > few.length && { all: t`All ${all.length}`, onAll: () => onKind(is) })}
        />
        {waiting ? (
          <ThingsWait many={EACH} label={t`Loading prices`} />
        ) : (
          <ul>{few.map((it) => row(is, it))}</ul>
        )}
      </section>
    )
  return (
    <>
      {last.length > 0 && (
        <section>
          <div className="hm-title">
            <h2>{t`Recently`}</h2>
            <button type="button" onClick={forget}>
              {t`Clear`}
            </button>
          </div>
          <ul className="fd-last">
            {last.map((it) => (
              <li key={it.id}>
                <button type="button" onClick={() => onOpen(it)}>
                  <ThingLogo of={it} plain />
                  <span>{nameOf(it)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className="fd-faces" aria-label={t`People`} aria-busy={waits || undefined}>
        {waits && !people.length
          ? [...'abc'].map((k) => (
              <li key={k}>
                <span className="ghost" />
                <span className="ghost" />
              </li>
            ))
          : people.slice(0, FACES).map((p) => (
              <li key={p.of}>
                <button type="button" onClick={() => open(`/people/${p.of}`)}>
                  <Face of={p.of} name={p.name} size={54} />
                  <span dir="auto">{p.name ?? `${p.of.slice(0, 4)}…`}</span>
                </button>
              </li>
            ))}
        <li>
          <button type="button" onClick={adds}>
            <span className="fd-plus">
              <Plus size={22} />
            </span>
            <span>
              {t({ message: 'Add', context: 'Under a plus, after the faces of the people they know' })}
            </span>
          </button>
        </li>
      </ul>
      {couldnt}
      {lists.slice(0, 2).map(part)}
      {rounds.length > 0 && (
        <section>
          <Part name={saysKind('rounds')} all={t`All ${rounds.length}`} onAll={() => onKind('rounds')} />
          <Lines of={rounds.slice(0, EACH)} />
        </section>
      )}
      {lists.slice(2).map(part)}
      <section>
        <Part name={saysKind('sites')} />
        <Places of={placesOn(network).slice(0, EACH)} />
      </section>
    </>
  )
}
const Lines = ({ of }: { of: Answer[] }) => (
  <ul>
    {of.map((a) => (
      <li key={a.id}>
        <Line of={a} />
      </li>
    ))}
  </ul>
)
const faceOf = (p: Someone, run: () => void): Answer => ({
  ...{ id: p.of, name: p.name ?? short(p.of), small: p.star ?? (p.name ? short(p.of) : t`Not saved`), run },
  picture: (size) => <Face of={p.of} name={p.name} size={size} />,
})
function Places({ of }: { of: Place[] }) {
  const open = useOpen()
  return (
    <ul>
      {of.map((p) => (
        <SiteRow key={p.id} of={p} onOpen={() => open('/sites/connect', { place: p.id })} />
      ))}
    </ul>
  )
}

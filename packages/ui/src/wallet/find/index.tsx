/**
 * Search. One field for a person, a coin, a payment, a place or a setting, and for a sentence like "20 to Ana". The
 * first answer is always the one Enter takes. Nothing is ever sent from here: paying goes to the last look.
 */
import { t } from '@lingui/core/macro'
import { USDC } from '@stillmine/core/config'
import { fromUnits } from '@stillmine/core/money'
import { activity } from '@stillmine/core/read/activity'
import { readCoin } from '@stillmine/core/read/assets'
import { fits } from '@stillmine/core/read/find'
import { ltr } from '@stillmine/core/say'
import {
  type FormEvent,
  type KeyboardEvent,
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
import { Search } from '../../icons/bold.tsx'
import { Enter, Warning } from '../../icons/bold-find.tsx'
import { Close, Tick } from '../../icons/bold-more.tsx'
import { pageUnder, way } from '../above.ts'
import { useHome, useKnown, useMaker, usePaused, useSaved, useWallet } from '../bindings.tsx'
import { useFound } from '../coin-asks.ts'
import { Face } from '../face.tsx'
import { useMarked, useSays } from '../finding.tsx'
import { keep, keeps, useOpen, useWide } from '../frame.tsx'
import { useHistory } from '../history.ts'
import { brief, codeOf, TextButton } from '../pieces.tsx'
import { Rows } from '../rows.tsx'
import { Portrait } from '../send/portrait.tsx'
import type { Shown } from '../sheet.tsx'
import { Coin } from '../swap/note.tsx'
import { type Answer, useAnswers, useKnowing } from './answers.tsx'
import { FIRST, usePlaces } from './places.tsx'
import { isSecret } from './said.ts'
import './find.css'

/** Payments and coins under the first answers. More of them are a press away. */
const [PAID, COINS, FACES] = [3, 3, 8]
/** An amount to try it with, in the smallest units. */
const HUNDRED = 100_0000000n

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
    ...(words && { onClear: () => [write(''), field.current?.focus()] }),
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
          placeholder={t`Search anything`}
          aria-label={t`Search for a person, a coin, a payment or a setting`}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
        />
        {!words && 'clipboard' in navigator && 'readText' in navigator.clipboard && (
          <button
            type="button"
            className="sw-pill"
            onClick={async () => {
              const got = await navigator.clipboard.readText().catch(() => '')
              if (got) onWords(got.trim())
              field.current?.focus()
            }}
          >
            {t`Paste`}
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
function useLens({ take, step }: Hands, words: string) {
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
  const was = useRef(words)
  // Other words are other answers, and the first of them is the one that's meant.
  useLayoutEffect(() => {
    const all = lines()
    const stays = was.current === words && on.current && all.includes(on.current)
    was.current = words
    put(stays ? on.current : words ? all[0] : undefined)
  })
  take.current = () => {
    const el = on.current ?? (words ? lines()[0] : undefined)
    ;(el?.matches('.fd-slip') ? el.querySelector<HTMLElement>('.fd-tap') : el)?.click()
  }
  step.current = (by) => {
    const all = lines()
    // On a narrow screen the first answer stands at the bottom, so up is the next one.
    const up = list.current && getComputedStyle(list.current).flexDirection === 'column-reverse'
    const i = on.current ? all.indexOf(on.current) : -1
    const next = all[Math.max(0, Math.min(all.length - 1, i + (up ? -by : by)))]
    put(next)
    next?.scrollIntoView({ block: 'nearest' })
  }
  const move = (e: PointerEvent) => {
    // The list moving under a mouse that rests isn't somebody pointing.
    if (e.pointerType !== 'mouse' || (!e.movementX && !e.movementY)) return
    const el = (e.target as Element).closest<HTMLElement>(LINES)
    if (el && el !== on.current) put(el)
  }
  return { list, lens, move }
}

function Found({
  words,
  caught,
  onWords,
  ...hands
}: Hands & { words: string; caught: boolean; onWords: (w: string) => void }) {
  const knows = useKnowing()
  const text = words.trim()
  const { answers, read, lost } = useAnswers(text, knows)
  const open = useOpen()
  const { list, lens, move } = useLens(hands, words)
  const paid = usePayments(text)
  const coins = useOthers(text, knows)
  // A sentence is understood, not looked for, so none of its words is marked.
  useMarked(list, read ? '' : text, answers.length + paid.items.length)
  const [first, ...rest] = answers
  const none = !!text && !first && !paid.items.length && !coins.rows.length
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a mouse only moves the shape behind the lines
    <div className="fd" onPointerMove={move}>
      <div className="fd-list" ref={list}>
        <i className="fd-lens" ref={lens} aria-hidden="true" />
        {caught && (
          <div className="fd-caught" role="alert">
            <Warning size={26} />
            <p>
              <b>{t`That opens a wallet`}</b>
              {t`We didn’t keep it. Never paste a secret key or backup words anywhere they can be read.`}
            </p>
          </div>
        )}
        {!text && <Nothing knows={knows} onWords={onWords} />}
        {first && <Slip key={first.id} of={first} />}
        {rest.length > 0 && (
          <ul>
            {rest.map((a) => (
              <li key={a.id}>
                <Line of={a} />
              </li>
            ))}
          </ul>
        )}
        {paid.items.length > 0 && (
          <section className="fd-paid" aria-label={t`Payments`}>
            <Rows items={paid.items.slice(0, PAID)} notes />
            {(paid.items.length > PAID || paid.more) && (
              <TextButton onClick={paid.all}>
                {paid.more ? t`Look in all your activity` : t`All ${paid.items.length} in Activity`}
              </TextButton>
            )}
          </section>
        )}
        {coins.rows.length > 0 && (
          <ul aria-label={t`More coins`}>
            {coins.rows.map((a) => (
              <li key={a.id}>
                <Line of={a} />
              </li>
            ))}
          </ul>
        )}
        {none &&
          (coins.looks ? (
            <p className="fd-wait" role="status" aria-label={t`Looking for coins`}>
              <span className="ghost" />
              <span className="ghost" />
            </p>
          ) : (
            <div className="fd-none" role="status">
              <p>{lost ? t`Nobody here with that name.` : t`Nothing called “${text}”.`}</p>
              {lost && <TextButton onClick={() => open('/people/new')}>{t`Add someone`}</TextButton>}
              {paid.more && <TextButton onClick={paid.all}>{t`Look in all your activity`}</TextButton>}
            </div>
          ))}
      </div>
    </div>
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
          {a.small && <small>{a.small}</small>}
          {a.under && a.acts && !a.end && <small data-wrong={a.wrong || undefined}>{a.under}</small>}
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

/** Coins on Stellar that nobody here has and no list knows. Asked for once they've stopped typing. */
function useOthers(text: string, { coins, home }: ReturnType<typeof useKnowing>) {
  const { online } = useAround()
  const maker = useMaker()
  const open = useOpen()
  const asked = usePaused(text, 350)
  // One letter is hardly ever a coin, and an amount never is.
  const could = (w: string) => w.length > 1 && !/^[\d.,]+$/.test(w) && !!readCoin(w)
  const q = useFound(asked, online && !!home && could(asked))
  const has = new Set(coins.map((c) => c.id))
  const rows = (text === asked && could(text) ? (q.data ?? []) : [])
    .filter((a) => a.holders > 0 && !has.has(a.id))
    .slice(0, COINS)
    .map(
      (a): Answer => ({
        ...{ id: a.id, name: a.code, small: maker(a) },
        picture: (size) => <Coin of={{ coin: a.id, at: 'stellar' }} size={size} />,
        run: () => open(`/coin/${a.id}`),
      }),
    )
  return { rows, looks: online && could(text) && (text !== asked || q.isFetching) }
}

/**
 * Before anything is typed: who it was last with, and what can be written here. The places to go are at the bottom of a
 * phone already, so they're here on a computer, or while there's nobody yet.
 */
function Nothing({
  knows: { people, held, home, waits },
  onWords,
}: {
  knows: ReturnType<typeof useKnowing>
  onWords: (w: string) => void
}) {
  const open = useOpen()
  const wide = useWide()
  const { network } = useSaved()
  const { prefs } = useWallet()
  const places = usePlaces()
  const faces = people.slice(0, FACES)
  const somebody = people.find((p) => p.name && p.last)
  const has = held.filter((h) => h.units > 0n)
  const [one] = has
  const other = one?.id === USDC[network] ? 'native' : USDC[network]
  const sum = (amount: string, coin: string) => ltr(`${brief(amount)} ${codeOf(coin)}`)
  const tries: string[] = []
  if (somebody?.last) {
    const [money, name] = [sum(somebody.last.amount, somebody.last.coin), somebody.name ?? '']
    tries.push(
      t({
        message: `${money} to ${name}`,
        context:
          'An example of what can be typed, like “20 USDC to Ana”. Use only words from the list of small words',
      }),
    )
  }
  if (one && home?.prices[one.id]) {
    const money = sum(fromUnits(one.units > HUNDRED ? HUNDRED : one.units), one.id)
    const code = codeOf(other)
    tries.push(
      t({
        message: `${money} in ${code}`,
        context:
          'An example of what can be typed, like “100 XLM in USDC”. Use only words from the list of small words',
      }),
    )
  }
  // By itself it would look like all there is.
  if (tries.length) tries.push(prefs.theme === 'dark' ? t`Light` : t`Dark`)
  return (
    <>
      {waits && !faces.length && (
        <ul className="fd-faces" role="status" aria-label={t`Loading`}>
          {[...'abcd'].map((k) => (
            <li key={k}>
              <span className="ghost" />
              <span className="ghost" />
            </li>
          ))}
        </ul>
      )}
      {faces.length > 0 && (
        <ul className="fd-faces" aria-label={t`People`}>
          {faces.map((p) => (
            <li key={p.of}>
              <button type="button" onClick={() => open(`/people/${p.of}`)}>
                <Face of={p.of} name={p.name} size={56} />
                <span dir="auto">{p.name ?? `${p.of.slice(0, 4)}…`}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {tries.length > 0 && (
        <ul className="fd-tries" aria-label={t`Things to try`}>
          {tries.map((w) => (
            <li key={w}>
              <button type="button" onClick={() => onWords(w.replace(/[\u2066-\u2069]/g, ''))}>
                {w}
              </button>
            </li>
          ))}
        </ul>
      )}
      {(wide || (!faces.length && !waits)) && (
        <ul className="fd-places" aria-label={t`Go to`}>
          {places
            .filter((p) => FIRST.includes(p.id))
            .map(({ id, name, Icon, run }) => (
              <li key={id}>
                <button type="button" onClick={run}>
                  <Icon size={22} />
                  <span>{name}</span>
                </button>
              </li>
            ))}
        </ul>
      )}
    </>
  )
}

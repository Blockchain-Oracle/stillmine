/** Who, a memo if they need one, then how much. One question on each page. The review opens over the last. */
import { accountOf, isContract, isMany } from '@stillmine/core/address'
import { keepsFor, type Send } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { isPayable, looksLike, type Person, recentPeople } from '@stillmine/core/people'
import { lookUp } from '@stillmine/core/people/look'
import { NoSuchName, lookUp as whoIs } from '@stillmine/core/people/names'
import { meant } from '@stillmine/core/people/typed'
import { readOutside } from '@stillmine/core/reach'
import { type Held, holdings } from '@stillmine/core/read/holdings'
import { checkReceiver, checkTyped, parseAmount, type SendProblem } from '@stillmine/core/send/check'
import { sendProblem, short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type FormEvent, lazy, type ReactNode, Suspense, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { AlertCircle, ArrowUp, ChevronDown, ChevronRight, QrCode } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { AmountInput } from './amount.tsx'
import { useAroundWallet, useCalled, useHome, useMoney, useSaved, useWallet } from './bindings.tsx'
import { type Draft, memoIn, useDraft, writeDraft, writeWho } from './draft.ts'
import { Page } from './frame.tsx'
import { itemPath } from './items.tsx'
import { openAsk } from './link.ts'
import { Compared, exact, Ghost, Letter, Logo, Net, OFFLINE, TextButton, Wrong } from './pieces.tsx'
import { when } from './rows.tsx'
import type { Showing } from './sheets.tsx'

const Scan = lazy(() => import('./scan.tsx'))

/** More than anyone has, for asking whether an address is fine before there's an amount. */
const LOTS = 2n ** 62n
const ANY = { id: 'native', units: LOTS, free: LOTS }
/** Said on the first page: no amount and no coin would change these. */
const ABOUT_WHO: readonly SendProblem[] = [
  ...(['own-address', 'bad-address', 'no-contract', 'would-be-stuck'] as const),
  ...(['only-sends', 'retired', 'fraud'] as const),
]
/** The lists can be wrong, so the last word is theirs. */
const THEIR_CALL: readonly SendProblem[] = ['only-sends', 'retired', 'fraud']

/** Who an address is and what it takes. Looked up as soon as it's whole, and again only if that's old. */
export function useReceiver(to: string) {
  const { server } = useAroundWallet()
  const { network, owner } = useSaved()
  return useQuery({
    queryKey: [network, to, 'receiver'],
    queryFn: ({ signal }) => lookUp({ network, to, server }, signal),
    enabled: isPayable(to) && accountOf(to) !== owner,
    refetchInterval: false,
    meta: { passing: true },
  })
}

/** `ada*example.com`, asked from the site itself, every time. */
export const useStar = (name?: string) =>
  useQuery({
    queryKey: ['star', name],
    queryFn: () => whoIs(name ?? '', readOutside),
    enabled: !!name,
    ...{ retry: false, refetchInterval: false, gcTime: 0, meta: { passing: true } },
  })

export function WhoPage({ show }: { show: (s: Showing) => void }) {
  const { wallet } = useAroundWallet()
  const { id, owner, network } = useSaved()
  const { people, wallets } = useWallet()
  const { data: home } = useHome()
  const { online } = useAround()
  const called = useCalled()
  const d = useDraft(id)
  const [, go] = useLocation()
  const [left, setLeft] = useState(false)
  const [scanning, setScanning] = useState(false)
  /** They picked someone from the list, or read a link, so there's nothing more to ask here. */
  const [picked, setPicked] = useState(() => window.history.state === 'on')

  const typed = meant(d.typed)
  const star = useStar(typed.is === 'star' ? typed.name : undefined)
  const receiver = useReceiver(d.to)
  const r = receiver.data

  // The site decides who that name is, and which memo they need.
  const found = star.data
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the site has answered
  useEffect(() => {
    if (!found || typed.is !== 'star' || found.address === d.to) return
    const { memo } = found
    const more = memo && { memo: memo.value, kind: memo.kind, fixed: true }
    writeWho(id, found.address, { star: typed.name, ...more })
  }, [found])

  const type = (text: string) => {
    setPicked(false)
    const t = meant(text)
    if (t.is === 'address') return writeWho(id, t.to)
    // Anything more than an address gets its own page, where it can be read before it's used.
    if (t.is === 'link') openAsk(t.link)
    writeWho(id, '', { typed: t.is === 'link' ? '' : text })
  }
  const paste = async () => {
    const text = await navigator.clipboard.readText().catch(() => '')
    if (text) type(text)
  }

  const saved = people.filter((p) => p.network === network)
  const recent = useMemo(() => recentPeople(home?.history?.rows ?? [], owner), [home?.history, owner])
  const was = d.star && saved.find((p) => p.star?.toLowerCase() === d.star?.toLowerCase())
  const moved = was && d.to && was.address !== d.to ? was : undefined
  const mine = wallets.map((w) => w.owner)
  const like = d.to
    ? looksLike(d.to, [...recent.map((x) => x.address), ...saved.map((p) => p.address), ...mine])
    : undefined

  const memo = memoIn(d, r?.memoKind)
  const good = memo && memo !== 'bad-memo' ? memo : undefined
  const problem: SendProblem | undefined =
    typed.is === 'part' && (typed.wrong || left)
      ? 'bad-address'
      : d.to
        ? (checkTyped({ to: d.to, amount: '1', from: owner, coin: ANY, xlm: LOTS }) ??
          (r && checkReceiver(r, 'native', LOTS, { to: d.to, memo: good }, d.said)))
        : undefined
  const stop = problem && ABOUT_WHO.includes(problem) ? problem : undefined
  const theirs = r?.known !== 'unknown' ? r?.known : undefined
  /** An exchange has nowhere to put one. */
  const noItem = !!d.item && !!r && (r.memo || !!theirs?.memo)
  const must = !!r?.memo || theirs?.memo === 'must'
  const says = stop && sendProblem(stop, '')
  const ready = !!d.to && !!r && !stop && !noItem

  const next = () => {
    if (!ready) return
    if (d.item) return show({ kind: 'review', what: { kind: 'give', item: d.item, to: d.to } })
    go(problem === 'needs-memo' || problem === 'ask-memo' ? '/send/memo' : '/send/amount')
  }
  // Someone from the list goes straight on, once we've looked again that nothing changed.
  const straight = picked && ready && !like && !moved
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it's ready
  useEffect(() => {
    if (!straight) return
    setPicked(false)
    next()
  }, [straight])

  if (scanning)
    return (
      <Suspense>
        <Scan
          onClose={() => setScanning(false)}
          onFound={(text) => {
            setScanning(false)
            type(text)
          }}
        />
      </Suspense>
    )
  const known = moved?.address ?? like
  if (known && !d.said.other)
    return (
      <Stop
        known={known}
        knownAs={moved?.name ?? called(known)}
        other={d.to}
        star={moved?.star}
        onKnown={() => writeWho(id, known, moved?.memo && { memo: moved.memo.value, kind: moved.memo.kind })}
        onOther={async () => {
          if (moved) {
            await wallet.savePerson({ ...moved, address: d.to, memo: found?.memo, at: Date.now() })
            await wallet.forgetPerson(moved)
          }
          writeDraft(id, { said: { ...d.said, other: true } })
        }}
        onBack={() => writeWho(id, '')}
      />
    )

  const pick = (p: Person) => {
    if (p.star) return type(p.star)
    writeWho(id, p.address, p.memo && { memo: p.memo.value, kind: p.memo.kind })
    setPicked(true)
  }
  const search = typed.is === 'search' ? typed.text : ''
  const fits = (address: string) => !search || called(address).toLowerCase().includes(search)
  const theyPaid = recent.filter((x) => fits(x.address) && !saved.some((p) => p.address === x.address))
  const friends = saved.filter((p) => fits(p.address) || p.star?.toLowerCase().includes(search))

  return (
    <Page
      title={d.item ? 'Who gets it?' : 'Who’s it for?'}
      back={d.item ? itemPath(d.item) : '/'}
      end={<Net />}
    >
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          next()
        }}
      >
        <div className="wl-field">
          <span className="wl-grow">
            <span aria-hidden="true">{d.typed || 'Address or name'}</span>
            <textarea
              rows={1}
              value={d.typed}
              aria-label="Address or name"
              placeholder="Address or name"
              aria-invalid={!!says}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="next"
              onChange={(e) => type(e.target.value)}
              onBlur={() => setLeft(true)}
              onFocus={() => setLeft(false)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                next()
              }}
            />
          </span>
          {d.typed ? (
            <button type="button" className="wl-pill" onClick={() => type('')}>
              Clear
            </button>
          ) : (
            <span className="flex gap-2">
              {'clipboard' in navigator && 'readText' in navigator.clipboard && (
                <button type="button" className="wl-pill" onClick={paste}>
                  Paste
                </button>
              )}
              {'mediaDevices' in navigator && (
                <button
                  type="button"
                  className="wl-pill !px-2.5"
                  aria-label="Scan a code"
                  onClick={() => setScanning(true)}
                >
                  <QrCode size={18} />
                </button>
              )}
            </span>
          )}
        </div>
        <div className="wl-under mt-3" role="status">
          {says ? (
            <Wrong>{says.text}</Wrong>
          ) : noItem ? (
            <Wrong>{theirs?.name ?? 'This exchange'} can’t take collectibles.</Wrong>
          ) : star.error ? (
            <Wrong>
              {star.error instanceof NoSuchName
                ? 'Nobody has that name.'
                : `${d.typed.split('*')[1]} didn’t answer.`}
            </Wrong>
          ) : star.isFetching ? (
            <p>Looking up the name</p>
          ) : receiver.isError ? (
            <Wrong>{online ? 'Couldn’t check this address.' : OFFLINE}</Wrong>
          ) : (
            r && <About r={r} name={theirs?.name} star={d.star} to={d.to} item={!!d.item} memo={must} />
          )}
        </div>
        {!d.to && typed.is !== 'part' && (
          <>
            <List name="People you’ve paid">
              {theyPaid.map((x) => (
                <Someone
                  key={x.address}
                  name={called(x.address)}
                  note={when(x.at)}
                  mark={<ArrowUp size={18} />}
                  onPress={() => {
                    // The memo they used last time, there to be checked.
                    writeWho(id, x.address, x.memo ? { memo: x.memo } : {})
                    setPicked(true)
                  }}
                />
              ))}
            </List>
            <List name="Saved">
              {friends.map((p) => (
                <Someone
                  key={p.address}
                  name={p.name}
                  note={p.star ?? short(p.address)}
                  onPress={() => pick(p)}
                />
              ))}
            </List>
            {search && !theyPaid.length && !friends.length && (
              <p className="wl-say !mt-0">
                Nobody you know has that name. Clear it, and paste their address.
              </p>
            )}
          </>
        )}
        <div className="wl-foot">
          {receiver.isError || (star.error && !(star.error instanceof NoSuchName)) ? (
            <Button
              busy={receiver.isFetching || star.isFetching}
              disabled={!online}
              onClick={() => (star.error ? star : receiver).refetch()}
            >
              Try again
            </Button>
          ) : stop && d.to ? (
            <Button onClick={() => type('')}>Use another address</Button>
          ) : (
            <Button type="submit" busy={!!d.to && !r && !stop} disabled={!ready}>
              {says?.button ?? 'Continue'}
            </Button>
          )}
          {stop && THEIR_CALL.includes(stop) && (
            <TextButton onClick={() => writeDraft(id, { said: { ...d.said, sure: true } })}>
              Send there anyway
            </TextButton>
          )}
        </div>
      </form>
    </Page>
  )
}

/** What's worth knowing before going on. Nothing, for an ordinary address. */
function About({
  r,
  name,
  star,
  to,
  item,
  memo,
}: {
  r: { opened: boolean }
  name?: string
  star?: string
  to: string
  item: boolean
  memo: boolean
}) {
  if (name)
    return (
      <p className="!text-ink">
        This is {name}.{memo && ' It needs a memo.'}
      </p>
    )
  if (star)
    return (
      <p>
        {short(to)}, says {star.split('*')[1]}
      </p>
    )
  if (isContract(to))
    return (
      <p>
        This is an app, not a person.{' '}
        {item ? 'It may not be able to give it back.' : 'Only pay it if it asked you to.'}
      </p>
    )
  return r.opened ? null : <p>Nobody has used this address yet, so check it’s right.</p>
}

const List = ({ name, children }: { name: string; children: ReactNode[] }) =>
  children.length ? (
    <section className="wl-latest !mt-2" aria-label={name}>
      <h2>{name}</h2>
      <ul>{children}</ul>
    </section>
  ) : null

const Someone = ({
  name,
  note,
  mark,
  onPress,
}: {
  name: string
  note: string
  mark?: ReactNode
  onPress: () => void
}) => (
  <li>
    <button type="button" className="wl-row" onClick={onPress}>
      {mark ? <span className="wl-mark">{mark}</span> : <Letter of={name} />}
      <span className="wl-name">
        {name}
        <small>{note}</small>
      </span>
    </button>
  </li>
)

/** It reads like someone they know, and isn't. The one page here that has to be answered. */
function Stop(p: {
  known: string
  knownAs: string
  other: string
  /** The name they were saved under, if it's the name that moved. */
  star?: string
  onKnown: () => void
  onOther: () => void
  onBack: () => void
}) {
  return (
    <Page
      title={p.star ? 'This name leads somewhere new' : 'It only looks familiar'}
      back={p.onBack}
      end={<Net />}
      mark={<AlertCircle size={26} />}
      asks
    >
      <p className="wl-say">{p.star ? `Ask ${p.knownAs} before you pay.` : 'Thieves copy both ends.'}</p>
      {/* Its short form is the other one's too, so it can't tell them apart. */}
      <Compared
        known={p.known}
        knownAs={p.knownAs === short(p.known) ? 'The one you know' : p.knownAs}
        other={p.other}
      />
      <div className="wl-foot">
        <Button onClick={p.onKnown}>{p.star ? 'Use the old one' : 'Use the one I know'}</Button>
        <TextButton onClick={p.onOther}>{p.star ? 'They told me it changed' : 'Pay the new one'}</TextButton>
      </div>
    </Page>
  )
}

export function MemoPage() {
  const { id } = useSaved()
  const d = useDraft(id)
  const [, go] = useLocation()
  const { data: r } = useReceiver(d.to)
  const who = r?.known !== 'unknown' ? r?.known?.name : undefined
  const must = r?.memo || (r?.known !== 'unknown' && r?.known?.memo === 'must')
  const memo = memoIn(d, r?.memoKind)
  const bad = memo === 'bad-memo'
  // Nobody chosen, or an address that already has the number inside.
  const lost = !d.to || isMany(d.to) || isContract(d.to)
  useEffect(() => {
    if (lost) go('/send', { replace: true })
  }, [lost, go])
  const text = sendProblem('bad-memo', '').text
  const digits = /^\d{1,19}$/.test(d.memo.trim())
  const number = memo && !bad && memo.kind === 'id'
  return (
    <Page
      title={d.fixed ? 'Their memo' : must ? 'Add the memo' : 'Did they give you a memo?'}
      back="/send"
      end={<Net />}
    >
      <p className="wl-say">
        {d.fixed
          ? `It came with ${d.star ?? 'the link'}, so it can’t be changed.`
          : must
            ? `${who ?? 'An exchange'} needs it to know the money is yours. It’s on their deposit page.`
            : `Without it, ${who ?? 'an exchange'} may not know the money is yours.`}
      </p>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault()
          if (memo && !bad) go('/send/amount')
        }}
      >
        <label className="wl-field">
          <span className="sr-only">Memo</span>
          <input
            // biome-ignore lint/a11y/noAutofocus: this page asks one thing
            autoFocus={!d.memo}
            className="w-full outline-none placeholder:text-soft"
            placeholder="Memo"
            value={d.memo}
            readOnly={d.fixed}
            aria-invalid={bad}
            onChange={(e) =>
              writeDraft(id, { memo: e.target.value, kind: undefined, said: { ...d.said, noMemo: false } })
            }
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="next"
          />
        </label>
        <div className="wl-under mt-3">
          {bad ? (
            <Wrong>{text}</Wrong>
          ) : (
            digits &&
            !d.fixed && (
              <p className="flex items-center justify-between gap-3">
                As {number ? 'a number' : 'text'}
                <button
                  type="button"
                  className="wl-pill !text-ink"
                  onClick={() => writeDraft(id, { kind: number ? 'text' : 'id' })}
                >
                  Use {number ? 'text' : 'a number'}
                </button>
              </p>
            )
          )}
        </div>
        <div className="wl-foot">
          <Button type="submit" disabled={!memo || bad}>
            {bad ? 'Check the memo' : 'Continue'}
          </Button>
          {!must && !d.fixed && (
            <TextButton
              onClick={() => {
                writeDraft(id, { memo: '', kind: undefined, said: { ...d.said, noMemo: true } })
                go('/send/amount')
              }}
            >
              Send without one
            </TextButton>
          )}
        </div>
      </form>
    </Page>
  )
}

/** The payment as it's written so far, and what's still wrong with it. */
function useWritten(d: Draft) {
  const { owner } = useSaved()
  const { actions } = useWallet()
  const { data: home } = useHome()
  const receiver = useReceiver(d.to)
  const list = home ? holdings(home, actions) : []
  const coin = list.find((h) => h.id === d.coin) ?? list[0]
  const units = parseAmount(d.amount)
  const typed = memoIn(d, receiver.data?.memoKind)
  const memo = typed && typed !== 'bad-memo' ? typed : undefined
  const to = { to: d.to, memo }
  // Whether they can have this coin at all is known before there's an amount, so it's said first.
  const theirs = coin && receiver.data && checkReceiver(receiver.data, coin.id, units || LOTS, to, d.said)
  const mine =
    coin &&
    checkTyped({
      ...{ ...to, amount: d.amount, from: owner, coin },
      xlm: list.find((h) => h.id === 'native')?.free ?? 0n,
    })
  const problem =
    typed === 'bad-memo' ? typed : theirs === 'opens-with-more' ? (mine ?? theirs) : (theirs ?? mine)
  const what: Send | undefined =
    coin && !problem && receiver.data && units !== undefined
      ? {
          ...{ kind: 'send', coin: { id: coin.id, code: coin.code }, amount: units.toString(), to: d.to },
          ...(memo && { memo }),
          ...(!receiver.data.opened && { opens: true }),
        }
      : undefined
  return { receiver, list, coin, units, memo, problem, what }
}

export function AmountPage({ show }: { show: (s: Showing) => void }) {
  const { wallet } = useAroundWallet()
  const { id } = useSaved()
  const { online } = useAround()
  const { money } = useMoney()
  const called = useCalled()
  const d = useDraft(id)
  const { to, amount } = d
  const [, go] = useLocation()
  const { receiver, list, coin, units, memo, problem, what } = useWritten(d)
  const borrows = coin ? keepsFor({ kind: 'send', coin, amount: '0', to, ...(memo && { memo }) }) : 0n
  const says = problem && coin ? sendProblem(problem, coin.code, borrows) : undefined
  const known = receiver.data?.known !== 'unknown' ? receiver.data?.known : undefined
  const name = d.star ?? (called(to) === short(to) ? known?.name : undefined) ?? called(to)

  // The dry run starts while they're still looking at the number, so the review opens ready.
  const key = online && what && [what.coin.id, what.amount, what.to, what.memo?.kind, what.memo?.value].join()
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` says everything about `what`
  useEffect(() => {
    if (!key || !what) return
    const soon = setTimeout(() => void wallet.prepare(what).catch(() => undefined), 400)
    return () => clearTimeout(soon)
  }, [key])
  // Opened without anyone chosen, such as from an old link.
  useEffect(() => {
    if (!isPayable(to)) go('/send', { replace: true })
  }, [to, go])

  const each = coin?.usd !== undefined && Number(coin.amount) > 0 ? coin.usd / Number(coin.amount) : undefined
  /** The answer isn't on this page. */
  const elsewhere =
    says?.field === 'memo'
      ? '/send/memo'
      : problem === 'needs-xlm' && coin?.id !== 'native'
        ? '/receive'
        : problem && ABOUT_WHO.includes(problem)
          ? '/send'
          : undefined
  const next = (e: FormEvent) => {
    e.preventDefault()
    if (what && online) show({ kind: 'review', what })
  }

  return (
    <Page title={`To ${name}`} back="/send" end={<Net />}>
      <form onSubmit={next} className="contents">
        <AmountInput
          value={amount}
          code={coin?.code ?? 'XLM'}
          wrong={says?.field === 'amount'}
          onChange={(t) => writeDraft(id, { amount: t })}
        />
        <div className="wl-under">
          {!online ? (
            <p>You can send when you’re back online.</p>
          ) : says?.text ? (
            <Wrong>{says.text}</Wrong>
          ) : receiver.isError && isPayable(to) ? (
            <Wrong>Couldn’t check this address.</Wrong>
          ) : (
            <p>{each !== undefined && units !== undefined ? money(Number(amount) * each) : ' '}</p>
          )}
        </div>
        {coin ? (
          <From
            coin={coin}
            onPick={list.filter((h) => h.free > 0n).length > 1 ? () => show({ kind: 'pick' }) : undefined}
            onMax={() => {
              // What the one-time address borrows has to be there too.
              const most = coin.id === 'native' ? coin.free - borrows : coin.free
              writeDraft(id, { amount: fromUnits(most > 0n ? most : 0n) })
            }}
          />
        ) : (
          <Ghost name={124} mark="wl-logo" />
        )}
        {!isMany(to) && !isContract(to) && receiver.data?.opened && (
          <button type="button" className="wl-extra" onClick={() => go('/send/memo')}>
            {memo ? `Memo ${memo.value.slice(0, 20)}` : 'Add a memo'}
            <ChevronRight size={16} />
          </button>
        )}
        <div className="wl-foot">
          {receiver.isError && !says && online ? (
            <Button busy={receiver.isFetching} onClick={() => receiver.refetch()}>
              Try again
            </Button>
          ) : elsewhere && online ? (
            <Button onClick={() => go(elsewhere)}>{says?.button}</Button>
          ) : (
            <Button
              type="submit"
              busy={!says && online && !receiver.data && !!coin}
              disabled={!what || !online}
            >
              {!online ? 'You’re offline' : (says?.button ?? 'Review')}
            </Button>
          )}
        </div>
      </form>
    </Page>
  )
}

/** The coin it comes from. It can only be pressed when there's another to pick. */
function From({ coin: h, onPick, onMax }: { coin: Held; onPick?: () => void; onMax: () => void }) {
  const inside = (
    <>
      <Logo id={h.id} code={h.code} />
      <span className="wl-name">
        {h.name}
        {onPick && <ChevronDown size={16} className="ml-1 !inline align-[-2px] text-soft" />}
        <small>
          {exact(h.free)} {h.code} to spend
        </small>
      </span>
    </>
  )
  return (
    <div className="wl-row">
      {onPick ? (
        <button
          type="button"
          className="wl-row min-w-0"
          onClick={onPick}
          aria-label={`${h.name}. Change coin`}
        >
          {inside}
        </button>
      ) : (
        <span className="wl-row min-w-0">{inside}</span>
      )}
      <button type="button" className="wl-pill" onClick={onMax} disabled={h.free === 0n}>
        Max
      </button>
    </div>
  )
}

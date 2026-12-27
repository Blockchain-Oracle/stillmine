/** People they saved, as the phone shows them. The website has a page and a drawer of its own under the same name. */
import { t } from '@lingui/core/macro'
import { accountOf } from '@stillmine/core/address'
import { type Memo, paidTo } from '@stillmine/core/flow'
import { isPaid, isPayable, type Person } from '@stillmine/core/people'
import { NoSuchName } from '@stillmine/core/people/names'
import { meant } from '@stillmine/core/people/typed'
import { activity } from '@stillmine/core/read/activity'
import { short } from '@stillmine/core/words'
import { type FormEvent, Suspense, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../../../../../packages/ui/src/data.tsx'
import { ArrowUp, QrCode } from '../../../../../packages/ui/src/icons.tsx'
import { Button } from '../../../../../packages/ui/src/parts.tsx'
import {
  useAroundWallet,
  useCalled,
  useCamera,
  useHome,
  useNow,
  useSaved,
  useWallet,
} from '../../../../../packages/ui/src/wallet/bindings.tsx'
import { memoIn, withMemo, writeWho } from '../../../../../packages/ui/src/wallet/draft.ts'
import { Title, useBack, useOpen, useTwoBack } from '../../../../../packages/ui/src/wallet/frame.tsx'
import { useHistory } from '../../../../../packages/ui/src/wallet/history.ts'
import { later } from '../../../../../packages/ui/src/wallet/later.tsx'
import { nobody, useReceiver, useStar, useStranger } from '../../../../../packages/ui/src/wallet/pay/payee.ts'
import {
  AsWhat,
  copied,
  Fact,
  Facts,
  Letter,
  memoSaid,
  Tag,
  TextButton,
  Wrong,
} from '../../../../../packages/ui/src/wallet/pieces.tsx'
import { Own, useStands } from '../../../../../packages/ui/src/wallet/protection/own.tsx'
import { Rows } from '../../../../../packages/ui/src/wallet/rows.tsx'
import { Scene } from '../../../../../packages/ui/src/wallet/scene.tsx'

const Scan = later(() => import('../../../../../packages/ui/src/wallet/scan.tsx').then((m) => m.default))

export function PeoplePage() {
  const { people } = useWallet()
  const { network } = useSaved()
  const open = useOpen()
  const back = useBack('/settings')
  const here = people.filter((p) => p.network === network).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Own step="people" onBack={back}>
      <Title className="sc-title">{here.length ? t`People` : t`Nobody saved yet`}</Title>
      {here.length ? (
        <ul className="sc-list">
          {here.map((p) => (
            <li key={p.address}>
              <button type="button" className="sc-row" onClick={() => open(`/people/${p.address}`)}>
                <Letter of={p.name} />
                <span className="sc-what">
                  <b>{p.name}</b>
                  <small>{p.star ?? short(p.address)}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="sc-say">{t`Save someone, and pay them by name.`}</p>
      )}
      <div className="sc-foot">
        <Button quiet={here.length > 0} onClick={() => open('/people/new')}>
          {t`Add someone`}
        </Button>
      </div>
    </Own>
  )
}

/** Whoever it is, by their address. One they haven't saved can be saved here. */
export function PersonPage({ address, edits }: { address: string; edits?: boolean }) {
  const { people } = useWallet()
  const { network } = useSaved()
  const is = people.find((p) => p.network === network && p.address === address)
  // The form stays what it was when it opened. Saving or removing them leaves the page, and shows no other one first.
  const [was] = useState(is)
  return is && was && !edits ? <Known who={is} /> : <Form was={edits ? was : undefined} address={address} />
}

/** How many of the latest payments with them are shown. The rest are in Activity. */
const LATEST = 5

function Known({ who: p }: { who: Person }) {
  const { id, guard } = useSaved()
  const { actions } = useWallet()
  const { pages } = useHistory()
  const stands = useStands()
  const now = useNow(60_000)
  const open = useOpen()
  const back = useBack('/people')
  const [, go] = useLocation()
  /** Many people can share an exchange's address, and only the memo tells them apart. */
  const theirs = (memo?: Memo) => !p.memo || memo?.value === p.memo.value
  const between = activity(
    actions.filter(
      (a) => paidTo(a.what) === p.address && theirs(a.what.kind === 'send' ? a.what.memo : undefined),
    ),
    (pages?.rows ?? []).filter((r) => r.who === p.address && r.kind !== 'app' && theirs(r.memo)),
    { now, guard },
  )
  const latest = [...between.now, ...between.months.flatMap((m) => m.items)].slice(0, LATEST)
  const pay = () => {
    // How much, and of what, was meant for whoever it was written for.
    const clean = { amount: '', coin: 'native', item: undefined }
    // A name is looked up again. An address goes straight to the amount.
    if (p.star) writeWho(id, '', { typed: p.star, ...clean })
    else writeWho(id, p.address, { ...withMemo(p.memo), ...clean })
    go('/send', { state: 'on' })
  }
  return (
    <Scene state={stands} onBack={back} title={p.name} above={p.star ?? ''} says="">
      <Facts>
        <Fact name={t`Address`} whole={p.address} copies>
          {short(p.address)}
        </Fact>
        {p.memo && <Fact name={t`Memo`}>{memoSaid(p.memo)}</Fact>}
      </Facts>
      {/* Only what has been read. That there's nothing isn't said, because it may be further back. */}
      {latest.length > 0 && (
        <section className="sc-between">
          <h2 className="sc-head">{t`Between you`}</h2>
          <Rows items={latest} />
        </section>
      )}
      <div className="sc-foot">
        <div className="sc-two">
          <Button quiet onClick={() => open(`/people/${p.address}/edit`)}>
            {t`Edit`}
          </Button>
          <Button onClick={pay}>
            <ArrowUp size={20} /> {t`Pay`}
          </Button>
        </div>
      </div>
    </Scene>
  )
}

function Form({ was, address }: { was?: Person; address: string }) {
  const { wallet } = useAroundWallet()
  const camera = useCamera()
  useEffect(() => void (camera && Scan.load().catch(() => undefined)), [camera])
  const { network, owner } = useSaved()
  const { people } = useWallet()
  const { data: home } = useHome()
  const { online } = useAround()
  const back = useBack(was ? `/people/${address}` : '/people')
  const twoBack = useTwoBack('/people')
  const isNew = address === 'new'
  // An exchange's own name is a good first guess.
  const guess = home?.history?.names?.[address]?.name ?? ''
  const paid = home?.history?.rows.find((r) => isPaid(r) && r.who === address)
  // The receipt they came from says whose memo it is. Another payment to the same exchange could be somebody else's.
  const came = useHistoryState() as { memo?: Memo | null } | null
  const had = was ? was.memo : came?.memo === undefined ? paid?.memo : (came.memo ?? undefined)
  // What nobody has touched follows what's known, which can come after the page does.
  const [called_, setName] = useState(was?.name)
  const name = called_ ?? guess
  const [to, setTo] = useState(isNew ? '' : address)
  const [noted, setNoted] = useState<{ memo: string; kind?: Memo['kind']; scanned?: boolean }>()
  const { memo, kind } = noted ?? { memo: had?.value ?? '', kind: had?.kind }
  const [left, setLeft] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [doing, setDoing] = useState<'save' | 'remove'>()
  const [stuck, setStuck] = useState(false)
  const said = meant(to)
  const star = useStar(isNew && said.is === 'star' ? said.name : undefined)
  const found = star.data
  const plain = found ? found.address : to.replace(/\s/g, '').toUpperCase()
  const starred = was?.star ?? (said.is === 'star' ? said.name : undefined)
  const has =
    was || doing
      ? undefined
      : people.find(
          (p) =>
            p.network === network &&
            (p.address === plain || (starred && p.star?.toLowerCase() === starred.toLowerCase())),
        )
  // Saved, it would count as someone they know, and paying it would never be stopped again. A thief's address is made
  // to look like a friend's. By chance, that's one in a billion.
  const { known: like } = useStranger({ to: isPayable(plain) ? plain : '', said: {} })
  const called = useCalled()
  const taken =
    !doing &&
    people.some(
      (p) =>
        p.network === network &&
        p.address !== was?.address &&
        p.name.toLowerCase() === name.trim().toLowerCase(),
    )
  // As it was sent before or came with their code. For a memo typed here, the way that exchange gets it from everyone.
  const looked = useReceiver(isPayable(plain) ? plain : '')
  // Their own site says which memo a name like ada*example.com needs, before every payment.
  const typed = starred ? undefined : memoIn({ memo, kind }, looked.data?.memoKind)
  const note = typed === 'bad-memo' ? undefined : typed
  const digits = !!note && /^\d{1,19}$/.test(note.value)
  const silent = !!star.error && !(star.error instanceof NoSuchName)
  // Each is said under the field it's about.
  const noAddress = star.error
    ? star.error instanceof NoSuchName
      ? nobody()
      : t`${to.split('*')[1] ?? ''} didn’t answer.`
    : plain &&
        said.is !== 'star' &&
        (left || !isNew || plain.length >= (said.is === 'other' ? 42 : 56)) &&
        !isPayable(plain)
      ? t`That isn’t a Stellar address.`
      : plain && isPayable(plain) && accountOf(plain) === owner
        ? t`That’s this wallet’s own address.`
        : has
          ? t`You saved this one already, as ${has.name}.`
          : like && !was
            ? called(like) === short(like)
              ? t`This only looks like an address you know.`
              : t`This isn’t ${called(like)}. It only looks like their address.`
            : undefined
  const noName = taken ? t`Someone else has that name.` : undefined
  const noMemo = typed === 'bad-memo' ? t`That memo is too long.` : undefined
  const keep = async (which: 'save' | 'remove', what: () => Promise<void>, then: () => void) => {
    setDoing(which)
    setStuck(false)
    try {
      await what()
      then()
    } catch {
      setStuck(true)
      setDoing(undefined)
    }
  }
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (waits || typed === 'bad-memo') return
    const theirs = starred ? (was?.memo ?? found?.memo) : note
    const more = { ...(theirs && { memo: theirs }), ...(starred && { star: starred }) }
    const person = { network, name: name.trim(), address: plain, at: Date.now(), ...more }
    void keep('save', () => wallet.savePerson(person), back)
  }
  const same =
    !!was &&
    name.trim() === was.name &&
    (!!starred || (note?.value === was.memo?.value && note?.kind === was.memo?.kind))
  /** Something that decides what gets saved is still being looked up. */
  const waits =
    star.isFetching || (online && !was && !home) || (digits && !kind && looked.isLoading) || !!doing
  /** A code can hold a whole request. Only who it pays is saved here. */
  const read = (text: string) => {
    const m = meant(text)
    if (m.is === 'link' && m.link.kind === 'ask') {
      const { to, memo } = m.link.ask
      setTo(to)
      return setNoted({ memo: memo?.value ?? '', kind: memo?.kind, scanned: true })
    }
    setTo(text.trim())
    // What came with one code isn't for the next address.
    if (noted?.scanned) setNoted(undefined)
  }
  if (scanning)
    return (
      <Own step="scan" onBack={() => setScanning(false)}>
        <Suspense>
          <Scan
            onClose={() => setScanning(false)}
            onFound={(text) => {
              setScanning(false)
              read(text)
              // Nobody is still typing it.
              setLeft(true)
            }}
          />
        </Suspense>
      </Own>
    )
  const field = (
    ...[tag, says, value, set, first, most]: [string, string, string, (t: string) => void, boolean?, number?]
  ) => (
    <label className="wl-field">
      <Tag on={!!value}>{tag}</Tag>
      <input
        // biome-ignore lint/a11y/noAutofocus: the first thing this page asks
        autoFocus={first}
        className="w-full outline-none placeholder:text-soft"
        placeholder={says}
        value={value}
        maxLength={most}
        onChange={(e) => set(e.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
    </label>
  )
  const under = (problem?: string) => (
    <div className="sc-under" role="status">
      {problem && <Wrong>{problem}</Wrong>}
    </div>
  )
  const address_ = (
    <div className="wl-field">
      <Tag on={!!to}>{t`Address`}</Tag>
      <span className="wl-grow">
        <span aria-hidden="true">{to || t`Address`}</span>
        <textarea
          rows={1}
          value={to}
          aria-label={t`Address`}
          placeholder={t`Address`}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => read(e.target.value.replace(/\n/g, ''))}
          onBlur={() => setLeft(true)}
          onFocus={() => setLeft(false)}
        />
      </span>
      {!to && (
        <span className="flex gap-2">
          {'clipboard' in navigator && 'readText' in navigator.clipboard && (
            <button
              type="button"
              className="wl-pill"
              onClick={(e) => void copied(e.currentTarget).then((text) => text && read(text))}
            >
              {t`Paste`}
            </button>
          )}
          {camera && (
            <button
              type="button"
              className="wl-pill !px-2.5"
              aria-label={t`Scan a code`}
              onClick={() => setScanning(true)}
            >
              <QrCode size={18} />
            </button>
          )}
        </span>
      )}
    </div>
  )
  return (
    <Own step="form" onBack={back}>
      <form className="contents" onSubmit={save}>
        <Title className="sc-title">{was ? t`Edit ${was.name}` : t`Save someone`}</Title>
        {isNew
          ? address_
          : // Whoever is changed was on the page before this one, with their address.
            !was && (
              <Facts>
                <Fact name={t`Address`} whole={address}>
                  {short(address)}
                </Fact>
              </Facts>
            )}
        {under(noAddress)}
        {field(t`Name`, t`Name`, name, setName, !was && !isNew, 40)}
        {under(noName)}
        {!starred && (
          <>
            {field(t`Memo`, t`Memo, if they need one`, memo, (memo) => setNoted({ memo }))}
            {under(noMemo)}
            {digits && !waits && (
              <div className="sc-under">
                <AsWhat number={note.kind === 'id'} onPick={(kind) => setNoted({ ...noted, memo, kind })} />
              </div>
            )}
          </>
        )}
        <div className="sc-foot">
          {stuck && <Wrong>{t`This device can’t save anything right now.`}</Wrong>}
          {silent ? (
            <Button busy={star.isFetching} onClick={() => void star.refetch()}>
              {t`Try again`}
            </Button>
          ) : (
            <Button
              type="submit"
              busy={waits && doing !== 'remove'}
              disabled={
                !!doing || same || !name.trim() || !isPayable(plain) || !!(noAddress ?? noName ?? noMemo)
              }
            >
              {t`Save`}
            </Button>
          )}
          {was && (
            <TextButton
              busy={doing === 'remove'}
              disabled={!!doing}
              onClick={() => void keep('remove', () => wallet.forgetPerson(was), twoBack)}
            >
              {t`Remove`}
            </TextButton>
          )}
        </div>
      </form>
    </Own>
  )
}

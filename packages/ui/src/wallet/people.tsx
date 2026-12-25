/** People they saved: a name for an address, on this device only. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { accountOf } from '@stillmine/core/address'
import { isPaid, isPayable } from '@stillmine/core/people'
import { NoSuchName } from '@stillmine/core/people/names'
import { meant } from '@stillmine/core/people/typed'
import { memoFrom } from '@stillmine/core/send/check'
import { short } from '@stillmine/core/words'
import { type FormEvent, lazy, Suspense, useState } from 'react'
import { useLocation } from 'wouter'
import { ArrowUp, QrCode } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useHome, useSaved, useWallet } from './bindings.tsx'
import { withMemo, writeWho } from './draft.ts'
import { Page } from './frame.tsx'
import { nobody, useReceiver, useStar } from './pay/payee.ts'
import { copied, Go, Letter, Net, Tag, TextButton, Whole, Wrong } from './pieces.tsx'
import { Own } from './protection/own.tsx'

const Scan = lazy(() => import('./scan.tsx'))

export function PeoplePage() {
  const { people } = useWallet()
  const { network } = useSaved()
  const [, go] = useLocation()
  const here = people.filter((p) => p.network === network).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Page title={t`People`} back="/settings" end={<Net />}>
      {here.length ? (
        <ul className="mt-3">
          {here.map((p) => (
            <Go
              key={p.address}
              to={`/people/${p.address}`}
              mark={<Letter of={p.name} />}
              note={p.star ?? short(p.address)}
            >
              {p.name}
            </Go>
          ))}
        </ul>
      ) : (
        <p className="wl-say">
          <Trans>Save someone, and pay them by name.</Trans>
        </p>
      )}
      <div className="wl-foot">
        <Button quiet={here.length > 0} onClick={() => go('/people/new')}>
          {t`Add someone`}
        </Button>
      </div>
    </Page>
  )
}

export function PersonPage({ address }: { address: string }) {
  const { wallet } = useAroundWallet()
  const { id, network, owner } = useSaved()
  const { people } = useWallet()
  const { data: home } = useHome()
  const [, go] = useLocation()
  const was = people.find((p) => p.network === network && p.address === address)
  const isNew = address === 'new'
  // An exchange's own name is a good first guess.
  const guess = home?.history?.names?.[address]?.name ?? ''
  const paid = home?.history?.rows.find((r) => isPaid(r) && r.who === address)
  const [name, setName] = useState(was?.name ?? guess)
  const [to, setTo] = useState(isNew ? '' : address)
  const had = was?.memo ?? paid?.memo
  const [memo, setMemo] = useState(had?.value ?? '')
  const [sent, setSent] = useState(had?.kind)
  const [left, setLeft] = useState(false)
  const [scanning, setScanning] = useState(false)
  const said = meant(to)
  const star = useStar(isNew && said.is === 'star' ? said.name : undefined)
  const found = star.data
  const plain = found ? found.address : to.replace(/\s/g, '').toUpperCase()
  const taken = people.some(
    (p) =>
      p.network === network &&
      p.address !== was?.address &&
      p.name.toLowerCase() === name.trim().toLowerCase(),
  )
  // As it was sent before or came with their code. For a memo typed here, the way that exchange gets it from everyone.
  const looked = useReceiver(isPayable(plain) ? plain : '')
  const kind = sent ?? looked.data?.memoKind
  const typed = memoFrom(memo, kind === 'hash' ? undefined : kind)
  const problem = star.error
    ? star.error instanceof NoSuchName
      ? nobody()
      : t`${to.split('*')[1] ?? ''} didn’t answer.`
    : plain && said.is !== 'star' && (left || plain.length >= 56) && !isPayable(plain)
      ? t`That isn’t a Stellar address.`
      : plain && isPayable(plain) && accountOf(plain) === owner
        ? t`That’s this wallet’s own address.`
        : taken
          ? t`Someone else has that name.`
          : typed === 'bad-memo'
            ? t`That memo is too long.`
            : undefined
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (typed === 'bad-memo') return
    const name_ = was?.star ?? (found && said.is === 'star' ? said.name : undefined)
    // Their site knows which memo they need. A name saved here is looked up again before every payment.
    const note = typed ?? found?.memo
    const more = { ...(note && { memo: note }), ...(name_ && { star: name_ }) }
    await wallet.savePerson({
      network,
      name: name.trim().slice(0, 40),
      address: plain,
      at: Date.now(),
      ...more,
    })
    window.history.back()
  }
  const same = !!was && name.trim() === was.name && memo.trim() === (was.memo?.value ?? '')
  const pay = () => {
    if (!was) return
    // A name is looked up again. An address goes straight to the amount.
    if (was.star) writeWho(id, '', { typed: was.star })
    else writeWho(id, was.address, withMemo(was.memo))
    go('/send', { state: 'on' })
  }
  /** A code can hold a whole request. Only who it pays is saved here. */
  const read = (text: string) => {
    const m = meant(text)
    if (m.is !== 'link' || m.link.kind !== 'ask') return setTo(text.trim())
    setTo(m.link.ask.to)
    setMemo(m.link.ask.memo?.value ?? '')
    setSent(m.link.ask.memo?.kind)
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
            }}
          />
        </Suspense>
      </Own>
    )
  const field = (tag: string, says: string, value: string, set: (t: string) => void, first?: boolean) => (
    <label className="wl-field">
      <Tag on={!!value}>{tag}</Tag>
      <input
        // biome-ignore lint/a11y/noAutofocus: the first thing this page asks
        autoFocus={first}
        className="w-full outline-none placeholder:text-soft"
        placeholder={says}
        value={value}
        onChange={(e) => set(e.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
    </label>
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
              <Trans>Paste</Trans>
            </button>
          )}
          {'mediaDevices' in navigator && (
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
    <Page title={was ? was.name : t`Save someone`} back={() => window.history.back()} end={<Net />}>
      <form className="contents" onSubmit={save}>
        {field(t`Name`, t`Name`, name, setName, !was)}
        {isNew ? (
          address_
        ) : (
          <p className="mt-4">
            <Whole of={address} />
          </p>
        )}
        {field(t`Memo`, t`Memo, if they need one`, memo, setMemo)}
        <div className="wl-under mt-3">
          <Wrong>{problem}</Wrong>
        </div>
        <div className="wl-foot">
          {same ? (
            <Button onClick={pay}>
              <ArrowUp size={20} /> {t`Pay`}
            </Button>
          ) : (
            <Button
              type="submit"
              busy={star.isFetching}
              disabled={!name.trim() || !isPayable(plain) || !!problem}
            >
              {t`Save`}
            </Button>
          )}
          {was && (
            <TextButton
              onClick={() => void wallet.forgetPerson(was).then(() => go('/people', { replace: true }))}
            >
              {t`Remove`}
            </TextButton>
          )}
        </div>
      </form>
    </Page>
  )
}

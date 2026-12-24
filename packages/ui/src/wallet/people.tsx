/** People they saved: a name for an address, on this device only. */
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
import { writeWho } from './draft.ts'
import { Page } from './frame.tsx'
import { Go, Letter, Net, Tag, TextButton, Whole, Wrong } from './pieces.tsx'
import { useStar } from './send.tsx'

const Scan = lazy(() => import('./scan.tsx'))

export function PeoplePage() {
  const { people } = useWallet()
  const { network } = useSaved()
  const [, go] = useLocation()
  const here = people.filter((p) => p.network === network).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Page title="People" back="/settings" end={<Net />}>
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
        <p className="wl-say">Save someone, and pay them by name.</p>
      )}
      <div className="wl-foot">
        <Button quiet={here.length > 0} onClick={() => go('/people/new')}>
          Add someone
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
  const [memo, setMemo] = useState(was?.memo?.value ?? paid?.memo ?? '')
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
  const kind = was?.memo?.kind === 'id' ? 'id' : undefined
  const typed = memoFrom(memo, kind)
  const problem = star.error
    ? star.error instanceof NoSuchName
      ? 'Nobody has that name.'
      : `${to.split('*')[1]} didn’t answer.`
    : plain && said.is !== 'star' && (left || plain.length >= 56) && !isPayable(plain)
      ? 'That isn’t a Stellar address.'
      : plain && isPayable(plain) && accountOf(plain) === owner
        ? 'That’s this wallet’s own address.'
        : taken
          ? 'Someone else has that name.'
          : typed === 'bad-memo'
            ? 'That memo is too long.'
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
    else writeWho(id, was.address, was.memo && { memo: was.memo.value, kind: was.memo.kind })
    go('/send', { state: 'on' })
  }
  /** A code can hold a whole request. Only who it pays is saved here. */
  const read = (text: string) => {
    const m = meant(text)
    if (m.is !== 'link' || m.link.kind !== 'ask') return setTo(text.trim())
    setTo(m.link.ask.to)
    if (m.link.ask.memo) setMemo(m.link.ask.memo.value)
  }
  if (scanning)
    return (
      <Suspense>
        <Scan
          onClose={() => setScanning(false)}
          onFound={(text) => {
            setScanning(false)
            read(text)
          }}
        />
      </Suspense>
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
      <Tag on={!!to}>Address</Tag>
      <span className="wl-grow">
        <span aria-hidden="true">{to || 'Address'}</span>
        <textarea
          rows={1}
          value={to}
          aria-label="Address"
          placeholder="Address"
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
              onClick={() => void navigator.clipboard.readText().then(read, () => undefined)}
            >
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
  )
  return (
    <Page title={was ? was.name : 'Save someone'} back={() => window.history.back()} end={<Net />}>
      <form className="contents" onSubmit={save}>
        {field('Name', 'Name', name, setName, !was)}
        {isNew ? (
          address_
        ) : (
          <p className="mt-4">
            <Whole of={address} />
          </p>
        )}
        {field('Memo', 'Memo, if they need one', memo, setMemo)}
        <div className="wl-under mt-3">
          <Wrong>{problem}</Wrong>
        </div>
        <div className="wl-foot">
          {same ? (
            <Button onClick={pay}>
              <ArrowUp size={20} /> Pay
            </Button>
          ) : (
            <Button
              type="submit"
              busy={star.isFetching}
              disabled={!name.trim() || !isPayable(plain) || !!problem}
            >
              Save
            </Button>
          )}
          {was && (
            <TextButton
              onClick={() => void wallet.forgetPerson(was).then(() => go('/people', { replace: true }))}
            >
              Remove
            </TextButton>
          )}
        </div>
      </form>
    </Page>
  )
}

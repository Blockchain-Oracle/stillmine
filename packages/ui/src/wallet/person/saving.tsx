/**
 * A name for an address, on this device only. They paste or scan it, whoever it belongs to appears, and the name is
 * written under that face. A memo is asked for only when that address needs one.
 */
import { t } from '@lingui/core/macro'
import { accountOf } from '@stillmine/core/address'
import type { Memo } from '@stillmine/core/flow'
import { isPaid, isPayable } from '@stillmine/core/people'
import { NoSuchName } from '@stillmine/core/people/names'
import { meant } from '@stillmine/core/people/typed'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../../data.tsx'
import { Scan as ScanIcon } from '../../icons/bold.tsx'
import { Close } from '../../icons/bold-more.tsx'
import { Button } from '../../parts.tsx'
import { way } from '../above.ts'
import { useAroundWallet, useCamera, useHome, useSaved, useWallet } from '../bindings.tsx'
import { memoIn } from '../draft.ts'
import { nobody, publicly, useReceiver, useStar, useStranger } from '../pay/payee.ts'
import { AsWhat, TextButton, Wrong } from '../pieces-more.tsx'
import Camera from '../scan.tsx'
import { Ends } from '../send/ends.tsx'
import { Portrait } from '../send/portrait.tsx'
import { Foot } from '../swap/deal.tsx'
import { Alike, useAlikeSays } from './alike.tsx'

/** `address`: `new`, and then it's asked for. */
export function Saving({ address, onClose }: { address: string; onClose: () => void }) {
  const { wallet } = useAroundWallet()
  const camera = useCamera()
  const { network, owner } = useSaved()
  const { people } = useWallet()
  const { data: home } = useHome()
  const { online } = useAround()
  const [, go] = useLocation()
  const field = useRef<HTMLInputElement>(null)
  const isNew = address === 'new'
  // It stays what it was when it opened. Saving or removing them closes it, and shows no other form first.
  const [was] = useState(() => people.find((p) => p.network === network && p.address === address))
  // The receipt they came from says whose memo it is. Another payment to the same exchange could be somebody else's.
  const came = useHistoryState() as { memo?: Memo | null; typed?: string } | null
  // An exchange's own name is a good first guess.
  const guess = home?.history?.names?.[address]?.name ?? ''
  const paid = home?.history?.rows.find((r) => isPaid(r) && r.who === address)
  const had = was ? was.memo : came?.memo === undefined ? paid?.memo : (came.memo ?? undefined)
  // What nobody has touched follows what's known, which can come after this opens.
  const [called, setName] = useState(was?.name)
  const name = called ?? guess
  const [to, setTo] = useState(isNew ? (came?.typed ?? '') : address)
  const [noted, setNoted] = useState<{ memo: string; kind?: Memo['kind']; scanned?: boolean }>()
  const { memo, kind } = noted ?? { memo: had?.value ?? '', kind: had?.kind }
  const [left, setLeft] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [asks, setAsks] = useState(false)
  const [doing, setDoing] = useState<'save' | 'remove'>()
  const [stuck, setStuck] = useState(false)

  const said = meant(to)
  const star = useStar(isNew && said.is === 'star' ? said.name : undefined)
  const found = star.data
  const plain = found ? found.address : to.replace(/\s/g, '').toUpperCase()
  const whole = isPayable(plain)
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
  const { known } = useStranger({ to: whole ? plain : '', said: {} })
  const like = was || doing || has ? undefined : known
  const alike = useAlikeSays(like)
  const mine = whole && accountOf(plain) === owner
  const taken =
    !doing &&
    people.some(
      (p) =>
        p.network === network &&
        p.address !== was?.address &&
        p.name.toLowerCase() === name.trim().toLowerCase(),
    )
  // As it was sent before or came with their code. For a memo typed here, the way that exchange gets it from everyone.
  const looked = useReceiver(whole ? plain : '')
  const needs = !!looked.data && (looked.data.memo || !!publicly(looked.data)?.memo)
  // Their own site says which memo a name like ada*example.com needs, before every payment.
  const typed = starred ? undefined : memoIn({ memo, kind }, looked.data?.memoKind)
  const note = typed === 'bad-memo' ? undefined : typed
  const digits = !!note && /^\d{1,19}$/.test(note.value)
  const silent = !!star.error && !(star.error instanceof NoSuchName)
  const wrong = star.error
    ? silent
      ? t`${to.split('*')[1] ?? ''} didn’t answer.`
      : nobody()
    : !whole &&
        plain &&
        said.is !== 'star' &&
        (left || (said.is === 'part' && said.wrong) || said.is === 'other')
      ? t`That isn’t a Stellar address.`
      : undefined
  /** It's somebody, and they can't be saved. */
  const not = mine
    ? t`That’s this wallet’s own address.`
    : has
      ? t`You saved this one already, as ${has.name}.`
      : undefined
  const under = taken
    ? t`Someone else has that name.`
    : typed === 'bad-memo'
      ? t`That memo is too long.`
      : undefined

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
  /** Whoever opened this from the person, or from a receipt, goes on there. */
  const done = () => (way().under === undefined ? onClose() : window.history.back())
  const same =
    !!was &&
    name.trim() === was.name &&
    (!!starred || (note?.value === was.memo?.value && note?.kind === was.memo?.kind))
  /** Something that decides what gets saved is still being looked up. */
  const waits =
    star.isFetching || (online && !was && !home) || (digits && !kind && looked.isLoading) || !!doing
  const ready = whole && !not && !like && !under && !!name.trim() && !same
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (waits || !ready) return
    const theirs = starred ? (was?.memo ?? found?.memo) : note
    const more = { ...(theirs && { memo: theirs }), ...(starred && { star: starred }) }
    const person = { network, name: name.trim(), address: plain, at: Date.now(), ...more }
    void keep('save', () => wallet.savePerson(person), done)
  }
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
  const other = () => {
    setTo('')
    setLeft(false)
    requestAnimationFrame(() => field.current?.focus())
  }
  useEffect(() => {
    if (matchMedia('(hover: hover)').matches) field.current?.focus()
  }, [])
  const typing = { autoComplete: 'off', autoCorrect: 'off', spellCheck: false }

  if (whole && like)
    return (
      <div className="ck pn">
        <Alike known={like} other={plain} says={alike} />
        <Foot>
          <Button onClick={isNew ? other : done}>{isNew ? t`Use another address` : t`Go back`}</Button>
        </Foot>
      </div>
    )
  return (
    <form className="ck pn" onSubmit={save}>
      {/* Its size is the same without a face, so nothing moves when it comes. */}
      <div className="pn-top pn-frame" data-somebody={whole || undefined}>
        {whole ? (
          <Portrait key={plain} of={plain} name={name.trim() || undefined} size={112} />
        ) : camera ? (
          <button
            type="button"
            className="pn-scan"
            aria-label={t`Scan a code`}
            onClick={() => setScanning(true)}
          >
            <Portrait by={owner} size={112}>
              <span className="pn-nobody">
                <ScanIcon size={34} />
              </span>
            </Portrait>
          </button>
        ) : (
          <Portrait by={owner} size={112}>
            <span className="pn-nobody" />
          </Portrait>
        )}
      </div>
      {whole ? (
        <div className="pn-form" key="named">
          {!not && (
            <input
              // biome-ignore lint/a11y/noAutofocus: the one thing that's asked now
              autoFocus={!was}
              className="pn-name"
              placeholder={t`Name`}
              aria-label={t`Name`}
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              enterKeyHint="done"
              {...typing}
            />
          )}
          <div className="pn-at">
            <span>
              {starred && <b>{starred}</b>}
              <Ends key={plain} of={plain} />
            </span>
            {isNew && (
              <button type="button" className="sh-round" aria-label={t`Use another address`} onClick={other}>
                <Close size={14} />
              </button>
            )}
          </div>
          <div className="pn-says" role="status">
            <Wrong>{not ?? under}</Wrong>
          </div>
          {!not && !starred && (
            <>
              {needs || memo || asks ? (
                <label className="wh-field pn-memo">
                  <span>{t`Memo`}</span>
                  <input
                    // biome-ignore lint/a11y/noAutofocus: they asked for it
                    autoFocus={asks}
                    value={memo}
                    placeholder={needs ? t`They need one` : ''}
                    onChange={(e) => setNoted({ memo: e.target.value })}
                    {...typing}
                  />
                </label>
              ) : (
                <TextButton onClick={() => setAsks(true)}>{t`Add a memo`}</TextButton>
              )}
              {digits && !waits && (
                <div className="pn-as">
                  <AsWhat number={note.kind === 'id'} onPick={(kind) => setNoted({ ...noted, memo, kind })} />
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="pn-form" key="address">
          <div className="wh-field" data-wrong={!!wrong || undefined}>
            <input
              ref={field}
              value={to}
              onChange={(e) => read(e.target.value)}
              onFocus={() => setLeft(false)}
              onBlur={() => setLeft(true)}
              placeholder={t`Address or name`}
              aria-label={t`Address or name`}
              aria-invalid={!!wrong}
              autoCapitalize="none"
              enterKeyHint="next"
              {...typing}
            />
            {to ? (
              <button type="button" className="sh-round" aria-label={t`Clear`} onClick={other}>
                <Close size={16} />
              </button>
            ) : (
              'clipboard' in navigator &&
              'readText' in navigator.clipboard && (
                <button
                  type="button"
                  className="sw-pill"
                  onClick={async () => {
                    const text = await navigator.clipboard.readText().catch(() => '')
                    if (text) read(text)
                    else field.current?.focus()
                  }}
                >
                  {t`Paste`}
                </button>
              )
            )}
          </div>
          <div className="pn-says" role="status">
            {wrong ? (
              <Wrong>{wrong}</Wrong>
            ) : star.isFetching ? (
              t`Looking up the name`
            ) : (
              t`Their address starts with G. A name looks like ada*example.com.`
            )}
          </div>
        </div>
      )}
      <Foot wrong={stuck && t`This device can’t save anything right now.`}>
        {silent ? (
          <Button busy={star.isFetching} onClick={() => void star.refetch()}>
            {t`Try again`}
          </Button>
        ) : has ? (
          <Button onClick={() => go(`/people/${has.address}`, { replace: true, state: way() })}>
            {t`See ${has.name}`}
          </Button>
        ) : (
          <Button type="submit" busy={waits && doing !== 'remove'} disabled={!!doing || !ready}>
            {t`Save`}
          </Button>
        )}
        {was && (
          <div className="pp-more">
            <TextButton
              busy={doing === 'remove'}
              disabled={!!doing}
              onClick={() => void keep('remove', () => wallet.forgetPerson(was), onClose)}
            >
              {t`Remove`}
            </TextButton>
          </div>
        )}
      </Foot>
      {scanning && (
        <Camera
          onClose={() => setScanning(false)}
          onFound={(text) => {
            setScanning(false)
            read(text)
            // Nobody is still typing it.
            setLeft(true)
          }}
        />
      )}
    </form>
  )
}

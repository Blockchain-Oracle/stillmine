/** Everything that keeps this wallet safe, and its way out. One chunk, because all of it needs Stellar's library. */
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { FIX, STANDS } from '@stillmine/core/words'
import { useState } from 'react'
import { Link, Redirect, useParams } from 'wouter'
import { useAround } from '../../data.tsx'
import {
  AlertCircle,
  ArrowRight,
  ChevronRight,
  ClockRewind,
  FaceId,
  Key,
  LinkExternal,
  Lock,
  ShieldTick,
} from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHealth, useHome, useSaved, useWallet } from '../bindings.tsx'
import { deviceKind, thisDevice } from '../device.ts'
import { Page } from '../frame.tsx'
import { ROB } from '../link.ts'
import { usePasskey } from '../outside.tsx'
import { Go, offline, TextButton, Wrong } from '../pieces.tsx'
import { Device, Rest } from '../rest.tsx'
import { ChangingPage, Gone } from './changing.tsx'
import { CoinPage } from './coin.tsx'
import { AddPage, DevicesPage, LostPage } from './devices.tsx'
import { LeavePage } from './leave.tsx'
import { healing, on, trouble } from './says.ts'
import { WordsPage } from './words.tsx'

export default function Protection() {
  const { change } = useWallet()
  const { page } = useParams<{ page?: string }>()
  if (change) return <ChangingPage key={change.at} change={change} />
  switch (page) {
    case undefined:
      return <Hub />
    case 'words':
      return <WordsPage />
    case 'devices':
      return <DevicesPage />
    case 'add':
      return <AddPage />
    case 'lost':
      return <LostPage />
    case 'renewals':
      return <RenewPage />
    case 'coin':
      return <CoinPage />
    case 'leave':
      return <LeavePage />
    default:
      return <Redirect to="/protection" replace />
  }
}

function Hub() {
  const { wallet } = useAroundWallet()
  const saved = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const { data: h, isError, isFetching, refetch } = useHealth()
  const { busy, problem, ask } = usePasskey()
  const wrong = trouble(h)
  const cut = h && !h.keys.includes(saved.key)
  const words = h?.keys.filter((k) => saved.keys?.[k]?.is === 'words').length ?? 0
  // A key nobody named could be backup words, so then they aren't all called devices.
  const named = h?.keys.every((k) => k === saved.key || saved.keys?.[k])
  const devices = h ? h.keys.length - words : 0
  /** Said only while nothing on this page says otherwise. */
  const sure = h ? h.stands === 'fine' || h.stands === 'renews' : !isError

  if (h?.stands === 'left' || cut)
    return (
      <Page
        title={cut ? t`This device was removed` : STANDS.left.title}
        back="/"
        rest={<Rest asks>{cut ? <Device kind={deviceKind(thisDevice())} /> : undefined}</Rest>}
      >
        <p className="wl-say">{cut ? FIX['key-removed'] : `${STANDS.left.fix}.`}</p>
        <div className="wl-foot">
          {cut ? (
            <Gone />
          ) : (
            <Button onClick={() => void wallet.forgetWallet()}>{t`Forget it on this device`}</Button>
          )}
        </div>
      </Page>
    )
  return (
    <Page title={t`Protection`} back="/">
      {home && sure && !home.oldKey && (
        <p className="wl-say">
          <Trans>Quantum-safe. The old key is off for good.</Trans>
        </p>
      )}
      {home?.oldKey && !wrong && (
        <Link href="/bring" className="wl-ask">
          <AlertCircle size={20} />
          <span>
            <Trans>Your old key can still move money</Trans>
            <small>
              <Trans>Get quantum-safe</Trans>
            </small>
          </span>
          <ChevronRight size={20} />
        </Link>
      )}
      {wrong && h && (
        <button
          type="button"
          className="wl-ask"
          disabled={!!busy || !online}
          onClick={() => ask('change', () => wallet.change(healing(h)))}
        >
          <AlertCircle size={20} />
          <span>
            {wrong.title}
            <small>{wrong.fix}</small>
          </span>
          <ChevronRight size={20} />
        </button>
      )}
      <Wrong>{online ? (problem ?? (isError && t`Couldn’t check on Stellar.`)) : offline()}</Wrong>
      {isError && online && (
        <Button className="mt-3 !h-12 !w-auto self-start" busy={isFetching} onClick={() => void refetch()}>
          {t`Try again`}
        </Button>
      )}
      <ul className="mt-3">
        <Go
          to="/protection/words"
          mark={<Key size={22} />}
          note={
            words > 1
              ? t`Old ones still work`
              : { saved: t`Saved`, unknown: t`Not known on this device`, no: t`Not saved yet` }[
                  saved.words ?? 'no'
                ]
          }
        >
          {t`Backup words`}
        </Go>
        <Go
          to="/protection/devices"
          mark={<Lock size={22} />}
          note={
            h
              ? named
                ? plural(devices, { one: '# device', other: '# devices' })
                : plural(devices, { one: '# key', other: '# keys' })
              : ' '
          }
        >
          {t`Devices`}
        </Go>
        <Go
          to="/protection/renewals"
          mark={<ClockRewind size={22} />}
          note={!h ? ' ' : h.stands === 'renews' ? t`Needs you` : t`By itself`}
        >
          {t`Renewals`}
        </Go>
        <li>
          <a href={ROB} target="_blank" rel="noreferrer" className="wl-row">
            <span className="wl-mark">
              <ShieldTick size={22} />
            </span>
            <span className="wl-name">
              <Trans>Test it</Trans>
              <small>
                <Trans>Try an old key</Trans>
              </small>
            </span>
            <LinkExternal size={18} />
          </a>
        </li>
        <Go to="/protection/leave" mark={<ArrowRight size={22} />}>
          {t`Leave Stillmine`}
        </Go>
      </ul>
    </Page>
  )
}

function RenewPage() {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { data: h } = useHealth()
  const { busy, problem, ask, say } = usePasskey()
  const [copy, setCopy] = useState<'making' | 'saved'>()
  // Read once, so the date doesn't move while someone looks at it.
  const [now] = useState(Date.now)
  const soon = h?.ends !== undefined && h.ends - now < 10 * 86_400_000
  /** Renewals are already signed, so a copy of them works without us. */
  const keep = async () => {
    setCopy('making')
    say(undefined)
    try {
      const url = URL.createObjectURL(new Blob([await wallet.renewals()], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'stillmine-renewals.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setCopy('saved')
    } catch {
      setCopy(undefined)
      say(t`Couldn’t get them right now. Try again.`)
    }
  }
  return (
    <Page
      title={soon ? t`Renew it now` : t`Your protection renews itself`}
      back="/protection"
      rest={<Rest asks={soon} ring={soon ? undefined : true} />}
    >
      <p className="wl-say">
        {h?.ends
          ? soon
            ? t`Sending stops on ${on(h.ends)}. Our own renewal didn’t get through.`
            : t`Good until ${on(h.ends)}. We renew it long before, for free.`
          : t`Stellar asks for this every few months. We do it, for free.`}
      </p>
      {copy === 'saved' && (
        <p className="wl-say" role="status">
          <Trans>Copy saved. Save a new one after any change.</Trans>
        </p>
      )}
      <div className="wl-foot">
        <Wrong>{online ? problem : offline()}</Wrong>
        <Button
          quiet={!soon}
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('change', () => wallet.change({ kind: 'renew' }))}
        >
          {t`Renew now`} {!busy && <FaceId size={20} />}
        </Button>
        {copy !== 'saved' && (
          <TextButton disabled={!online || !!busy || copy === 'making'} onClick={keep}>
            {t`Save a copy, in case we’re gone`}
          </TextButton>
        )}
      </div>
    </Page>
  )
}

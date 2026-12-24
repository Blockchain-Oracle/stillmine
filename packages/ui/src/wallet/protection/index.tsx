/** Everything that keeps this wallet safe, and its way out. One chunk, because all of it needs Stellar's library. */
import { FIX, STANDS } from '@stillmine/core/words'
import { type ReactNode, useState } from 'react'
import { Link, Redirect, useLocation, useParams } from 'wouter'
import { useAround } from '../../data.tsx'
import { AlertCircle, ArrowRight, ChevronRight, ClockRewind, Key, Lock, ShieldTick } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHealth, useHome, useSaved, useWallet } from '../bindings.tsx'
import { Page } from '../frame.tsx'
import { ROB } from '../link.ts'
import { usePasskey } from '../outside.tsx'
import { OFFLINE, TextButton, Wrong } from '../pieces.tsx'
import { ChangingPage } from './changing.tsx'
import { CoinPage } from './coin.tsx'
import { AddPage, DevicesPage, LostPage } from './devices.tsx'
import { LeavePage } from './leave.tsx'
import { healing, many, on, trouble } from './says.ts'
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

const Go = ({
  to,
  mark,
  note,
  children,
}: {
  to: string
  mark: ReactNode
  note?: ReactNode
  children: string
}) => (
  <li>
    <Link href={to} className="wl-row">
      <span className="wl-mark">{mark}</span>
      <span className="wl-name">
        {children}
        {note !== undefined && <small>{note}</small>}
      </span>
      <ChevronRight size={20} />
    </Link>
  </li>
)

function Hub() {
  const { wallet } = useAroundWallet()
  const saved = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const { data: h, isError } = useHealth()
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
        title={cut ? 'This device was removed' : STANDS.left.title}
        back="/"
        mark={<AlertCircle size={26} />}
        asks
      >
        <p className="wl-say">{cut ? FIX['key-removed'] : `${STANDS.left.fix}.`}</p>
        <div className="wl-foot">
          <Button onClick={() => void wallet.forgetWallet()}>Forget it on this device</Button>
        </div>
      </Page>
    )
  return (
    <Page title="Protection" back="/">
      {home && sure && !home.oldKey && <p className="wl-say">Quantum-safe. The old key is off for good.</p>}
      {home?.oldKey && !wrong && (
        <Link href="/bring" className="wl-ask">
          <AlertCircle size={20} />
          <span>
            Your old key can still move money
            <small>Get quantum-safe</small>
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
      <Wrong>{online ? (problem ?? (isError && 'Couldn’t check on Stellar.')) : OFFLINE}</Wrong>
      <ul className="mt-3">
        <Go
          to="/protection/words"
          mark={<Key size={22} />}
          note={
            words > 1
              ? 'Old ones still work'
              : { saved: 'Saved', unknown: 'Not known on this device', no: 'Not saved yet' }[
                  saved.words ?? 'no'
                ]
          }
        >
          Backup words
        </Go>
        <Go
          to="/protection/devices"
          mark={<Lock size={22} />}
          note={h ? many(devices, named ? 'device' : 'key') : ' '}
        >
          Devices
        </Go>
        <Go
          to="/protection/renewals"
          mark={<ClockRewind size={22} />}
          note={!h ? ' ' : h.stands === 'renews' ? 'Needs you' : 'By itself'}
        >
          Renewals
        </Go>
        <li>
          <a href={ROB} target="_blank" rel="noreferrer" className="wl-row">
            <span className="wl-mark">
              <ShieldTick size={22} />
            </span>
            <span className="wl-name">
              Test it
              <small>Try an old key</small>
            </span>
            <ChevronRight size={20} />
          </a>
        </li>
        <Go to="/protection/leave" mark={<ArrowRight size={22} />}>
          Leave Stillmine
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
  const [, go] = useLocation()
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
      say('Couldn’t get them right now. Try again.')
    }
  }
  return (
    <Page
      title={soon ? 'Renew it now' : 'It renews by itself'}
      back="/protection"
      mark={<ClockRewind size={26} />}
      asks={soon}
    >
      <p className="wl-say">
        {h?.ends
          ? soon
            ? `This wallet can only send until ${on(h.ends)}. Our own renewal didn’t get through.`
            : `It can send until ${on(h.ends)}. We renew long before that, for free.`
          : 'Stellar lets a wallet like this send for a few months at a time. We renew it, for free.'}
      </p>
      {copy === 'saved' && (
        <p className="wl-say" role="status">
          Copy saved. After any change to your wallet, save a new one.
        </p>
      )}
      <div className="wl-foot">
        <Wrong>{online ? problem : OFFLINE}</Wrong>
        <Button
          quiet={!soon}
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('change', () => wallet.change({ kind: 'renew' }))}
        >
          Renew now
        </Button>
        {!soon && <Button onClick={() => go('/protection')}>Done</Button>}
        {copy !== 'saved' && (
          <TextButton disabled={!online || !!busy || copy === 'making'} onClick={keep}>
            Save a copy, in case we’re gone
          </TextButton>
        )}
      </div>
    </Page>
  )
}

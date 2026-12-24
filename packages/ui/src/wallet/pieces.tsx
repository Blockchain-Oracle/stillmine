/** Small parts the wallet's screens share. */
import { TIME, USDC } from '@stillmine/core/config'
import { DECIMALS, showUnits } from '@stillmine/core/money'
import { called } from '@stillmine/core/words'
import { type ReactNode, useEffect, useState } from 'react'
import { AlertCircle, Check, CheckCircle } from '../icons.tsx'
import usdc from '../logos/usdc.svg'
import xlm from '../logos/xlm.svg'
import { Button, Spinner } from '../parts.tsx'
import { useWaited } from './bindings.tsx'

const DOLLARS: string[] = Object.values(USDC)

/** Real logos for the coins we know. Anything else shows its first letter, so a copied name never gets the real picture. */
export function Logo({ id, code, big }: { id: string; code: string; big?: boolean }) {
  const size = big ? 'wl-big' : ''
  if (id === 'native')
    return (
      <span className={`wl-logo wl-xlm ${size}`}>
        <img src={xlm} alt="" />
      </span>
    )
  if (DOLLARS.includes(id))
    return (
      <span className={`wl-logo ${size}`}>
        <img src={usdc} alt="" />
      </span>
    )
  return (
    <span className={`wl-logo wl-letter ${size}`} aria-hidden="true">
      {code.slice(0, 1)}
    </span>
  )
}

/** Whole cents, always down, so no screen shows more than there is. The crumb undoes what binary loses. */
export const cents = (usd: number) => Math.floor(usd * 100 + 1e-6) / 100
export const dollars = (usd: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents(usd))

/** Enough to recognise it, rounded down so it never shows more than there is. The receipt has every digit. */
export const places = (n: number) => (n >= 1e9 ? 1 : n >= 1e4 ? 0 : n > 0 && n < 0.01 ? DECIMALS : 2)
export const brief = (amount: string) => {
  const n = Number(amount)
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: places(n),
    roundingMode: 'trunc',
    ...(n >= 1e9 && { notation: 'compact' }),
  }).format(n)
}
/** Every digit. For anything about to be signed, or already done. */
export const exact = (units: bigint | string) => showUnits(units, 'en-US')

/** In fours, so two addresses can really be compared. Copying it by hand gives the plain address. */
export const Whole = ({ of }: { of: string }) => (
  <span
    className="wl-whole"
    onCopy={(e) => {
      e.preventDefault()
      e.clipboardData.setData('text/plain', of)
    }}
  >
    <span aria-hidden="true">{of.match(/.{1,4}/g)?.join(' ')}</span>
    <span className="sr-only select-none">{of}</span>
  </span>
)

export const Facts = ({ children }: { children: ReactNode }) => <dl className="wl-facts">{children}</dl>
/** `whole` shows an address in full underneath. */
export const Fact = ({ name, whole, children }: { name: string; whole?: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
    {whole && (
      <dd className="wl-under-it">
        <Whole of={whole} />
      </dd>
    )}
  </div>
)

export type StepIs = 'done' | 'now' | 'later' | 'stopped'
const SAYS: Record<StepIs, string> = { done: 'Done', now: 'Happening now', later: 'Next', stopped: 'Stopped' }
export const Step = ({ is, children }: { is: StepIs; children: string }) => (
  <li data-is={is}>
    <span>
      {is === 'done' ? (
        <Check size={22} />
      ) : is === 'now' ? (
        <Spinner />
      ) : is === 'stopped' ? (
        <AlertCircle size={22} />
      ) : (
        <span className="wl-dot" />
      )}
    </span>
    {children}
    <span className="sr-only">{SAYS[is]}</span>
  </li>
)

export const OFFLINE = 'You’re offline. Try again when you’re back.'

/** For something that went wrong, right where it did. Read out at once. */
export const Wrong = ({ children }: { children?: ReactNode }) =>
  children ? (
    <p role="alert" className="wl-wrong">
      <AlertCircle size={18} />
      <span>{children}</span>
    </p>
  ) : null

/** Under a button that waits for Stellar, once that takes longer than it should. */
export const Slow = ({ busy, children }: { busy: boolean; children: ReactNode }) =>
  busy ? <Late>{children}</Late> : null
const Late = ({ children }: { children: ReactNode }) =>
  useWaited(TIME.slow) ? (
    <p role="status" className="wl-say">
      Taking longer than usual. {children}
    </p>
  ) : null

export const TextButton = ({
  children,
  onClick,
  busy,
  disabled,
}: {
  children: ReactNode
  onClick: () => void
  busy?: boolean
  disabled?: boolean
}) => (
  <button type="button" onClick={onClick} disabled={disabled || busy} aria-busy={busy} className="wl-text">
    {busy && <Spinner />}
    {children}
  </button>
)

/** `half`: it shares its line with another button. */
export function CopyButton({
  text,
  half,
  what = 'address',
}: {
  text: string
  half?: boolean
  what?: string
}) {
  const [copied, setCopied] = useState(0)
  const [refused, setRefused] = useState(false)
  useEffect(() => {
    if (!copied) return
    const id = setTimeout(() => setCopied(0), 2_000)
    return () => clearTimeout(id)
  }, [copied])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setRefused(false)
      setCopied(Date.now())
    } catch {
      setRefused(true)
    }
  }
  return (
    <>
      <Wrong>{refused && 'Couldn’t copy. Select it instead.'}</Wrong>
      <Button onClick={copy}>
        {!!copied && <CheckCircle size={20} />}
        <span aria-live="polite">{copied ? 'Copied' : half ? 'Copy' : `Copy ${what}`}</span>
      </Button>
    </>
  )
}

/** Nothing saved and nothing read. Never drawn as an empty wallet. */
export const Unread = ({
  online,
  busy,
  onAgain,
}: {
  online: boolean
  busy: boolean
  onAgain: () => void
}) => (
  <div className="wl-broken">
    <h2>{online ? 'Couldn’t reach Stellar' : 'You’re offline'}</h2>
    <p>
      <span>Your money is fine.</span>{' '}
      <span>{online ? 'We just couldn’t read it.' : 'It shows by itself when you’re back online.'}</span>
    </p>
    {online && (
      <Button className="mt-4 !h-12 !w-auto" busy={busy} onClick={onAgain}>
        Try again
      </Button>
    )}
  </div>
)

/** Holds the place of a row that's still loading. */
export const Ghost = ({
  name,
  mark,
  plain,
}: {
  name: number
  mark: 'wl-logo' | 'wl-mark'
  /** A row with nothing at its end. */
  plain?: boolean
}) => (
  <span className="wl-row" aria-hidden="true">
    <span className={mark}>
      <span className="ghost wl-round" />
    </span>
    <span className="wl-ghosts">
      <span className="ghost" style={{ width: name, height: 16 }} />
      {name > 100 && <span className="ghost" style={{ width: 88, height: 12 }} />}
    </span>
    {!plain && (
      <span className="wl-ghosts wl-end">
        <span className="ghost" style={{ width: 72, height: 16 }} />
        {mark === 'wl-logo' && <span className="ghost" style={{ width: 56, height: 12 }} />}
      </span>
    )}
  </span>
)

/** Money from one address, or from several at once. */
export const fromWhom = (a: { hashes: string[]; from: string }) =>
  a.hashes.length > 1 ? `${a.hashes.length} payments` : called(a.from)

/** Small pieces that only the pages behind Home draw. Kept apart so that Home opens faster. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS, type NetworkId, TIME } from '@stillmine/core/config'
import type { Item, Memo } from '@stillmine/core/flow'
import { compared } from '@stillmine/core/people'
import { locale, percent } from '@stillmine/core/say'
import { type ReactNode, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowDown,
  Check,
  CheckCircle,
  ChevronRight,
  Copy,
  type Icon,
  LinkExternal,
} from '../icons.tsx'
import { Button, Spinner } from '../parts.tsx'
import { useAroundWallet, useSaved, useWaited } from './bindings.tsx'
import { itemName, type StepIs } from './pieces.tsx'

/** What they copied. With nothing there, or no leave to look, the field is theirs to type in: a press is never met with silence. */
export const copied = async (at: HTMLElement) => {
  const text = await navigator.clipboard.readText().catch(() => '')
  if (!text) at.closest('.wl-field')?.querySelector('textarea')?.focus()
  return text
}

/** A collectible's picture, through our server, so whoever hosts it never learns who looked. */
export function Thumb({
  item: i,
  big,
}: {
  /** `picture`: our server knows whether there is one. A receipt doesn't, so it asks. */
  item: Pick<Item, 'collection' | 'id' | 'name' | 'number'> & { picture?: boolean }
  big?: boolean
}) {
  const { server } = useAroundWallet()
  const { network } = useSaved()
  const [failed, setFailed] = useState(i.picture === false)
  return (
    <span className={`wl-thumb ${big ? 'wl-big' : ''}`}>
      {failed ? (
        <span aria-hidden="true">{itemName(i)}</span>
      ) : (
        <img src={server.picture(network, i)} alt="" loading="lazy" onError={() => setFailed(true)} />
      )}
    </span>
  )
}
export const onlyDate = (at: number) => new Date(at).toLocaleDateString(locale(), { dateStyle: 'medium' })
/** Its public record, which anyone can read. */
export const recordOf = (network: NetworkId, hash: string) => `${NETWORKS[network].explorer}/tx/${hash}`
export const OnRecord = ({ network, hash }: { network: NetworkId; hash: string }) => (
  <a
    href={recordOf(network, hash)}
    target="_blank"
    rel="noreferrer"
    className="wl-text grid place-items-center"
  >
    <Trans>See the public record</Trans>
  </a>
)
/** A row in a list that opens a page of somebody else's. */
export const Outside = ({
  href,
  Mark,
  name,
  children,
}: {
  href: string
  Mark?: Icon
  name: string
  children?: string
}) => (
  <li>
    <a href={href} target="_blank" rel="noreferrer" className="sc-row">
      {Mark && (
        <span className="sc-mark">
          <Mark size={20} />
        </span>
      )}
      <span className="sc-what">
        <b>{name}</b>
        {children && <small>{children}</small>}
      </span>
      <LinkExternal size={18} className="flex-none text-soft" />
    </a>
  </li>
)
/** What everyone can read about an address, its own key's weight included. */
export const addressOf = (network: NetworkId, of: string) =>
  `${NETWORKS[network].explorer}/${of.startsWith('C') ? 'contract' : 'account'}/${of}`
/** Stellar's own words for what went wrong, for whoever wants them. */
export const Details = ({ children }: { children: string }) => (
  <details className="wl-more">
    <summary>
      <ChevronRight size={16} />
      <Trans>See details</Trans>
    </summary>
    <p dir="ltr">{children}</p>
  </details>
)

/** "Up 2.4%", or that it hardly moved. */
export const changed = (by: number) =>
  Math.abs(by) < 5e-4 ? t`No change` : by < 0 ? t`Down ${percent(-by)}` : t`Up ${percent(by)}`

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

/** Two addresses in the same groups of four. What differs stands out, because the ends are made to match. */
export function Compared({ known, knownAs, other }: { known: string; knownAs: string; other: string }) {
  const groups = compared(known, other)
  const line = (name: string, whole: string, side: 'a' | 'b') => (
    <div>
      <dt>{name}</dt>
      <dd>
        <span aria-hidden="true">
          {groups.map((g, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: an address never changes places
            <span key={i} data-other={!g.same || undefined}>
              {g[side]}
            </span>
          ))}
        </span>
        <span className="sr-only">{whole}</span>
      </dd>
    </div>
  )
  return (
    <dl className="wl-compared">
      {line(knownAs, known, 'a')}
      {line(t`The new one`, other, 'b')}
    </dl>
  )
}

export const Facts = ({ children }: { children: ReactNode }) => <dl className="wl-facts">{children}</dl>
/** `whole` shows an address in full underneath. */
export const Fact = ({
  name,
  whole,
  copies,
  children,
}: {
  name: string
  whole?: string
  /** With a button that copies it. */
  copies?: boolean
  children: ReactNode
}) => (
  <div>
    <dt>{name}</dt>
    <dd>
      {children}
      {copies && whole && <CopyMark text={whole} />}
    </dd>
    {whole && (
      <dd className="wl-under-it">
        <Whole of={whole} />
      </dd>
    )}
  </div>
)

function CopyMark({ text }: { text: string }) {
  const { copy, is } = useCopy()
  return (
    <button
      type="button"
      className="wl-copy"
      aria-label={t`Copy the address`}
      onClick={() => void copy(text)}
    >
      {is === 'copied' ? <Check size={16} /> : <Copy size={16} />}
      <span className="sr-only" role="status">
        {is === 'copied' ? t`Copied` : is === 'refused' ? t`Couldn’t copy` : ''}
      </span>
    </button>
  )
}

/** Where a fact comes, once it's known. */
export const Soon = ({ label }: { label: string }) => (
  <span
    role="status"
    aria-label={label}
    className="ghost ms-auto"
    style={{ width: 120, height: 16, marginTop: 4 }}
  />
)
const SAYS: Record<StepIs, string> = {
  get done() {
    return t`Done`
  },
  get now() {
    return t`Happening now`
  },
  get later() {
    return t`Next`
  },
  get stopped() {
    return t`Stopped`
  },
}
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

export const offline = () => t`You’re offline. Try again when you’re back.`

/** A memo made of bytes is long, and nobody reads the middle. */
export const memoSaid = (m: Memo) =>
  m.kind === 'hash' ? `${m.value.slice(0, 8)}…${m.value.slice(-8)}` : m.value

/** For something that went wrong, right where it did. Read out at once. */
export const Wrong = ({ children }: { children?: ReactNode }) =>
  children ? (
    <p role="alert" className="wl-wrong">
      <AlertCircle size={18} />
      <span>{children}</span>
    </p>
  ) : null

/** A memo of digits travels as a number or as text, and an exchange may only read one of the two. */
export const AsWhat = ({ number, onPick }: { number: boolean; onPick: (as: 'id' | 'text') => void }) => (
  <p className="flex items-center justify-between gap-3">
    {number ? t`As a number` : t`As text`}
    <button type="button" className="wl-pill !text-ink" onClick={() => onPick(number ? 'text' : 'id')}>
      {number ? t`Use text` : t`Use a number`}
    </button>
  </p>
)

/** Under a button that waits for Stellar, once that takes longer than it should. */
export const Slow = ({ busy, children }: { busy: boolean; children: ReactNode }) =>
  busy ? <Late>{children}</Late> : null
const Late = ({ children }: { children: ReactNode }) =>
  useWaited(TIME.slow) ? (
    <p role="status" className="wl-say">
      <Trans>Taking longer than usual. {children}</Trans>
    </p>
  ) : null

/** In place of the last button, until the whole page has been in sight. */
export const SeeRest = ({ onClick }: { onClick: () => void }) => (
  <Button onClick={onClick}>
    {t`See the rest`} <ArrowDown size={20} />
  </Button>
)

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
  link,
  quiet,
  onRefused,
}: {
  text: string
  half?: boolean
  /** It has to be somewhere they can select it. */
  onRefused?: () => void
  /** It's a link, and not their address. */
  link?: boolean
  /** Nobody asked for this page, so its button isn't the one to press. */
  quiet?: boolean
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
      onRefused?.()
    }
  }
  return (
    <>
      <Wrong>
        {refused && (link ? t`Couldn’t copy. Take it from here.` : t`Couldn’t copy. Select it instead.`)}
      </Wrong>
      {refused && link && (
        <label className="wl-field !mt-0">
          <span className="sr-only">
            <Trans>Link</Trans>
          </span>
          <input
            className="w-full outline-none"
            readOnly
            value={text}
            dir="ltr"
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      <Button quiet={quiet} onClick={copy}>
        {!!copied && <CheckCircle size={20} />}
        <span aria-live="polite">
          {copied ? t`Copied` : half ? t`Copy` : link ? t`Copy link` : t`Copy address`}
        </span>
      </Button>
    </>
  )
}

/** Said beside anything a stranger sent. */
export const unasked = () => t`You didn’t ask for this one. Don’t follow what it says.`

/** A field's name. It's the placeholder until something is typed, and then it stays beside it. */
export const Tag = ({ children, on }: { children: string; on: boolean }) => (
  <span className={on ? 'wl-tag' : 'sr-only'}>{children}</span>
)

/** Copies, and says so for a moment. */
export function useCopy() {
  const [is, setIs] = useState<'copied' | 'refused'>()
  useEffect(() => {
    if (!is) return
    const id = setTimeout(() => setIs(undefined), 2_000)
    return () => clearTimeout(id)
  }, [is])
  return {
    is,
    copy: (text: string) =>
      navigator.clipboard.writeText(text).then(
        () => setIs('copied'),
        () => setIs('refused'),
      ),
  }
}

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

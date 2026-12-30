/** Small parts the wallet's screens share. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { BLEND_DOLLAR, NETWORKS, type NetworkId, TIME, USDC } from '@stillmine/core/config'
import type { Item, Memo, What } from '@stillmine/core/flow'
import { DECIMALS, fromUnits, showUnits } from '@stillmine/core/money'
import { compared } from '@stillmine/core/people'
import type { Arrival } from '@stillmine/core/read/arrivals'
import type { Held, Pooled } from '@stillmine/core/read/holdings'
import { locale, ltr, percent } from '@stillmine/core/say'
import { placeName } from '@stillmine/core/words'
import { type ReactNode, useEffect, useState } from 'react'
import { Link } from 'wouter'
import { Down, Grown } from '../icons/bold.tsx'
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
import usdc from '../logos/usdc.svg'
import xlm from '../logos/xlm.svg'
import { Button, Spinner } from '../parts.tsx'
import {
  type Called,
  useAroundWallet,
  useHide,
  useMoney,
  usePicture,
  useSaved,
  useWaited,
  useWallet,
} from './bindings.tsx'
import { DID } from './earn/words.ts'
import { initial, Minted } from './face.tsx'

/** Circle's, and the one the pool hands out on Testnet in its place. */
const DOLLARS: string[] = [...Object.values(USDC), BLEND_DOLLAR]

/** Real logos for coins on the public lists. Anything else shows its first letter, so a copied name never gets the real picture. */
/** Whether it has a logo of its own, and not only the one we draw for it. */
export const useHasLogo = (id: string) => {
  const picture = usePicture(id)
  return id === 'native' || DOLLARS.includes(id) || !!picture
}
export function Logo({ id, code, big }: { id: string; code: string; big?: boolean }) {
  const size = big ? 'wl-big' : ''
  const picture = usePicture(id)
  const [failed, setFailed] = useState<string>()
  const [there, setThere] = useState<string>()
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
  if (picture && failed !== picture)
    return (
      // Its letter, until the picture is there.
      <span className={`wl-logo ${there === picture ? '' : 'wl-letter wl-comes'} ${size}`}>
        {there !== picture && <span aria-hidden="true">{initial(code)}</span>}
        <img
          ref={(i) => {
            if (i?.complete && i.naturalWidth) setThere(picture)
          }}
          src={picture}
          alt=""
          loading="lazy"
          onLoad={() => setThere(picture)}
          onError={() => setFailed(picture)}
        />
      </span>
    )
  return <Minted {...{ id, code }} big={big} />
}
/** What they copied. With nothing there, or no leave to look, the field is theirs to type in: a press is never met with silence. */
export const copied = async (at: HTMLElement) => {
  const text = await navigator.clipboard.readText().catch(() => '')
  if (!text) at.closest('.wl-field')?.querySelector('textarea')?.focus()
  return text
}

export const Letter = ({ of, big }: { of: string; big?: boolean }) => (
  <span className={`wl-logo wl-letter ${big ? 'wl-big' : ''}`} aria-hidden="true">
    {initial(of)}
  </span>
)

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
/** Anyone can name one anything, so it's cut where a real name would have ended. */
export const itemName = (i: Pick<Item, 'name' | 'number'>) => (i.name?.trim() || `#${i.number}`).slice(0, 60)
/** What leaves, in words: "5 XLM", or a collectible's name. */
export const sum = (w: What) => {
  if (w.kind === 'give') return itemName(w.item)
  const amount = exact(w.amount)
  // Kept on one line, unless it's so long that a small phone has to break it somewhere.
  return ltr(`${amount}${amount.length > 12 ? ' ' : '\u00a0'}${w.coin.code}`)
}

/** Enough to recognise it, rounded down so it never shows more than there is. The receipt has every digit. */
export const places = (n: number) => (n >= 1e9 ? 1 : n >= 1e4 ? 0 : n > 0 && n < 0.01 ? DECIMALS : 2)
export const brief = (amount: string) => {
  const n = Number(amount)
  return new Intl.NumberFormat(locale(), {
    maximumFractionDigits: places(n),
    roundingMode: 'trunc',
    ...(n >= 1e9 && { notation: 'compact' }),
  }).format(n)
}
/** Every digit. For anything about to be signed, or already done. */
export const exact = (units: bigint | string) => showUnits(units, locale())

export const fullDate = (at: number) =>
  new Date(at).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' })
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

/** A coin with a small mark in its corner, for what was done with it. `children`: its logo, when it isn't one of theirs. */
export const Badged = ({ id, Icon, children }: { id?: string; Icon: Icon; children?: ReactNode }) => (
  <span className="wl-badged">
    {children ?? (id && <Logo id={id} code={codeOf(id)} />)}
    <i>
      <Icon size={12} />
    </i>
  </span>
)

/** Whoever it went to or came from, with the logo of the coin it was. */
export const Paid = ({ in: id, children }: { in: string | undefined; children: ReactNode }) => (
  <span className="wl-paid">
    {children}
    {id && <Logo id={id} code={codeOf(id)} />}
  </span>
)

/** What it gained or lost, on a bit of paper of its own: green and red can't be read on every coin's colour. */
export const Change = ({ by, children }: { by: number; children: ReactNode }) => (
  <b className="wl-change" data-tone={by > 0 ? 'in' : 'out'}>
    {children}
  </b>
)

/** "+2.4%", in the colour of money that came or went. Nothing, when it hardly moved. */
export const Moved = ({ by }: { by: number | undefined }) =>
  by === undefined || Math.abs(by) < 5e-4 ? null : (
    <small data-tone={by > 0 ? 'in' : 'out'}>{ltr(`${by > 0 ? '+' : '−'}${percent(Math.abs(by))}`)}</small>
  )

/**
 * What a line about one coin says, wherever coins are listed. `day`: on Home, with what its price did today. What's on
 * its way has a line of its own there. `lends`: what it would bring in a year if it were lent.
 */
export function CoinLine({ of: h, day, lends = 0 }: { of: Held; day?: boolean; lends?: number | undefined }) {
  const { money } = useMoney()
  const hide = useHide()
  return (
    <>
      <Logo id={h.id} code={h.code} />
      <span className="sc-what">
        <b>{h.name}</b>
        <small>
          {h.going > 0n && !day
            ? t`Sending ${ltr(`${brief(fromUnits(h.going))} ${h.code}`)}`
            : ltr(`${hide(brief(h.amount))} ${h.code}`)}
        </small>
      </span>
      <span className="wl-worth">
        <b>{h.usd === undefined ? '—' : hide(money(h.usd))}</b>
        {day &&
          (Math.abs(h.day ?? 0) < STANDS && lends >= WORTH_IT && h.free > 0n ? (
            <small data-tone="quiet">{t`${percent(lends)} if lent`}</small>
          ) : (
            <Moved by={h.day} />
          ))}
      </span>
    </>
  )
}
/** A price that moves less than this stands still. A rate under the other one isn't worth a word. */
const [STANDS, WORTH_IT] = [5e-4, 0.005]

/** Money of theirs that's in the pool, or that they owe it. It's in the number on top, so it's in the list. */
export function PoolLine({ of: p, day }: { of: Pooled; day?: number | undefined }) {
  const { money } = useMoney()
  const hide = useHide()
  return (
    <>
      <Badged id={p.id} Icon={p.as === 'owed' ? Down : Grown} />
      <span className="sc-what">
        <b>{p.as === 'lent' ? DID.lend : p.as === 'down' ? DID['put-down'] : DID.borrow}</b>
        <small>{ltr(`${hide(brief(fromUnits(p.units)))} ${p.code}`)}</small>
      </span>
      <span className="wl-worth">
        <b>{p.usd === undefined ? '—' : ltr(`${p.usd < 0 ? '−' : ''}${hide(money(Math.abs(p.usd)))}`)}</b>
        <Moved by={p.as === 'owed' ? undefined : day} />
      </span>
    </>
  )
}

/** Lines on their way, as tall as the ones that come. `of`: how wide each name is. */
export const Waiting = ({ label, of }: { label: string; of: number[] }) => (
  <ul role="status" aria-label={label}>
    {of.map((width) => (
      <li key={width} className="sc-row">
        <span className="ghost sc-logo" />
        <span className="ghost" style={{ width, height: 16 }} />
      </li>
    ))}
  </ul>
)

/** What a coin is called, from its whole name. */
export const codeOf = (coin?: string) => (!coin || coin === 'native' ? 'XLM' : (coin.split(':')[0] ?? coin))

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
export type StepIs = 'done' | 'now' | 'later' | 'stopped'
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

/** One part of a page couldn't be read. A whole page has the small black button instead. */
export const Again = ({
  onClick,
  busy,
  children,
}: {
  onClick: () => void
  busy?: boolean
  children: string
}) => (
  <button type="button" className="wl-extra" disabled={busy} onClick={onClick}>
    <span>
      {children} <u>{t`Try again`}</u>
    </span>
  </button>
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

/** Nothing saved and nothing read. Never drawn as an empty wallet. */
export const Unread = ({
  online,
  busy,
  onAgain,
}: {
  online: boolean
  busy: boolean
  onAgain: () => void
}) => {
  const { network } = useSaved()
  const { prefs } = useWallet()
  const own = online && !!prefs.servers?.[network]
  return (
    <div className="wl-broken">
      <h2>{own ? t`Your server isn’t answering` : online ? t`Couldn’t reach Stellar` : t`You’re offline`}</h2>
      <p>
        <span>
          <Trans>Your money is fine.</Trans>
        </span>{' '}
        <span>{online ? t`We just couldn’t read it.` : t`It shows by itself when you’re back online.`}</span>
      </p>
      {online && (
        <Button className="mt-4 !h-12 !w-auto" busy={busy} onClick={onAgain}>
          {t`Try again`}
        </Button>
      )}
      {own && (
        <Link href="/settings/network" className="wl-extra">
          {t`Go back to ours`}
        </Link>
      )}
    </div>
  )
}

/** One of a few words, like tabs: the coins or the collectibles, a day or a year. */
export const Words = <T extends string>({
  name,
  all,
  now,
  onPick,
}: {
  name: string
  all: readonly (readonly [T, string])[]
  now: T
  onPick: (t: T) => void
}) => (
  <fieldset className="wl-filter" aria-label={name}>
    {all.map(([id, word]) => (
      <button
        key={id}
        type="button"
        aria-pressed={id === now}
        // The picked one is bolder. Its room is there before, so its neighbours don't move.
        data-t={word}
        onClick={(e) => {
          e.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' })
          onPick(id)
        }}
      >
        {word}
      </button>
    ))}
  </fieldset>
)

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

/** Money from one address, or from several at once. */
export const fromWhom = (a: Pick<Arrival, 'hashes' | 'from' | 'across'>, name: Called) =>
  a.hashes.length > 1 ? t`${a.hashes.length} payments` : a.across ? placeName(a.across.id) : name(a.from)

/** Small parts the wallet's screens share. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { BLEND_DOLLAR, NOETHER_DOLLAR, USDC, ZENEX_DOLLAR } from '@stillmine/core/config'
import type { Item, What } from '@stillmine/core/flow'
import { DECIMALS, fromUnits, showUnits } from '@stillmine/core/money'
import type { Arrival } from '@stillmine/core/read/arrivals'
import type { Held, Pooled } from '@stillmine/core/read/holdings'
import { locale, ltr, percent } from '@stillmine/core/say'
import { placeName } from '@stillmine/core/words'
import { type ReactNode, useState } from 'react'
import { Link } from 'wouter'
import { Down, Grown } from '../icons/bold.tsx'
import type { Icon } from '../icons.tsx'
import usdc from '../logos/usdc.svg'
import xlm from '../logos/xlm.svg'
import { Button } from '../parts.tsx'
import { type Called, useHide, useMoney, usePicture, useSaved, useWallet } from './bindings.tsx'
import { DID } from './earn/words.ts'
import { initial, Minted } from './face.tsx'

/** Circle's, and the one the pool hands out on Testnet in its place. */
const DOLLARS: string[] = [...Object.values(USDC), BLEND_DOLLAR, NOETHER_DOLLAR, ZENEX_DOLLAR]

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

export const Letter = ({ of, big }: { of: string; big?: boolean }) => (
  <span className={`wl-logo wl-letter ${big ? 'wl-big' : ''}`} aria-hidden="true">
    {initial(of)}
  </span>
)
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

/** What's done with it there: lent, behind a loan, owed, or in a vault. */
export const asPooled = (p: Pooled) =>
  p.vault === 'pot'
    ? t`In the traders’ pot`
    : p.vault
      ? t`At ${'Gami'}`
      : p.as === 'lent'
        ? DID.lend
        : p.as === 'down'
          ? DID['put-down']
          : DID.borrow
/** Money of theirs that's in the pool, or that they owe it. It's in the number on top, so it's in the list. */
export function PoolLine({ of: p, day }: { of: Pooled; day?: number | undefined }) {
  const { money } = useMoney()
  const hide = useHide()
  return (
    <>
      <Badged id={p.id} Icon={p.as === 'owed' ? Down : Grown} />
      <span className="sc-what">
        <b>{asPooled(p)}</b>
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
export type StepIs = 'done' | 'now' | 'later' | 'stopped'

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

/** Money from one address, or from several at once. */
export const fromWhom = (a: Pick<Arrival, 'hashes' | 'from' | 'across'>, name: Called) =>
  a.hashes.length > 1 ? t`${a.hashes.length} payments` : a.across ? placeName(a.across.id) : name(a.from)

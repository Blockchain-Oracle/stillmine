/** The other network's side of it: whose wallet has the dollars there, or whose address gets them. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { isNobody, isOn, isSame, likeOther, readOther } from '@stillmine/core/across/address'
import { OTHERS, type OtherId, type Shows } from '@stillmine/core/config'
import { either } from '@stillmine/core/say'
import type { PhoneApp } from '@stillmine/core/server'
import { short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { Suspense, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { Scan as ScanIcon } from '../../icons/bold.tsx'
import { Close, Purse } from '../../icons/bold-more.tsx'
import { ChevronRight } from '../../icons.tsx'
import { Button, Spinner } from '../../parts.tsx'
import { useConnecting } from '../across/connecting.ts'
import type { Their } from '../across/here.ts'
import { paidThere } from '../across/places.tsx'
import { whoQuery } from '../across/says.ts'
import { TheirMark } from '../across/which.tsx'
import { useAroundWallet, useCamera, useHome, useSaved } from '../bindings.tsx'
import { AppRow, MoreRow, Scan, Stuck } from '../connect.tsx'
import { inHand } from '../device.ts'
import { later } from '../later.tsx'
import { site } from '../link.ts'
import { Waiting } from '../pieces.tsx'
import { CopyButton, copied, TextButton, Wrong } from '../pieces-more.tsx'
import { Address, Foot } from './deal.tsx'

const Camera = later(() => import('../scan.tsx').then((m) => m.default))
/** Addresses they've sent to there, that are one press away. */
const FEW = 3

export function Wallets({
  there,
  now,
  onCome,
  onForget,
}: {
  there: OtherId
  /** The one that's connected. */
  now?: { their: Their; by?: string }
  onCome: (their: Their, at: Shows) => void
  onForget: () => void
}) {
  const { extension, site: isSite } = useAroundWallet()
  const [, go] = useLocation()
  const [others, setOthers] = useState(false)
  const c = useConnecting(onCome, { others, there })
  const { here, apps, open, closed, scans, phone, waits, trouble } = c
  const place = OTHERS[there].name
  const hand = inHand()
  if (closed)
    return (
      <div className="ck">
        <p className="ck-says">
          {t`Stellar opens an address with a few XLM. After that, dollars can come over from anywhere.`}
        </p>
        <Button onClick={() => go('/add', { state: { from: '/swap' } })}>{t`Get some XLM`}</Button>
      </div>
    )
  const mine = now?.by && !others && (
    <div className="ot-now">
      <TheirMark of={now.their} />
      <span className="pk-what">
        <b>{now.their.name}</b>
        <Address of={now.by} size={18} />
      </span>
      <TextButton onClick={onForget}>{t`Disconnect`}</TextButton>
    </div>
  )
  if (scans && apps)
    return (
      <div className="ck ot-scan">
        {mine}
        <Scan
          uri={phone.uri}
          wallets={either([
            ...apps
              .filter((a) => a.known)
              .slice(0, 2)
              .map((a) => a.name),
            t`another wallet`,
          ])}
          trouble={trouble}
        >
          {others && !!here?.length && (
            <TextButton onClick={() => setOthers(false)}>{t`My wallet is in this browser`}</TextButton>
          )}
          {/* An extension can't ask another one. Our website can. */}
          {extension && (
            <a href={`${site}/app/swap`} target="_blank" rel="noreferrer" className="wl-text">
              {t`My wallet is in this browser`}
            </a>
          )}
        </Scan>
      </div>
    )
  if (here?.length === 0 && apps?.length === 0)
    return (
      <div className="ck">
        {mine}
        <p className="ck-says">
          {!isSite
            ? t`Couldn’t look for one. Try again.`
            : hand
              ? t`Open this page in the browser inside your wallet’s app.`
              : t`No wallet for ${place} in this browser. Open this page in the browser that has yours.`}
        </p>
      </div>
    )
  /** Nothing is shown that can't be pressed yet. */
  const ready = here && apps && (!hand || !apps.length || phone.uri)
  const first = (a: PhoneApp) => !!a.known && !here?.length
  const shown = hand && apps ? apps.filter((a) => first(a) !== others) : []
  return (
    <div className="ot">
      {mine}
      <div className="ot-says">
        {trouble ? (
          <Wrong>{trouble}</Wrong>
        ) : (
          <p>
            {others ? (
              <Trans>Yours isn’t here? Copy the link, and paste it where your wallet scans codes.</Trans>
            ) : (
              t`We only see its address and what’s there. Nothing moves until you say yes in it.`
            )}
          </p>
        )}
      </div>
      {ready ? (
        <ul>
          {!others &&
            here.map((w) => (
              <li key={w.id}>
                <button type="button" className="sc-row" disabled={!!open} onClick={() => void c.connect(w)}>
                  <TheirMark of={w} />
                  <span className="sc-what">
                    <b>{w.name}</b>
                    {open === w.id && <small role="status">{t`Open now. Say yes there.`}</small>}
                  </span>
                  {open === w.id ? <Spinner size={20} /> : <ChevronRight size={22} />}
                </button>
              </li>
            ))}
          {shown.map((app) => (
            <AppRow
              key={app.id}
              {...{ app, uri: phone.uri }}
              waits={waits?.id === app.id}
              onOpen={() => c.ask(app)}
            />
          ))}
          {!others && !!apps.length && (
            <MoreRow
              disabled={!!open}
              onClick={() => {
                c.ask()
                setOthers(true)
              }}
            />
          )}
        </ul>
      ) : (
        <Waiting label={t`Looking for wallets`} of={[96, 124]} />
      )}
      {open && <Stuck key={open} onStop={c.stop} />}
      {others && phone.uri && <CopyButton link text={phone.uri} />}
    </div>
  )
}

export function Where({
  there,
  now,
  onWallets,
  onPick,
}: {
  there: OtherId
  now?: string
  onWallets: () => void
  onPick: (to: string) => void
}) {
  const { network } = useSaved()
  const { data: home } = useHome()
  const camera = useCamera()
  useEffect(() => void (camera && Camera.load().catch(() => undefined)), [camera])
  const [text, setText] = useState(now ?? '')
  const [left, setLeft] = useState(false)
  const [scanning, setScanning] = useState(false)
  /** The one they said is right, though it only looks like one they know. */
  const [meant, setMeant] = useState<string>()
  const place = OTHERS[there].name
  const read = readOther(text)
  const whole = read && 'to' in read ? read.to : undefined
  const to = whole && isOn(there, whole) ? whole : undefined
  const paid = paidThere(home?.history?.rows ?? []).filter((p) => p.there === there)
  const known = paid.some((p) => to && isSame(p.to, to))
  const alike =
    to &&
    likeOther(
      to,
      paid.map((p) => p.to),
    )
  const who = useQuery({ ...whoQuery(network, there, to ?? ''), enabled: !!to })
  const is = who.data?.is
  const plain = text.trim()
  const wrong = to
    ? isNobody(network, to) || is === 'not-one'
      ? t`This is nobody’s address. Money sent there is lost.`
      : is === 'shut'
        ? t`This address can’t take ${'USDC'}.`
        : undefined
    : /^G[A-Z2-7]{20,}$/.test(plain)
      ? t`That’s a Stellar address. This one has to be on ${place}.`
      : whole
        ? t`That address isn’t on ${place}.`
        : plain && ((read && 'part' in read && read.wrong) || left)
          ? t`This address has a mistake in it.`
          : undefined
  const asks = !!alike && meant !== to
  const take = (next: string) => {
    setLeft(false)
    setText(next.trim())
  }
  if (scanning)
    return (
      <div className="ck">
        <Suspense>
          <Camera
            onClose={() => setScanning(false)}
            onFound={(found) => {
              setScanning(false)
              // A code can say more than the address: `ethereum:0x…@8453`.
              take(found.replace(/^[a-z]+:/i, '').split(/[@?/]/)[0] ?? '')
            }}
          />
        </Suspense>
      </div>
    )
  return (
    <form
      className="wh"
      onSubmit={(e) => {
        e.preventDefault()
        if (to && !wrong && !asks) onPick(to)
      }}
    >
      <div className="wh-field" data-wrong={!!wrong || undefined}>
        {to ? (
          <>
            <Address of={to} size={34} />
            <button type="button" className="sh-round" aria-label={t`Clear`} onClick={() => take('')}>
              <Close size={16} />
            </button>
          </>
        ) : (
          <>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onBlur={() => setLeft(true)}
              placeholder={t`Address on ${place}`}
              aria-label={t`Address on ${place}`}
              aria-invalid={!!wrong}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
            <button
              type="button"
              className="sw-pill"
              onClick={async (e) => {
                const came = await copied(e.currentTarget)
                if (came) take(came)
              }}
            >
              {t`Paste`}
            </button>
            {camera && (
              <button
                type="button"
                className="sh-round"
                aria-label={t`Scan a code`}
                onClick={() => setScanning(true)}
              >
                <ScanIcon size={20} />
              </button>
            )}
          </>
        )}
      </div>
      <p className="wh-says" role="status" data-wrong={!!wrong || asks || undefined}>
        {wrong ??
          (asks && alike
            ? t`It only looks like ${short(alike)}, which you’ve used before. Compare every letter.`
            : is === 'new'
              ? t`Nobody has used this address yet, so check it’s right.`
              : is === 'app'
                ? t`This is an app on ${place}, not a person. Only pay it if it asked you to.`
                : '')}
      </p>
      {!to && (
        <ul>
          <li>
            <button type="button" className="sc-row" onClick={onWallets}>
              <span className="sc-mark">
                <Purse size={20} />
              </span>
              <span className="sc-what">
                <b>{t`My own wallet on ${place}`}</b>
              </span>
              <ChevronRight size={22} />
            </button>
          </li>
          {paid.slice(0, FEW).map((p) => (
            <li key={p.to}>
              <button type="button" className="sc-row" onClick={() => onPick(p.to)}>
                <span className="sc-what">
                  <Address of={p.to} size={42} />
                </span>
                <ChevronRight size={22} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Foot>
        {' '}
        {asks ? (
          <Button onClick={() => setMeant(to)}>{t`It’s the right one`}</Button>
        ) : (
          <Button type="submit" disabled={!to || !!wrong} busy={!!to && !known && who.isLoading}>
            {t`Use this address`}
          </Button>
        )}
      </Foot>
    </form>
  )
}

/** Which of their wallets has the dollars: one in this browser, or one on a phone. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { OTHERS } from '@stillmine/core/config'
import { FIRST } from '@stillmine/core/config/others'
import { either } from '@stillmine/core/say'
import type { PhoneApp } from '@stillmine/core/server'
import { type ReactNode, useState } from 'react'
import { useLocation } from 'wouter'
import { ChevronRight } from '../../icons.tsx'
import { Button, Spinner } from '../../parts.tsx'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import { AppRow, MoreRow, Scan, Stuck } from '../connect.tsx'
import { inHand } from '../device.ts'
import { Title } from '../frame.tsx'
import { knownLogo } from '../known.ts'
import { site } from '../link.ts'
import { CopyButton, Letter, Waiting, Wrong } from '../pieces.tsx'
import { Own } from '../protection/own.tsx'
import { useConnecting } from './connecting.ts'
import { writeFlow } from './flow.ts'
import type { Their } from './here.ts'

/** The picture it gave us itself. Without one, or when that can't be drawn, it's the one everybody knows it by. */
export function TheirMark({ of: w }: { of: Their }) {
  const [failed, setFailed] = useState(false)
  const src = (!failed && w.picture) || knownLogo(w.name)
  if (!src) return <Letter of={w.name} />
  return <img className="sc-logo" src={src} alt="" onError={() => setFailed(true)} />
}

const reaches = (w: Their) => {
  if (w.sol) return OTHERS.solana.name
  const [one = '', two = ''] = FIRST.filter((p) => p !== 'solana').map((p) => OTHERS[p].name)
  return t`${one}, ${two} and more`
}

export function WhichWallet() {
  const { extension, site: isSite } = useAroundWallet()
  const { id } = useSaved()
  const [, go] = useLocation()
  const [others, setOthers] = useState(false)
  const { here, apps, open, closed, scans, phone, waits, trouble, connect, ask, stop } = useConnecting(
    (their, at) => {
      writeFlow(id, { their, at, from: undefined })
      go('/add/from/amount')
    },
    { others },
  )
  const hand = inHand()
  const back = () => (others ? setOthers(false) : go('/add'))
  if (closed)
    return (
      <Own step="closed" onBack={back}>
        <Title className="sc-title">{t`This wallet needs some XLM first`}</Title>
        <p className="sc-say">
          {t`Stellar opens an address with a few XLM. After that, dollars can come over from anywhere.`}
        </p>
        <div className="sc-foot">
          <Button onClick={back}>{t`Get some XLM`}</Button>
        </div>
      </Own>
    )

  if (scans && apps)
    return (
      <Own step="scan" onBack={back}>
        <Title className="sc-title sc-middle">{t`Scan this with your wallet`}</Title>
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
          {/* An extension can't ask another one. Our website can. */}
          {extension && (
            <a href={`${site}/app/add/from`} target="_blank" rel="noreferrer" className="wl-text">
              {t`My wallet is in this browser`}
            </a>
          )}
        </Scan>
      </Own>
    )
  if (here?.length === 0 && apps?.length === 0)
    return (
      <Own step="none" onBack={back}>
        <Title className="sc-title">{t`No wallet for other networks here`}</Title>
        <p className="sc-say">
          {!isSite
            ? t`Couldn’t look for one. Try again.`
            : hand
              ? t`Open this page in the browser inside your wallet’s app.`
              : t`Open this page in the browser that has yours.`}
        </p>
        <div className="sc-foot">
          <Button quiet onClick={back}>{t`Go back`}</Button>
        </div>
      </Own>
    )
  /** Nothing is shown that can't be pressed yet. */
  const ready = here && apps && (!hand || !apps.length || phone.uri)
  /** In the browser inside a wallet's app, that wallet comes first and the rest are one press away. */
  const inside = !!here?.length
  const first = (a: PhoneApp) => !!a.known && !inside
  const shown = hand && apps ? apps.filter((a) => first(a) !== others) : []
  let says: ReactNode = t`We only see its address and what’s there. Nothing moves until you say yes in it.`
  if (others)
    says = <Trans>Yours isn’t here? Copy the link, and paste it where your wallet scans codes.</Trans>
  return (
    <Own step={others ? 'others' : 'which'} onBack={back}>
      <Title className="sc-title">{others ? t`Another wallet` : t`Which wallet has it?`}</Title>
      <div className="sc-first">{trouble ? <Wrong>{trouble}</Wrong> : <p className="sc-say">{says}</p>}</div>
      {ready ? (
        <ul className="sc-list">
          {!others &&
            here.map((w) => (
              <li key={w.id}>
                <button type="button" className="sc-row" disabled={!!open} onClick={() => void connect(w)}>
                  <TheirMark of={w} />
                  <span className="sc-what">
                    <b>{w.name}</b>
                    {open === w.id ? (
                      <small role="status">{t`Open now. Say yes there.`}</small>
                    ) : (
                      // It's in the list twice, and each time it leads to other money.
                      here.some((x) => x !== w && x.name === w.name) && <small>{reaches(w)}</small>
                    )}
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
              onOpen={() => ask(app)}
            />
          ))}
          {!others && !!apps.length && (
            <MoreRow
              disabled={!!open}
              onClick={() => {
                ask()
                setOthers(true)
              }}
            />
          )}
        </ul>
      ) : (
        <Waiting label={t`Looking for wallets`} of={[96, 124]} />
      )}
      {open && <Stuck key={open} onStop={stop} />}
      {others && phone.uri && (
        <div className="sc-foot">
          <CopyButton link text={phone.uri} />
        </div>
      )}
    </Own>
  )
}

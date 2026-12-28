/** Connecting the wallet somebody already has. We learn its address and nothing else, and nobody types a word. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS, type NetworkId, TIME } from '@stillmine/core/config'
import { capital, either } from '@stillmine/core/say'
import { opening, type PhoneApp } from '@stillmine/core/server'
import { type PhoneNow, TheirsError, type TheirTrouble, type TheirWallet } from '@stillmine/core/wallet'
import { useQuery } from '@tanstack/react-query'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { Phone, Wallet } from '../icons/more.tsx'
import { ChevronRight } from '../icons.tsx'
import { Button, ButtonLink, Spinner } from '../parts.tsx'
import { useAroundWallet, useNetwork, useWaited, useWallet } from './bindings.tsx'
import { Code } from './code.tsx'
import { inHand } from './device.ts'
import { Title } from './frame.tsx'
import { knownLogo } from './known.ts'
import { CopyButton, Letter, TextButton, Wrong } from './pieces.tsx'
import { Scene } from './scene.tsx'

const onNet = (network: NetworkId) => NETWORKS[network].name

/** What went wrong over there, and what to do. Never whose fault it was. */
export const troubleWith = (trouble: TheirTrouble, name: string, network: NetworkId): string => {
  switch (trouble) {
    case 'refused':
      return t`You said no in ${name}. Nothing has changed.`
    case 'network':
      return t`${name} is on another network. Switch it to ${onNet(network)}, then try again.`
    case 'gone':
      return t`${name} isn’t answering. Open it, unlock it, then try again.`
    case 'address':
    case 'changed':
      return t`${name} is showing another address. Switch it to the one you connected, then try again.`
    case 'silent':
      return t`No answer from ${name}. Try again.`
  }
}

/** `bare`: beside its name in a button, where a letter instead of a logo would only be noise. */
export function TheirLogo({ of, bare }: { of: TheirWallet; bare?: boolean }) {
  const { server } = useAroundWallet()
  const [failed, setFailed] = useState(false)
  const src = knownLogo(of.name) ?? (of.id && server.walletLogo(of.id))
  if (failed || !src) return bare ? null : <Letter of={of.name} />
  return <img className="sc-logo" src={src} alt="" onError={() => setFailed(true)} />
}

/** Waits for a wallet on a phone, for as long as this is on screen. */
export function usePhone(on: boolean): Partial<PhoneNow> {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { phone } = useWallet()
  useEffect(() => {
    if (!on) return
    void wallet.connectPhone(network)
    return () => wallet.leavePhone()
  }, [wallet, network, on])
  return phone ?? {}
}
export const troubleOnPhone = ({ silent, no }: Partial<PhoneNow>, name: string, network: NetworkId) =>
  silent ? t`No answer from our server. Trying again.` : no && capital(troubleWith(no.why, name, network))

/** A wallet app on this phone. Pressed, it opens with what connects it. */
export const AppRow = ({
  app,
  uri,
  waits,
  onOpen,
}: {
  app: PhoneApp
  uri?: string | undefined
  waits: boolean
  onOpen: () => void
}) => (
  <li>
    <a className="sc-row" href={opening(app.link, uri)} onClick={onOpen}>
      <TheirLogo of={app} />
      <span className="sc-what">
        <b>{app.name}</b>
        {waits && <small role="status">{t`Say yes there, then come back here.`}</small>}
      </span>
      {waits ? <Spinner size={20} /> : <ChevronRight size={22} />}
    </a>
  </li>
)
/** To the ones that aren't on this list. On a computer they're all on a phone. */
export const MoreRow = (p: { disabled: boolean; onClick: () => void }) => (
  <li>
    <button type="button" className="sc-row" {...p}>
      <span className="sc-mark">{inHand() ? <Wallet size={22} /> : <Phone size={22} />}</span>
      <span className="sc-what">
        <b>{inHand() ? t`Another wallet` : t`A wallet on your phone`}</b>
      </span>
      <ChevronRight size={22} />
    </button>
  </li>
)

/** A wallet that's on another network says nothing about it, here or there. */
export const Nothing = ({ app, children }: { app?: PhoneApp | undefined; children: ReactNode }) => {
  const network = useNetwork()
  const late = useWaited(TIME.slow) && app
  return (
    <p className="sc-say" role={late ? 'status' : undefined}>
      {late
        ? t`Nothing there? Switch ${app.name} to ${onNet(network)}, then open it from here again.`
        : children}
    </p>
  )
}

/** A side of the code that's coming, so it takes the place that was kept for it. */
const SQUARES = 57

/** The code, what can read it, and the link in it for a wallet that has no camera. */
export const Scan = ({
  uri,
  wallets,
  trouble,
  link,
  children,
}: {
  uri?: string | undefined
  wallets: string
  trouble?: ReactNode
  /** Only the link: the code is somewhere else on the page. */
  link?: boolean
  /** Another way than with a phone. */
  children?: ReactNode
}) => (
  <>
    {link ? null : uri ? (
      <Code text={uri} name={t`A code your wallet can scan`} />
    ) : (
      <span className="wl-code ghost" style={{ '--squares': SQUARES } as CSSProperties} />
    )}
    <div className="sc-first sc-middle">
      {trouble ? (
        <Wrong>{trouble}</Wrong>
      ) : link ? null : (
        <p className="sc-say">{t`Use the scanner in ${wallets}. We only see your address.`}</p>
      )}
    </div>
    <div className="sc-foot">
      {uri ? <CopyButton quiet link text={uri} /> : <Button quiet disabled>{t`Copy link`}</Button>}
      {children}
    </div>
  </>
)

/** A window can be closed without a word, and then no answer ever comes. `first`: what can be pressed until then. */
export function Stuck({
  onStop,
  first,
  children,
}: {
  onStop: () => void
  first?: ReactNode
  children?: ReactNode
}) {
  const late = useWaited(TIME.slow)
  if (!late && !first) return null
  return (
    <div className="sc-foot">
      {first}
      {late && <TextButton onClick={onStop}>{children ?? t`Its window is gone`}</TextButton>}
    </div>
  )
}

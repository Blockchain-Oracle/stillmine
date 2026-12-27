/** Connecting the wallet somebody already has. We learn its address and nothing else, and nobody types a word. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { NETWORKS, type NetworkId, TIME } from '@stillmine/core/config'
import { capital, either } from '@stillmine/core/say'
import { opening, type PhoneApp } from '@stillmine/core/server'
import { type PhoneNow, TheirsError, type TheirTrouble, type TheirWallet } from '@stillmine/core/wallet'
import { useQuery } from '@tanstack/react-query'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { Phone, Wallet } from '../../../icons/more.tsx'
import { ChevronRight } from '../../../icons.tsx'
import { Button, ButtonLink, Spinner } from '../../../parts.tsx'
import { useAroundWallet, useNetwork, useWaited, useWallet } from '../../bindings.tsx'
import { Code } from '../../code.tsx'
import { inHand } from '../../device.ts'
import { Title } from '../../frame.tsx'
import { CopyButton, Letter, TextButton, Wrong } from '../../pieces.tsx'
import { Scene } from '../../scene.tsx'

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
  if (failed || !of.id) return bare ? null : <Letter of={of.name} />
  return <img className="sc-logo" src={server.walletLogo(of.id)} alt="" onError={() => setFailed(true)} />
}

/** Waits for a wallet on a phone, for as long as this is on screen. */
function usePhone(on: boolean): Partial<PhoneNow> {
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
const troubleOnPhone = ({ silent, no }: Partial<PhoneNow>, name: string, network: NetworkId) =>
  silent ? t`No answer from our server. Trying again.` : no && capital(troubleWith(no.why, name, network))

export function ConnectPage({ onBack, onCreate }: { onBack: () => void; onCreate: () => void }) {
  const { wallet, site } = useAroundWallet()
  const network = useNetwork()
  const [open, setOpen] = useState<TheirWallet>()
  const [problem, setProblem] = useState<string>()
  const [others, setOthers] = useState(false)
  const {
    data: here,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['their-wallets'],
    queryFn: () => wallet.theirWallets(),
    ...{ staleTime: 0, gcTime: 0, retry: 1, refetchInterval: false, refetchOnWindowFocus: 'always' as const },
  })
  const phones = useQuery({
    queryKey: ['phone-apps', network],
    queryFn: () => wallet.phoneApps(network),
    ...{ staleTime: 3_600_000, retry: 1, refetchInterval: false },
  })
  const apps = phones.isError ? [] : phones.data
  const hand = inHand()
  const nobody = isError || here?.length === 0
  /** With no wallet in a computer's browser, a phone is the only way there is. */
  const scans = !hand && !!apps?.length && (others || nobody)
  const phone = usePhone(!!apps?.length && (hand || scans))
  const [asked, setAsked] = useState<{ app: PhoneApp; nos?: number }>()
  const waits = asked?.nos === phone.no?.nth ? asked?.app : undefined

  const connect = async (by: TheirWallet) => {
    setOpen(by)
    setProblem(undefined)
    try {
      await wallet.connect(network, by)
    } catch (e) {
      setProblem(troubleWith(e instanceof TheirsError ? e.trouble : 'silent', by.name, network))
      setOpen(undefined)
    }
  }
  const back = others ? () => setOthers(false) : onBack
  const trouble = !waits && troubleOnPhone(phone, asked?.app.name ?? t`your wallet`, network)

  if (scans) return <ScanPage apps={apps} phone={phone} onBack={back} />
  if (nobody && apps?.length === 0)
    return (
      <Scene title={t`Connect your wallet`} onBack={onBack}>
        <Title className="sc-title">{t`No Stellar wallet here`}</Title>
        <p className="sc-say">
          {isError || !site
            ? t`Couldn’t look for one. Try again.`
            : t`Open this page in the browser that has yours.`}
        </p>
        <div className="sc-foot">
          <Button
            busy={isFetching || phones.isFetching}
            onClick={() => {
              void refetch()
              void phones.refetch()
            }}
          >
            {t`Look again`}
          </Button>
          <Button quiet onClick={onCreate}>
            {t`Make a new wallet`}
          </Button>
        </div>
      </Scene>
    )

  const { uri } = phone
  /** Nothing is shown that can't be pressed yet. */
  const ready = (here || isError) && apps && (!hand || !apps.length || uri)
  /** The ones most people have. The rest are one press away. */
  const shown = hand && apps ? apps.filter((a) => !!a.known !== others) : []
  return (
    <Scene title={others ? t`Another wallet` : t`Connect your wallet`} onBack={back}>
      {/* What went wrong takes the place of what's been read by then, so the list stays where it is. */}
      <div className="sc-first">
        {problem || trouble ? (
          <Wrong>{problem || trouble}</Wrong>
        ) : (
          <Nothing key={waits?.id} app={waits}>
            {others ? (
              <Trans>Yours isn’t here? Copy the link, and paste it where your wallet scans codes.</Trans>
            ) : (
              <Trans>We only see your address. Nothing changes, and we never ask for your words.</Trans>
            )}
          </Nothing>
        )}
      </div>
      <ul className="sc-list" aria-busy={!ready}>
        {ready ? (
          <>
            {!others &&
              here?.map((w) => (
                <li key={w.id}>
                  <button type="button" className="sc-row" disabled={!!open} onClick={() => connect(w)}>
                    <TheirLogo of={w} />
                    <span className="sc-what">
                      <b>{w.name}</b>
                      {open?.id === w.id && <small role="status">{t`Open now. Say yes there.`}</small>}
                    </span>
                    {open?.id === w.id ? <Spinner size={20} /> : <ChevronRight size={22} />}
                  </button>
                </li>
              ))}
            {shown.map((app) => (
              <AppRow
                key={app.id}
                {...{ app, uri }}
                waits={waits?.id === app.id}
                onOpen={() => setAsked({ app, nos: phone.no?.nth })}
              />
            ))}
            {!others && !!apps.length && (
              <MoreRow
                disabled={!!open}
                onClick={() => {
                  setAsked(undefined)
                  setOthers(true)
                }}
              />
            )}
          </>
        ) : (
          [0, 1].map((n) => (
            <li key={n} className="sc-row">
              <span className="ghost sc-logo" />
              <span className="ghost" style={{ width: 96 + n * 28, height: 16 }} />
            </li>
          ))
        )}
      </ul>
      {open && <Stuck key={open.id} onStop={() => setOpen(undefined)} />}
      {others && uri && (
        <div className="sc-foot">
          <CopyButton link text={uri} />
        </div>
      )}
    </Scene>
  )
}

/** A wallet app on this phone. Pressed, it opens with what connects it. */
export const AppRow = ({
  app,
  uri,
  waits,
  onOpen,
}: {
  app: PhoneApp
  uri?: string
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
const Nothing = ({ app, children }: { app?: PhoneApp; children: ReactNode }) => {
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

/** What stays on the field, when there's an address already. */
type Top = { above?: string; held?: ReactNode }

/** A side of the code that's coming, so it takes the place that was kept for it. */
const SQUARES = 57

/** On a computer: their phone's wallet reads this off the screen. */
function ScanPage({
  apps,
  phone: { uri, ...phone },
  again,
  onBack,
}: {
  apps: PhoneApp[]
  phone: Partial<PhoneNow>
  again?: Top & { title: string; name: string }
  onBack: () => void
}) {
  const network = useNetwork()
  const wallets = either([...apps.filter((a) => a.known).map((a) => a.name), t`another Stellar wallet`])
  const { title, name = t`your wallet`, ...top } = again ?? {}
  const trouble = troubleOnPhone(phone, name, network)
  return (
    <Scene
      {...(again ? { state: 'not-yet', ...top } : { title: t`Scan this with your wallet` })}
      onBack={onBack}
    >
      {title && <Title className="sc-title sc-middle">{title}</Title>}
      <Scan {...{ uri, wallets, trouble }} />
    </Scene>
  )
}
/** The code, what can read it, and the link in it for a wallet that has no camera. */
export const Scan = ({
  uri,
  wallets,
  trouble,
  children,
}: {
  uri?: string
  wallets: string
  trouble?: ReactNode
  /** Another way than with a phone. */
  children?: ReactNode
}) => (
  <>
    {uri ? (
      <Code text={uri} name={t`A code your wallet can scan`} />
    ) : (
      <span className="wl-code ghost" style={{ '--squares': SQUARES } as CSSProperties} />
    )}
    <div className="sc-first sc-middle">
      {trouble ? (
        <Wrong>{trouble}</Wrong>
      ) : (
        <p className="sc-say">{t`Use the scanner in ${wallets}. We only see your address.`}</p>
      )}
    </div>
    <div className="sc-foot">
      {uri ? <CopyButton quiet link text={uri} /> : <Button quiet disabled>{t`Copy link`}</Button>}
      {children}
    </div>
  </>
)

/** The one they were switching with has let go. It has to be the same address again. */
export function ConnectAgain({
  by,
  onBack,
  ...top
}: Top & { by: TheirWallet & { link?: string }; onBack: () => void }) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const { data: apps = [] } = useQuery({
    queryKey: ['phone-apps', network],
    queryFn: () => wallet.phoneApps(network),
    ...{ staleTime: 3_600_000, retry: 1, refetchInterval: false },
  })
  const phone = usePhone(true)
  const title = t`Connect ${by.name} again`
  if (!inHand() || !by.link)
    return <ScanPage {...{ apps, phone, onBack }} again={{ title, name: by.name, ...top }} />
  return (
    <Scene state="not-yet" {...top} onBack={onBack}>
      <Title className="sc-title">{title}</Title>
      <p className="sc-say">{t`Say yes there, then come back here.`}</p>
      <div className="sc-foot">
        <Wrong>{troubleOnPhone(phone, by.name, network)}</Wrong>
        {phone.uri ? (
          <ButtonLink href={opening(by.link, phone.uri)}>
            <TheirLogo of={by} bare /> {t`Open ${by.name}`}
          </ButtonLink>
        ) : (
          <Button busy>{t`Open ${by.name}`}</Button>
        )}
      </div>
    </Scene>
  )
}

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

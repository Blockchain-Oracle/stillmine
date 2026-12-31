/** Connecting the wallet somebody already has. We learn its address and nothing else, and nobody types a word. */
import { t } from '@lingui/core/macro'
import { either } from '@stillmine/core/say'
import type { PhoneApp } from '@stillmine/core/server'
import { TheirsError, type TheirWallet } from '@stillmine/core/wallet'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { ChevronRight } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useNetwork } from '../bindings.tsx'
import {
  AppRow,
  MoreRow,
  Nothing,
  Scan,
  Stuck,
  TheirLogo,
  troubleOnPhone,
  troubleWith,
  usePhone,
} from '../connect.tsx'
import { inHand } from '../device.ts'
import { Waiting } from '../pieces.tsx'
import { CopyButton, Wrong } from '../pieces-more.tsx'
import type { Shown } from '../sheet.tsx'
import { Figure } from './figure.tsx'

export function usePhoneApps(on: boolean | undefined) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  return useQuery({
    queryKey: ['phone-apps', network],
    queryFn: () => wallet.phoneApps(network),
    ...{ enabled: !!on, staleTime: 3_600_000, retry: 1, refetchInterval: false },
  })
}

/** Two wallets, and the line that's being drawn from theirs to ours. */
export const Meets = ({ of, state }: { of: TheirWallet; state?: 'asks' | 'said' }) => (
  <span className="hv-meets" data-state={state ?? 'asks'} aria-hidden="true">
    <TheirLogo of={of} />
    <svg viewBox="0 0 96 12" aria-hidden="true">
      <path d="M2 6H94" />
      <path className="hv-line" d="M2 6H94" pathLength={1} />
    </svg>
    <Figure lit />
  </span>
)

/** What the drawer shows on `/connect`, and on `/connect/phone` for the ones that aren't in this browser. */
export function Connect({
  at,
  on,
  onBack,
}: {
  at: string
  on: boolean | undefined
  onBack: () => void
}): Shown {
  const { wallet, site } = useAroundWallet()
  const network = useNetwork()
  const [, go] = useLocation()
  const [open, setOpen] = useState<TheirWallet>()
  const [problem, setProblem] = useState<string>()
  const others = at === '/connect/phone'
  const {
    data: here,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['their-wallets'],
    queryFn: () => wallet.theirWallets(),
    ...{ enabled: !!on, staleTime: 0, gcTime: 0, retry: 1, refetchInterval: false },
    refetchOnWindowFocus: 'always',
  })
  const phones = usePhoneApps(on)
  const apps = phones.isError ? [] : phones.data
  const hand = inHand()
  const nobody = isError || here?.length === 0
  /** With no wallet in a computer's browser, a phone is the only way there is. */
  const scans = !hand && !!apps?.length && (others || nobody)
  const phone = usePhone(!!on && !!apps?.length && (hand || scans))
  const [asked, setAsked] = useState<{ app: PhoneApp; nos?: number | undefined }>()
  const waits = asked?.nos === phone.no?.nth ? asked?.app : undefined
  // Closed halfway: their window may still be open, but nobody here waits for it any more.
  useEffect(() => {
    if (!on) [setOpen(undefined), setProblem(undefined), setAsked(undefined)]
  }, [on])

  const connect = async (by: TheirWallet) => {
    setOpen(by)
    setProblem(undefined)
    try {
      await wallet.connect(network, by)
      go('/', { replace: true })
    } catch (e) {
      setProblem(troubleWith(e instanceof TheirsError ? e.trouble : 'silent', by.name, network))
      setOpen(undefined)
    }
  }
  const trouble = !waits && troubleOnPhone(phone, asked?.app.name ?? t`your wallet`, network)
  const page = (view: string, name: string, children: ReactNode, back = onBack): Shown => ({
    ...{ name, view, onBack: back, children: <div className="hv">{children}</div> },
  })
  const toList = () => go('/connect', { replace: true })

  if (open)
    return page(
      'opening',
      t`Say yes in ${open.name}`,
      <>
        <Meets of={open} />
        <p className="hv-says hv-middle" role="status">
          {t`Its window is open. It only shows us your address.`}
        </p>
        <Stuck key={open.id} onStop={() => setOpen(undefined)} />
      </>,
      () => setOpen(undefined),
    )
  if (scans)
    return page(
      'scan',
      t`Scan this with your wallet`,
      <div className="ot-scan">
        <Scan
          uri={phone.uri}
          wallets={either([...apps.filter((a) => a.known).map((a) => a.name), t`another Stellar wallet`])}
          trouble={trouble}
        />
      </div>,
      nobody ? onBack : toList,
    )
  if (nobody && apps?.length === 0)
    return page(
      'none',
      t`No Stellar wallet here`,
      <>
        <p className="hv-says">
          {isError || !site
            ? t`Couldn’t look for one. Try again.`
            : t`Open this page in the browser that has yours.`}
        </p>
        <Button
          busy={isFetching || phones.isFetching}
          onClick={() => [void refetch(), void phones.refetch()]}
        >
          {t`Look again`}
        </Button>
      </>,
    )

  const { uri } = phone
  /** Nothing is shown that can't be pressed yet. */
  const ready = (here || isError) && apps && (!hand || !apps.length || uri)
  /** The ones most people have. The rest are one press away. */
  const shown = hand && apps ? apps.filter((a) => !!a.known !== others) : []
  return page(
    others ? 'others' : 'which',
    others ? t`Another wallet` : t`Connect your wallet`,
    <>
      {/* What went wrong takes the place of what's been read by then, so the list stays where it is. */}
      <div className="ot-says">
        {problem || trouble ? (
          <Wrong>{problem || trouble}</Wrong>
        ) : (
          <Nothing key={waits?.id} app={waits}>
            {others
              ? t`Yours isn’t here? Copy the link, and paste it where your wallet scans codes.`
              : t`We only see your address. Nothing changes until you say so.`}
          </Nothing>
        )}
      </div>
      {ready ? (
        <ul>
          {!others &&
            here?.map((w) => (
              <li key={w.id}>
                <button type="button" className="sc-row" onClick={() => void connect(w)}>
                  <TheirLogo of={w} />
                  <span className="sc-what">
                    <b>{w.name}</b>
                  </span>
                  <ChevronRight size={22} />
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
              disabled={false}
              onClick={() => [setAsked(undefined), go('/connect/phone', { replace: true })]}
            />
          )}
        </ul>
      ) : (
        <Waiting label={t`Looking for wallets`} of={[96, 124]} />
      )}
      {others && uri && <CopyButton link text={uri} />}
    </>,
    others ? toList : onBack,
  )
}

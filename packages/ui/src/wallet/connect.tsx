/** Connecting the wallet somebody already has. We learn its address and nothing else, and nobody types a word. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type NetworkId, TIME } from '@stillmine/core/config'
import { TheirsError, type TheirTrouble, type TheirWallet } from '@stillmine/core/wallet'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ChevronRight } from '../icons.tsx'
import { Button, Spinner } from '../parts.tsx'
import { useAroundWallet, useNetwork, useWaited } from './bindings.tsx'
import { Title } from './frame.tsx'
import { Letter, TextButton, Wrong } from './pieces.tsx'
import { Scene } from './scene.tsx'

const onNet = (network: NetworkId) => (network === 'testnet' ? t`the test network` : t`the main network`)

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
  if (failed) return bare ? null : <Letter of={of.name} />
  return <img className="sc-logo" src={server.walletLogo(of.id)} alt="" onError={() => setFailed(true)} />
}

export function ConnectPage({ onBack, onCreate }: { onBack: () => void; onCreate: () => void }) {
  const { wallet } = useAroundWallet()
  const network = useNetwork()
  const [open, setOpen] = useState<TheirWallet>()
  const [problem, setProblem] = useState<string>()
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
  const none = isError || here?.length === 0
  return (
    <Scene title={t`Connect your wallet`} onBack={onBack}>
      {none ? (
        <>
          <Title className="sc-title">{t`No Stellar wallet here`}</Title>
          <p className="sc-say">
            {isError
              ? t`Couldn’t look for one. Try again.`
              : t`Open this page in the browser that has yours. Connecting a wallet on your phone isn’t ready yet.`}
          </p>
          <div className="sc-foot">
            <Button busy={isFetching} onClick={() => void refetch()}>
              {t`Look again`}
            </Button>
            <Button quiet onClick={onCreate}>
              {t`Make a new wallet`}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="sc-say">
            <Trans>We only see your address. Nothing changes, and we never ask for your words.</Trans>
          </p>
          <ul className="sc-list" aria-busy={!here}>
            {here
              ? here.map((w) => (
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
                ))
              : [0, 1].map((n) => (
                  <li key={n} className="sc-row">
                    <span className="ghost sc-logo" />
                    <span className="ghost" style={{ width: 96 + n * 28, height: 16 }} />
                  </li>
                ))}
          </ul>
          <Wrong>{problem}</Wrong>
          {open && <Stuck key={open.id} onStop={() => setOpen(undefined)} />}
        </>
      )}
    </Scene>
  )
}

/** A window can be closed without a word, and then no answer ever comes. */
export const Stuck = ({ onStop, children }: { onStop: () => void; children?: string }) =>
  useWaited(TIME.slow) ? (
    <div className="sc-foot">
      <TextButton onClick={onStop}>{children ?? t`Its window is gone`}</TextButton>
    </div>
  ) : null

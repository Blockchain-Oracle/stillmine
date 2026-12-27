/** A new device opens a wallet that's already there: with a link from another device, or with backup words. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type Pairing, readPairing } from '@stillmine/core/change'
import { LinkOver, LinkUsed } from '@stillmine/core/wallet'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { Button, Spinner } from '../../../parts.tsx'
import { BigAddress } from '../../address.tsx'
import { useAroundWallet, useWallet } from '../../bindings.tsx'
import { thisDevice } from '../../device.ts'
import { Title } from '../../frame.tsx'
import { closeLink } from '../../link.ts'
import { usePasskey } from '../../outside.tsx'
import { offline, TextButton, Wrong } from '../../pieces.tsx'
import { Scene } from '../../scene.tsx'
import { NewKey } from './newkey.tsx'

export default function Join({ link }: { link: string }) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { wallet: here } = useWallet()
  const { busy, problem, ask } = usePasskey()
  const [, go] = useLocation()
  const [pairing] = useState<Pairing | undefined>(() => readPairing(link))
  const [owner, setOwner] = useState<string>()
  const [turn, setTurn] = useState(0)
  const [silent, setSilent] = useState(false)
  const [ended, setEnded] = useState<'used' | 'over'>()
  const [letters, setLetters] = useState<string>()
  /** Said by pressing "They match". */
  const [same, setSame] = useState<() => void>()
  const end = useRef(new AbortController())

  // biome-ignore lint/correctness/useExhaustiveDependencies: each turn asks again
  useEffect(() => {
    if (!pairing) return
    let stay = true
    setSilent(false)
    wallet.linked(pairing).then(
      (o) => stay && (o ? setOwner(o) : setSilent(true)),
      () => stay && setSilent(true),
    )
    return () => {
      stay = false
    }
  }, [wallet, pairing, turn])
  useEffect(() => {
    const mine = new AbortController()
    end.current = mine
    return () => mine.abort()
  }, [])
  const compare = (l: string) =>
    new Promise<void>((agree) => {
      setLetters(l)
      setSame(() => agree)
    })
  const close = () => {
    closeLink()
    go('/')
  }

  if (!pairing || ended)
    return (
      <Scene
        step={ended ?? 'broken'}
        title={
          ended === 'over'
            ? t`That took too long`
            : ended
              ? t`Someone already used this code`
              : t`That code is broken`
        }
      >
        <p className="sc-say">
          {ended === 'used'
            ? t`Not you? Press “They differ” on your other device.`
            : t`On your other device, open Devices and make a new code.`}
        </p>
        <div className="sc-foot">
          <Button onClick={close}>{t`Close`}</Button>
        </div>
      </Scene>
    )
  if (here?.guard === pairing.guard)
    return (
      <Scene step="here" held={<BigAddress of={here.owner} />}>
        <Title className="sc-title">{t`It’s already here`}</Title>
        <p className="sc-say">
          <Trans>Scan the code with your new device instead.</Trans>
        </p>
        <div className="sc-foot">
          <Button onClick={close}>{t`Open my wallet`}</Button>
        </div>
      </Scene>
    )
  if (letters)
    return (
      <Scene step="same" state="locked" held={owner && <BigAddress of={owner} />}>
        <Title className="sc-title">{t`Same code on both?`}</Title>
        <p className="wl-same-code">{letters}</p>
        {same ? (
          <p className="sc-say">
            <Trans>Compare it with your other device.</Trans>
          </p>
        ) : (
          <div role="status" className="sc-say">
            {online && (
              <p className="flex items-center gap-2">
                <Spinner /> {t`Now say yes on your other device`}
              </p>
            )}
          </div>
        )}
        <div className="sc-foot">
          <Wrong>{!online && offline()}</Wrong>
          {same && (
            <Button
              onClick={() => {
                same()
                setSame(undefined)
              }}
            >
              {t`They match`}
            </Button>
          )}
          <TextButton onClick={close}>{same ? t`They differ` : t`Stop`}</TextButton>
        </div>
      </Scene>
    )
  if (silent && online)
    return (
      <Scene step="silent" title={t`Couldn’t find that wallet`} onBack={close}>
        <p className="sc-say">
          <Trans>Stellar didn’t show it. Nothing has changed.</Trans>
        </p>
        <div className="sc-foot">
          <Button onClick={() => setTurn((n) => n + 1)}>{t`Look again`}</Button>
        </div>
      </Scene>
    )
  return (
    <NewKey
      title={t`Open your wallet here`}
      say={t`Only if you made this code. Whoever made it can spend from this wallet.`}
      owner={owner}
      busy={!!busy}
      problem={online ? problem : offline()}
      onBack={close}
      ask={ask}
      onReady={(fresh) =>
        ask('new-key', async () => {
          try {
            await wallet.join(pairing, fresh, compare, end.current.signal, thisDevice())
            if (!end.current.signal.aborted) close()
          } catch (e) {
            setLetters(undefined)
            if (e instanceof LinkUsed) setEnded('used')
            else if (e instanceof LinkOver) setEnded('over')
            else throw e
          }
        })
      }
    />
  )
}

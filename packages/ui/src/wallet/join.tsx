/** A new device opens a wallet that's already there: with a link from another device, or with backup words. */
import { type Pairing, readPairing } from '@stillmine/core/change'
import { LinkOver, LinkUsed } from '@stillmine/core/wallet'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { AlertCircle, Wallet } from '../icons.tsx'
import { Button, Spinner } from '../parts.tsx'
import { useAroundWallet, useWallet } from './bindings.tsx'
import { thisDevice } from './device.ts'
import { Title } from './frame.tsx'
import { closeLink } from './link.ts'
import { NewKey } from './newkey.tsx'
import { Around, Mark, usePasskey } from './outside.tsx'
import { OFFLINE, TextButton } from './pieces.tsx'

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
      <Around>
        <Mark asks>
          <AlertCircle size={26} />
        </Mark>
        <Title className="wl-title !mt-5">
          {ended === 'over' ? 'That took too long' : ended ? 'This link was used' : 'That link is broken'}
        </Title>
        {ended === 'used' && (
          <p className="wl-say">Does your other device show a code? Press “They differ” there.</p>
        )}
        <p className="wl-say">Make a new one there: Protection, Devices, Add a device.</p>
        <div className="wl-foot">
          <Button onClick={close}>Close</Button>
        </div>
      </Around>
    )
  if (here?.guard === pairing.guard)
    return (
      <Around>
        <Mark>
          <Wallet size={26} />
        </Mark>
        <Title className="wl-title !mt-5">It’s already here</Title>
        <p className="wl-say">This device opens that wallet. Scan the code with your new one.</p>
        <div className="wl-foot">
          <Button onClick={close}>Open my wallet</Button>
        </div>
      </Around>
    )
  if (letters)
    return (
      <Around>
        <Title>Same code on both?</Title>
        <p className="wl-same-code">{letters}</p>
        {same ? (
          <p className="wl-say">Compare it with your other device.</p>
        ) : (
          <p role="status" className="mt-6 flex items-center gap-2 text-soft">
            <Spinner /> {online ? 'Now say yes on your other device' : 'You’re offline'}
          </p>
        )}
        <div className="wl-foot">
          {same && (
            <Button
              onClick={() => {
                same()
                setSame(undefined)
              }}
            >
              They match
            </Button>
          )}
          <TextButton onClick={close}>{same ? 'They differ' : 'Stop'}</TextButton>
        </div>
      </Around>
    )
  return (
    <NewKey
      title="Open your wallet here"
      say="Only if you made this code yourself. Whoever made it can spend from this wallet."
      owner={owner}
      busy={!!busy}
      problem={!online ? OFFLINE : silent ? 'Couldn’t find that wallet on Stellar.' : problem}
      onAgain={silent ? () => setTurn((n) => n + 1) : undefined}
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

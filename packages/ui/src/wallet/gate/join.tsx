/** A new device opens a wallet that's already there: with a link from another device, or with backup words. */
import { t } from '@lingui/core/macro'
import { type Pairing, readPairing } from '@stillmine/core/change'
import { LinkOver, LinkUsed } from '@stillmine/core/wallet'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Search } from '../../icons/bold.tsx'
import { Button, Spinner } from '../../parts.tsx'
import { useAroundWallet, useWallet } from '../bindings.tsx'
import { thisDevice } from '../device.ts'
import { closeLink } from '../link.ts'
import { usePasskey } from '../outside.tsx'
import { offline, TextButton, Wrong } from '../pieces-more.tsx'
import { Figure } from './figure.tsx'
import { Gate } from './gate.tsx'
import { NewKey } from './newkey.tsx'
import { Whose } from './whose.tsx'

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
      <Gate
        of={owner}
        art={<Figure of={owner} />}
        step={ended ?? 'broken'}
        title={
          ended === 'over'
            ? t`That took too long`
            : ended
              ? t`Someone already used this code`
              : t`That code is broken`
        }
        says={
          ended === 'used'
            ? t`Not you? Press “They differ” on your other device.`
            : t`On your other device, open Devices and make a new code.`
        }
        acts={<Button onClick={close}>{t`Close`}</Button>}
      />
    )
  if (here?.guard === pairing.guard)
    return (
      <Gate
        of={here.owner}
        art={<Figure of={here.owner} lit />}
        under={<Whose owner={here.owner} />}
        title={t`It’s already here`}
        says={t`Scan the code with your new device instead.`}
        acts={<Button onClick={close}>{t`Open my wallet`}</Button>}
      />
    )
  if (letters)
    return (
      <Gate
        step="same"
        of={owner}
        art={<Figure of={owner} lit />}
        under={owner && <Whose owner={owner} />}
        title={t`Same code on both?`}
        says={
          same ? (
            t`Compare it with your other device.`
          ) : online ? (
            <span className="gt-still">
              <Spinner /> {t`Now say yes on your other device`}
            </span>
          ) : undefined
        }
        acts={
          <>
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
          </>
        }
      >
        <p className="gt-four">
          <span className="sr-only">{letters}</span>
          {letters.split(' ').map((four) => (
            <b key={four} aria-hidden="true">
              {four}
            </b>
          ))}
        </p>
      </Gate>
    )
  if (silent && online)
    return (
      <Gate
        art={
          <Figure>
            <Search size={44} />
          </Figure>
        }
        step="silent"
        title={t`Couldn’t find that wallet`}
        onBack={close}
        says={t`Stellar didn’t show it. Nothing has changed.`}
        acts={<Button onClick={() => setTurn((n) => n + 1)}>{t`Look again`}</Button>}
      />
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

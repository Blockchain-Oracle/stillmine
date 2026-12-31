/**
 * Letting another device in. The link never goes through us. The new device's code does, with a mark only that link can
 * make, and the same letters on both screens say that nobody stands in between.
 */
import { t } from '@lingui/core/macro'
import { letters, pairingText } from '@stillmine/core/change'
import type { NewDevice } from '@stillmine/core/wallet'
import { useEffect, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Laptop, Mobile } from '../../icons/bold-safe.tsx'
import { FaceId } from '../../icons.tsx'
import { Button, Spinner } from '../../parts.tsx'
import { useAroundWallet, useHealth, useSaved } from '../bindings.tsx'
import { Code } from '../code.tsx'
import { deviceKind, deviceName, thisDevice } from '../device.ts'
import { useWhileHere } from '../frame.tsx'
import { linkFor } from '../link.ts'
import { usePasskey } from '../outside.tsx'
import { Medal } from '../paid/medal.tsx'
import { CopyButton, offline, Slow, TextButton } from '../pieces-more.tsx'
import { Foot } from '../swap/deal.tsx'
import { useTap } from '../swap/going.tsx'
import { Says, useHold, type Way } from './inside.tsx'
import { OneStrand } from './strands.tsx'
import '../paid/paid.css'

/** A longer one would have dots too small to read with a face in its middle. It goes in a plain square. */
const LONG = 330

export function Adding({ hold, onClose }: Way) {
  const { wallet } = useAroundWallet()
  const { owner, name } = useSaved()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const { refetch } = useHealth(false)
  const here = useWhileHere()
  const [link, setLink] = useState<string>()
  const [came, setCame] = useState<{ code: NewDevice; letters: string }>()
  const [done, setDone] = useState(false)
  const [over, setOver] = useState(false)
  const [away, setAway] = useState(false)
  const [turn, setTurn] = useState(0)
  useHold(hold, !!busy)
  useTap(done)

  // biome-ignore lint/correctness/useExhaustiveDependencies: each turn makes a new link
  useEffect(() => {
    const end = new AbortController()
    void wallet.invite(thisDevice()).then(async (p) => {
      if (end.signal.aborted) return
      setLink(linkFor(pairingText(p)))
      const code = await wallet.code(p, end.signal, (there) => setAway(!there))
      if (end.signal.aborted) return
      if (code) setCame({ code, letters: letters(p.guard, code) })
      else setOver(true)
    })
    return () => end.abort()
  }, [wallet, turn])

  if (came) {
    const { on } = came.code
    const Of = on && deviceKind(on) === 'laptop' ? Laptop : Mobile
    return (
      <div className="ck">
        <OneStrand is={done ? 'on' : 'none'} {...{ owner, name }}>
          <Of size={30} />
        </OneStrand>
        {done ? (
          <Says big={on ? t`${deviceName(on)} is in` : t`It’s in`}>
            {t`That device opens this wallet with its own passkey.`}
          </Says>
        ) : (
          <>
            <Says big={t`Same code on both?`}>{t`If they differ, someone else is trying to get in.`}</Says>
            <p className="sf-four">
              <span className="sr-only">{came.letters}</span>
              {came.letters.split(' ').map((four) => (
                <b key={four} aria-hidden="true">
                  {four}
                </b>
              ))}
            </p>
          </>
        )}
        <Slow busy={!!busy}>{t`Keep this open.`}</Slow>
        <Foot wrong={done ? undefined : online ? problem : offline()}>
          {done ? (
            <Button onClick={onClose}>{t`Done`}</Button>
          ) : (
            <>
              <Button
                busy={!!busy}
                disabled={!online}
                onClick={() =>
                  ask('change', async () => {
                    await wallet.letIn(came.code, here())
                    setDone(true)
                    void refetch()
                  })
                }
              >
                {!busy && <FaceId size={22} />} {busy ? t`Letting it in` : t`Yes, let it in`}
              </Button>
              <TextButton disabled={!!busy} onClick={onClose}>{t`They differ`}</TextButton>
            </>
          )}
        </Foot>
      </div>
    )
  }
  if (over)
    return (
      <div className="ck">
        <OneStrand is="none" {...{ owner, name }}>
          <Mobile size={30} />
        </OneStrand>
        <Says big={t`That code ran out`}>{t`Each one works for 15 minutes.`}</Says>
        <Foot>
          <Button
            onClick={() => {
              setOver(false)
              setLink(undefined)
              setTurn((n) => n + 1)
            }}
          >
            {t`Make a new one`}
          </Button>
        </Foot>
      </div>
    )
  return (
    <div className="ck gp">
      {(link?.length ?? 0) > LONG ? (
        <Code text={link ?? ''} name={t`Code for the new device`} />
      ) : (
        <Medal {...{ of: owner, name }} text={link ?? ''} says={t`Code for the new device`} is="code" />
      )}
      <p className="go-says">
        <b className="sf-scan">{t`Scan with the new device`}</b>
        <span className="sf-waits" role="status">
          <Spinner size={14} />
          {away && online ? t`Our server is away. Trying again` : t`Works for 15 minutes. Waiting for it`}
        </span>
      </p>
      <Foot wrong={!online && offline()}>
        <CopyButton text={link ?? ''} link quiet />
      </Foot>
    </div>
  )
}

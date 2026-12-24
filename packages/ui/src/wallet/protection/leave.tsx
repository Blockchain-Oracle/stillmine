/** Leaving for good: the address goes to a normal key, whose words are written down and checked first. */
import { addressBehind } from '@stillmine/core/bring'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { AlertCircle, FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet } from '../bindings.tsx'
import { Page } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { Net, OFFLINE, TextButton, Wrong } from '../pieces.tsx'
import { useNewWords, Written } from './written.tsx'

export function LeavePage() {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const [, go] = useLocation()
  const all = useNewWords()
  const [now, setNow] = useState<'asks' | 'written' | 'checked'>('asks')

  if (now === 'written' && all)
    return (
      <Written
        all={all}
        title="Your new key"
        say="Write it down, in this order. Your backup words stop when you leave."
        back={() => setNow('asks')}
        onDone={() => setNow('checked')}
      />
    )
  if (now === 'checked' && all)
    return (
      <Page
        title="Hand your address over?"
        back={busy ? undefined : () => setNow('written')}
        mark={<AlertCircle size={26} />}
        asks
      >
        <p className="wl-say">
          Only these new words open it from now on. Your passkey and backup words stop. It’s no longer
          quantum-safe.
        </p>
        <div className="wl-foot">
          <Wrong>{online ? problem : OFFLINE}</Wrong>
          <Button
            busy={!!busy}
            disabled={!online}
            onClick={() =>
              ask('change', async () =>
                wallet.change({ kind: 'leave', to: await addressBehind(all.join(' ')) }),
              )
            }
          >
            Leave Stillmine {!busy && <FaceId size={20} />}
          </Button>
        </div>
      </Page>
    )
  return (
    <Page title="Leave Stillmine" back="/protection" end={<Net />}>
      <p className="wl-say">
        Only wallets with extra signers can open this address afterwards. Sending the money is easier.
      </p>
      <div className="wl-foot">
        <Button onClick={() => go('/send')}>Send my money instead</Button>
        <TextButton disabled={!all} onClick={() => setNow('written')}>
          Leave with this address
        </TextButton>
      </div>
    </Page>
  )
}

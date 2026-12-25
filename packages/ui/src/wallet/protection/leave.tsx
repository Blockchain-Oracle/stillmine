/** Leaving for good: the address goes to a normal key, whose words are written down and checked first. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { addressBehind } from '@stillmine/core/bring'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet } from '../bindings.tsx'
import { Page } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { Net, offline, TextButton, Wrong } from '../pieces.tsx'
import { Paper, Rest } from '../rest.tsx'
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
        title={t`Your new key`}
        say={t`Write it down, in this order. Your backup words stop when you leave.`}
        back={() => setNow('asks')}
        end={<Net />}
        onDone={() => setNow('checked')}
      />
    )
  if (now === 'checked' && all)
    return (
      <Page
        title={t`Hand your address over?`}
        back={busy ? undefined : () => setNow('written')}
        end={<Net />}
        rest={
          <Rest asks>
            <Paper full />
          </Rest>
        }
      >
        <p className="wl-say">
          <Trans>
            Only these new words will open it. Your passkey and backup words stop. It’s no longer
            quantum-safe.
          </Trans>
        </p>
        <div className="wl-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          <Button
            busy={!!busy}
            disabled={!online}
            onClick={() =>
              ask('change', async () =>
                wallet.change({ kind: 'leave', to: await addressBehind(all.join(' ')) }),
              )
            }
          >
            {t`Leave Stillmine`} {!busy && <FaceId size={20} />}
          </Button>
        </div>
      </Page>
    )
  return (
    <Page title={t`Leave Stillmine`} back="/protection" end={<Net />} rest={<Rest />}>
      <p className="wl-say">
        <Trans>Sending your money out is easier. Few wallets can open this address after us.</Trans>
      </p>
      <div className="wl-foot">
        <Button onClick={() => go('/send')}>{t`Send my money instead`}</Button>
        <TextButton disabled={!all} onClick={() => setNow('written')}>
          {t`Leave with this address`}
        </TextButton>
      </div>
    </Page>
  )
}

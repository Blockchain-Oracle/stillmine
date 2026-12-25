/** Leaving for good: the address goes to a normal key, whose words are written down and checked first. */
import { t } from '@lingui/core/macro'
import { addressBehind } from '@stillmine/core/bring'
import { useState } from 'react'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet } from '../bindings.tsx'
import { Title, useBack, useOpen, useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { offline, TextButton, Wrong } from '../pieces.tsx'
import { Own } from './own.tsx'
import { Checked, useNewWords, Written } from './written.tsx'

export function LeavePage() {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const open = useOpen()
  const back = useBack('/protection')
  const all = useNewWords()
  const [now, setNow] = useState<'asks' | 'written' | 'checking' | 'checked'>('asks')

  if (now === 'written' && all)
    return (
      <Own step={now} onBack={() => setNow('asks')}>
        <Written
          all={all}
          title={t`Your new key`}
          say={t`Write it down, in this order. Your backup words stop when you leave.`}
          onDone={() => setNow('checking')}
        />
      </Own>
    )
  if (now === 'checking' && all)
    return (
      <Own step={now} onBack={() => setNow('written')}>
        <Checked all={all} onDone={() => setNow('checked')} onAgain={() => setNow('written')} />
      </Own>
    )
  if (now === 'checked' && all)
    return (
      <Own step={now} onBack={busy ? undefined : () => setNow('written')}>
        <Title className="sc-title">{t`Hand your address over?`}</Title>
        <p className="sc-say">
          {t`Only these new words will open it. Your passkey and backup words stop. It’s no longer quantum-safe.`}
        </p>
        <div className="sc-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          <Button
            busy={!!busy}
            disabled={!online}
            onClick={() =>
              ask('change', async () =>
                wallet.change({ kind: 'leave', to: await addressBehind(all.join(' ')) }, here()),
              )
            }
          >
            {!busy && <FaceId size={22} />} {t`Leave Stillmine`}
          </Button>
        </div>
      </Own>
    )
  return (
    <Own step={now} onBack={back}>
      <Title className="sc-title">{t`Leave Stillmine`}</Title>
      <p className="sc-say">
        {t`Sending your money out is easier. Few wallets can open this address after us.`}
      </p>
      <div className="sc-foot">
        <Button onClick={() => open('/send')}>{t`Send my money instead`}</Button>
        <TextButton disabled={!all} onClick={() => setNow('written')}>
          {t`Leave with this address`}
        </TextButton>
      </div>
    </Own>
  )
}

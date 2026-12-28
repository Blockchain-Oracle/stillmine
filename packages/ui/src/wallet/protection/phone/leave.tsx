/** Leaving for good: the address goes to a normal key, whose words are written down and checked first. */
import { t } from '@lingui/core/macro'
import { addressBehind } from '@stillmine/core/bring'
import { LEND } from '@stillmine/core/config'
import { hasAny } from '@stillmine/core/earn/check'
import { isRunning } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { IN_POOL } from '@stillmine/core/words'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { FaceId } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { useAroundWallet, usePool, useSaved, useWallet } from '../../bindings.tsx'
import { useRewards } from '../../earn/loan.ts'
import { Title, useBack, useOpen, useWhileHere } from '../../frame.tsx'
import { usePasskey } from '../../outside.tsx'
import { brief, codeOf, offline, TextButton, Wrong } from '../../pieces.tsx'
import { useNewWords } from '../new-words.ts'
import { Own } from '../own.tsx'
import { Checked, Written } from './written.tsx'

export function LeavePage() {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const open = useOpen()
  const back = useBack('/protection')
  const all = useNewWords()
  const [now, setNow] = useState<'asks' | 'written' | 'checking' | 'checked'>('asks')
  const pool = usePool(true)
  const [, go] = useLocation()
  const { network } = useSaved()
  const { actions } = useWallet()
  const { units: extra } = useRewards()
  /** They'd rather not collect it. */
  const [stays, letStay] = useState(false)

  // It belongs to the wallet they're leaving, so nobody could ever bring it home. Stellar is asked again at the end.
  if (hasAny(pool.data) || actions.some((a) => a.what.kind === 'earn' && isRunning(a)))
    return (
      <Own step="in-pool" onBack={back}>
        <Title className="sc-title">{IN_POOL.title}</Title>
        <p className="sc-say">{IN_POOL.text}</p>
        <div className="sc-foot">
          <Button onClick={() => go('/earn')}>{t`Go to Earn`}</Button>
        </div>
      </Own>
    )

  // It can come late, so it's also asked right before the end.
  if (extra && !stays && (now === 'asks' || now === 'checked') && !busy) {
    const { reward } = LEND[network]
    const left = ltr(`${brief(fromUnits(extra))}\u00a0${codeOf(reward)}`)
    return (
      <Own step="reward" onBack={back}>
        <Title className="sc-title">{t`Collect ${left} first?`}</Title>
        <p className="sc-say">{t`The pool still has it for you. Once you leave, nobody can collect it.`}</p>
        <div className="sc-foot">
          <Button onClick={() => go('/earn/collect')}>{t`Collect it`}</Button>
          <TextButton onClick={() => letStay(true)}>{t`Leave it there`}</TextButton>
        </div>
      </Own>
    )
  }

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

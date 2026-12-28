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
import { useAround } from '../../data.tsx'
import { Page } from '../../icons/bold-safe.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, usePool, useSaved, useWallet } from '../bindings.tsx'
import { useRewards } from '../earn/loan.ts'
import { useBack, useOpen, useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { brief, codeOf, Logo, offline, TextButton } from '../pieces.tsx'
import { Foot } from '../swap/deal.tsx'
import { ranked, useKeys } from './keys.ts'
import { useNewWords } from './new-words.ts'
import { Checked, Written } from './sheet-of-words.tsx'
import { Step } from './step.tsx'
import { markOf, OneStrand, type Strand, Strands } from './strands.tsx'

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
  const { network, owner, name: whose } = useSaved()
  const { actions } = useWallet()
  const { units: extra } = useRewards()
  const { all: keys } = useKeys()
  /** They'd rather not collect it. */
  const [stays, letStay] = useState(false)
  const name = t`Leave Stillmine`

  // It belongs to the wallet they're leaving, so nobody could ever bring it home. Stellar is asked again at the end.
  if (hasAny(pool.data) || actions.some((a) => a.what.kind === 'earn' && isRunning(a)))
    return (
      <Step {...{ is: 'in-pool', name, onBack: back }} title={IN_POOL.title} says={IN_POOL.text}>
        <Foot>
          <Button onClick={() => go('/earn')}>{t`Go to Earn`}</Button>
        </Foot>
      </Step>
    )

  // It can come late, so it's also asked right before the end.
  if (extra && !stays && (now === 'asks' || now === 'checked') && !busy) {
    const { reward } = LEND[network]
    const left = ltr(`${brief(fromUnits(extra))}\u00a0${codeOf(reward)}`)
    return (
      <Step
        {...{ is: 'reward', name, onBack: back }}
        art={<Logo id={reward} code={codeOf(reward)} big />}
        title={t`Collect ${left} first?`}
        says={t`The pool still has it for you. Once you leave, nobody can collect it.`}
      >
        <Foot>
          <Button onClick={() => go('/earn/collect')}>{t`Collect it`}</Button>
          <TextButton onClick={() => letStay(true)}>{t`Leave it there`}</TextButton>
        </Foot>
      </Step>
    )
  }

  if (now === 'written' && all)
    return (
      <Step
        {...{ is: now, name, onBack: () => setNow('asks') }}
        title={t`Your new key`}
        says={t`Write it down, in this order. Your backup words stop when you leave.`}
      >
        <Written {...{ all, owner }} onDone={() => setNow('checking')} />
      </Step>
    )
  if (now === 'checking' && all)
    return (
      <Step
        {...{ is: now, name, onBack: () => setNow('written') }}
        title={t`Look at your paper`}
        says={t`Three of your words, to be sure they’re all there.`}
      >
        <Checked {...{ all, owner }} onDone={() => setNow('checked')} onAgain={() => setNow('written')} />
      </Step>
    )
  if (now === 'checked' && all)
    return (
      <Step
        {...{ is: now, name, onBack: busy ? undefined : () => setNow('written') }}
        art={
          <OneStrand is="none" {...{ owner }} name={whose}>
            <Page size={30} />
          </OneStrand>
        }
        title={t`Hand your address over?`}
        says={t`Only these new words will open it. Your passkey and backup words stop. It’s no longer quantum-safe.`}
      >
        <Foot wrong={online ? problem : offline()}>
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
        </Foot>
      </Step>
    )
  /** The same picture as in Safety, as it would be: everything cut but a new sheet of paper. */
  const then = ranked(keys)?.map((k): Strand => {
    const Of = markOf(k)
    return { id: k.key, is: 'off', mark: <Of size={20} />, name: k.name, note: t`Stops opening it` }
  })
  return (
    <Step
      {...{ is: now, name, onBack: back }}
      title={t`What happens if you leave`}
      says={t`It becomes a normal Stellar address again, and isn’t quantum-safe anymore. Few wallets can open it after us, so sending your money out is easier.`}
    >
      <Strands
        {...{ owner }}
        name={whose}
        of={
          then && [
            {
              ...{ id: 'new', is: 'none', mark: <Page size={20} /> },
              ...{ name: t`24 new words`, note: t`The only key it will have` },
            },
            ...then,
          ]
        }
      />
      <Foot>
        <Button onClick={() => open('/send')}>{t`Send my money instead`}</Button>
        <TextButton disabled={!all} onClick={() => setNow('written')}>
          {t`Leave with this address`}
        </TextButton>
      </Foot>
    </Step>
  )
}

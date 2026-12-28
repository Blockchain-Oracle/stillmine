/** Leaving for good: the address goes to a normal key, whose words are written down and checked first. */
import { t } from '@lingui/core/macro'
import { addressBehind } from '@stillmine/core/bring'
import { LEND } from '@stillmine/core/config'
import { hasAny } from '@stillmine/core/earn/check'
import { isRunning } from '@stillmine/core/flow'
import { fromUnits } from '@stillmine/core/money'
import { ltr } from '@stillmine/core/say'
import { IN_POOL } from '@stillmine/core/words'
import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { Page } from '../../icons/bold.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, usePool, useSaved, useWallet } from '../bindings.tsx'
import { useRewards } from '../earn/loan.ts'
import { useBack, useOpen, useWhileHere } from '../frame.tsx'
import { Figure } from '../gate/figure.tsx'
import { usePasskey } from '../outside.tsx'
import { brief, codeOf, Logo, offline, TextButton } from '../pieces.tsx'
import { Envelope } from './envelope.tsx'
import { type Listed, ranked, useKeys } from './keys.ts'
import { useNewWords } from './new-words.ts'
import { Checked, Written } from './sheet-of-words.tsx'
import { Step } from './step.tsx'
import { Mark, markOf } from './strands.tsx'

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

  // It belongs to the wallet they're leaving, so nobody could ever bring it home. Stellar is asked again at the end.
  if (hasAny(pool.data) || actions.some((a) => a.what.kind === 'earn' && isRunning(a)))
    return (
      <Step
        {...{ is: 'in-pool', onBack: back }}
        art={<Figure of={owner} lit />}
        title={IN_POOL.title}
        says={IN_POOL.text}
        acts={<Button onClick={() => go('/earn')}>{t`Go to Earn`}</Button>}
      />
    )

  // It can come late, so it's also asked right before the end.
  if (extra && !stays && (now === 'asks' || now === 'checked') && !busy) {
    const { reward } = LEND[network]
    const left = ltr(`${brief(fromUnits(extra))}\u00a0${codeOf(reward)}`)
    return (
      <Step
        {...{ is: 'reward', onBack: back }}
        art={
          <Figure lit>
            <Logo id={reward} code={codeOf(reward)} big />
          </Figure>
        }
        title={t`Collect ${left} first?`}
        says={t`The pool still has it for you. Once you leave, nobody can collect it.`}
        acts={
          <>
            <Button onClick={() => go('/earn/collect')}>{t`Collect it`}</Button>
            <TextButton onClick={() => letStay(true)}>{t`Leave it there`}</TextButton>
          </>
        }
      />
    )
  }

  if (now === 'written' && all)
    return (
      <Written
        {...{ all }}
        title={t`Your new key`}
        says={t`Write it down or copy it, in this order. Your backup words stop when you leave.`}
        onBack={() => setNow('asks')}
        onDone={() => setNow('checking')}
      />
    )
  if (now === 'checking' && all)
    return <Checked {...{ all }} onBack={() => setNow('written')} onDone={() => setNow('checked')} />
  if (now === 'checked' && all)
    return (
      <Step
        {...{ is: now, onBack: busy ? undefined : () => setNow('written') }}
        art={<Envelope is="in" owner={owner} name={whose} />}
        title={t`Hand your address over?`}
        says={t`Only these new words will open it. Your passkey and backup words stop. It’s no longer quantum-safe.`}
        wrong={online ? problem : offline()}
        acts={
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
        }
      />
    )
  return (
    <Step
      {...{ is: now, onBack: back }}
      art={<Opens of={owner} />}
      title={t`What happens if you leave`}
      says={t`It becomes a normal Stellar address again, and isn’t quantum-safe anymore. Few wallets can open it after us, so sending your money out is easier.`}
      acts={
        <>
          <Button onClick={() => open('/send')}>{t`Send my money instead`}</Button>
          <TextButton disabled={!all} onClick={() => setNow('written')}>
            {t`Leave with this address`}
          </TextButton>
        </>
      }
    >
      <Then keys={keys} />
    </Step>
  )
}

/** The lines let go of it, as they would. */
function Opens({ of }: { of: string }) {
  const [lit, setLit] = useState(true)
  useEffect(() => {
    const id = setTimeout(() => setLit(false), 1_400)
    return () => clearTimeout(id)
  }, [])
  return <Figure {...{ of, lit }} />
}

/** What opens it then, and what stops. */
function Then({ keys }: { keys: Listed[] | undefined }) {
  const stops = ranked(keys)
  return (
    <ul className="sf-list" aria-busy={!stops}>
      <li className="sf-row">
        <Mark is="on">
          <Page size={20} />
        </Mark>
        <span className="pk-what">
          <b>{t`24 new words`}</b>
          <small>{t`The only key it will have`}</small>
        </span>
      </li>
      {stops?.map((k) => {
        const Of = markOf(k)
        return (
          <li key={k.key} className="sf-row" data-stops>
            <Mark is="off">
              <Of size={20} />
            </Mark>
            <span className="pk-what">
              <b>{k.name}</b>
              <small>{t`Stops opening it`}</small>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

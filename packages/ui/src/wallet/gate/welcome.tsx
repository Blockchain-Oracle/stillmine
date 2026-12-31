/**
 * The first page. It opens as our icon, and the icon's two lines go on to tell what the wallet does, one thing at a time.
 * It goes round once and rests. A dot or a swipe goes to one of them, and from then on it waits.
 */
import { t } from '@lingui/core/macro'
import type { NetworkId } from '@stillmine/core/config'
import type { InkName } from '@stillmine/tokens'
import { type ReactNode, useEffect, useState } from 'react'
import { useNetwork } from '../bindings.tsx'
import { Gate } from './gate.tsx'
import type { TaleId } from './lines.ts'
import { Said, type Words } from './said.tsx'
import { Told } from './told.tsx'
import './welcome.css'

/** How long each stays. The first has the opening before it. */
const [STAYS, OPENS] = [5_200, 6_400]

interface Scene extends Words {
  id: TaleId
  ink: InkName
  /** What its dot is called. */
  name: string
}
/** Asked for while drawing, so they're in the language that's on. */
const scenes = (network: NetworkId): Scene[] => [
  {
    ...{ id: 'hello', ink: 'yellow', name: t`Your wallet` },
    title: t`No other Stellar\nwallet does this.`,
    says: t`Go long, bet on Bitcoin, copy a trade. On your own address, or a new one.`,
  },
  {
    ...{ id: 'long', ink: 'cobalt', name: t`Long or short` },
    title: t`Go long or short, up to 10×`,
    says:
      network === 'mainnet'
        ? t`On Lumens, from $1. You see the most you can lose before you slide.`
        : t`On 14 coins. You see the most you can lose before you slide.`,
  },
  {
    ...{ id: 'round', ink: 'yellow', name: t`Up or Down` },
    title: t`Bitcoin up or down, in five minutes`,
    says: t`If you’re right, the contract pays you by itself.`,
  },
  {
    ...{ id: 'copy', ink: 'indigo', name: t`Copy a trade` },
    title: t`See what others trade, and copy it`,
    says: t`You see what it costs now beside what they paid.`,
  },
  {
    ...{ id: 'safe', ink: 'teal', name: t`Quantum-safe` },
    title: t`Keep your Stellar address.\nMake it quantum-safe.`,
    says: t`Your old key is switched off, and your face or finger takes over.`,
  },
  {
    ...{ id: 'pay', ink: 'plum', name: t`Everything else` },
    title: t`Pay, swap, earn and borrow too`,
    says: t`Gas is on us. Always.`,
  },
]

export function Welcome({
  rests,
  unfolds,
  onBefore,
  onBack,
  side,
  acts,
}: {
  /** Something lies over it, so it doesn't go on. */
  rests?: boolean
  /** It's the first thing they see. */
  unfolds?: boolean
  /** The page they came with, which is the one before the first. */
  onBefore?: (() => void) | undefined
  onBack?: (() => void) | undefined
  side?: ReactNode
  acts: ReactNode
}) {
  const all = scenes(useNetwork())
  const [at, setAt] = useState(0)
  /** They chose one themselves, or it has been round once. */
  const [waits, setWaits] = useState(false)
  const goes = !rests && !waits
  useEffect(() => {
    if (!goes || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = setTimeout(
      () => {
        const next = (at + 1) % all.length
        setAt(next)
        if (!next) setWaits(true)
      },
      at || !unfolds ? STAYS : OPENS,
    )
    return () => clearTimeout(id)
  }, [goes, at, unfolds, all.length])
  const now = all[at]
  if (!now) return null
  const to = (next: number) => {
    setWaits(true)
    setAt((next + all.length) % all.length)
  }
  return (
    <Gate
      ink={now.ink}
      unfolds={unfolds}
      art={
        <div className="told-by">
          <Told now={now.id} opens={!!unfolds} />
        </div>
      }
      words={
        <>
          <div className="said-dots">
            {all.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={s.name}
                aria-current={i === at || undefined}
                onClick={() => to(i)}
              >
                <i />
              </button>
            ))}
          </div>
          <Said all={all} now={at} />
        </>
      }
      onBack={onBefore ?? onBack}
      onSlide={(by) => (at + by < 0 && onBefore ? onBefore() : to(at + by))}
      side={side}
      acts={acts}
    />
  )
}

/**
 * The first page. It opens as our icon, and the icon's two lines go on to tell what the wallet does, one thing at a time.
 * It goes round once and rests. A dot or a swipe goes to one of them, and from then on it waits.
 */
import { t } from '@lingui/core/macro'
import type { InkName } from '@stillmine/tokens'
import { type ReactNode, useEffect, useState } from 'react'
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
const scenes = (): Scene[] => [
  {
    ...{ id: 'hello', ink: 'yellow', name: t`Your wallet` },
    title: t`Keep your Stellar address.\nMake it quantum-safe.`,
    says: t`Or get a new one in about 20 seconds, with your face or finger.`,
  },
  {
    ...{ id: 'pay', ink: 'plum', name: t`Pay` },
    title: t`Pay anyone, and get paid`,
    says: t`With an address, a code or just a link.`,
  },
  {
    ...{ id: 'swap', ink: 'apricot', name: t`Swap` },
    title: t`Swap one coin for another`,
    says: t`Or bring dollars over from Ethereum, Base or Solana.`,
  },
  {
    ...{ id: 'earn', ink: 'teal', name: t`Earn` },
    title: t`Earn on what you keep`,
    says: t`You lend it through Blend. Rates change, and you can lose money.`,
  },
  {
    ...{ id: 'safe', ink: 'cobalt', name: t`Quantum-safe` },
    title: t`Only your passkey moves your money`,
    says: t`It’s quantum-safe, and our contract on Stellar checks it every time.`,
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
  const all = scenes()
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

/** A new device's own passkey for a wallet that's already there. */
import { t } from '@lingui/core/macro'
import type { Fresh } from '@stillmine/core/wallet'
import { useState } from 'react'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet } from '../bindings.tsx'
import type { usePasskey } from '../outside.tsx'
import { Wrong } from '../pieces-more.tsx'
import { Figure } from './figure.tsx'
import { Gate } from './gate.tsx'
import { Whose } from './whose.tsx'

/** Makes this device's own passkey, then reads it a second time. A browser wants a press for each. */
export function NewKey({
  title,
  say = t`This device gets a passkey of its own.`,
  owner,
  busy,
  problem,
  onBack,
  ask,
  onReady,
}: {
  title: string
  say?: string
  /** Missing while it's still being looked up. */
  owner: string | undefined
  busy: boolean
  problem: string | undefined
  onBack: () => void
  ask: ReturnType<typeof usePasskey>['ask']
  onReady: (fresh: Fresh) => void
}) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const [fresh, setFresh] = useState<Fresh>()
  return (
    <Gate
      step={fresh ? 'check' : 'make'}
      // It's quantum-safe already. This only opens one more door to it.
      of={owner}
      art={<Figure of={owner} lit={!!owner} badge={<FaceId size={30} />} />}
      under={owner ? <Whose owner={owner} /> : <span className="ghost gt-ghost" />}
      onBack={busy ? undefined : onBack}
      title={fresh ? t`Check your new passkey` : title}
      says={fresh ? t`Then this passkey opens it on this device.` : say}
      acts={
        <>
          <Wrong>{problem}</Wrong>
          <Button
            busy={busy}
            disabled={!owner || !online}
            onClick={() =>
              fresh
                ? onReady(fresh)
                : void ask('new-key', async () => setFresh(await wallet.makeKey(owner ?? '')))
            }
          >
            {!busy && <FaceId size={22} />} {fresh ? t`Check my passkey` : t`Make a passkey`}
          </Button>
        </>
      }
    />
  )
}

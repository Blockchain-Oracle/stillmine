/** A new device's own passkey for a wallet that's already there. */
import { t } from '@lingui/core/macro'
import type { Fresh } from '@stillmine/core/wallet'
import { useState } from 'react'
import { useAround } from '../../../data.tsx'
import { FaceId } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { BigAddress } from '../../address.tsx'
import { useAroundWallet } from '../../bindings.tsx'
import { Title } from '../../frame.tsx'
import type { usePasskey } from '../../outside.tsx'
import { Wrong } from '../../pieces.tsx'
import { Scene } from '../../scene.tsx'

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
  owner?: string
  busy: boolean
  problem?: string
  onBack: () => void
  ask: ReturnType<typeof usePasskey>['ask']
  onReady: (fresh: Fresh) => void
}) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const [fresh, setFresh] = useState<Fresh>()
  return (
    <Scene
      step={fresh ? 'check' : 'make'}
      state="locked"
      held={owner ? <BigAddress of={owner} /> : <span className="ghost sc-waits" data-for="address" />}
      onBack={busy ? undefined : onBack}
    >
      <Title className="sc-title">{fresh ? t`Check your new passkey` : title}</Title>
      <p className="sc-say">{fresh ? t`Then this passkey opens it on this device.` : say}</p>
      <div className="sc-foot">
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
          {fresh ? t`Check my passkey` : t`Make a passkey`} {!busy && <FaceId size={20} />}
        </Button>
      </div>
    </Scene>
  )
}

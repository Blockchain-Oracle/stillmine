/** A new device's own passkey for a wallet that's already there. */
import { t } from '@lingui/core/macro'
import type { Fresh } from '@stillmine/core/wallet'
import { useState } from 'react'
import { useAround } from '../data.tsx'
import { FaceId } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet } from './bindings.tsx'
import { Title } from './frame.tsx'
import { Around, type usePasskey } from './outside.tsx'
import { Wrong } from './pieces.tsx'
import { BigAddress, Rest } from './rest.tsx'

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
    <Around onBack={busy ? undefined : onBack}>
      <Rest>{owner ? <BigAddress of={owner} /> : undefined}</Rest>
      <Title>{fresh ? t`Check your new passkey` : title}</Title>
      <p className="wl-say">{fresh ? t`Then this passkey opens it on this device.` : say}</p>
      <div className="wl-foot">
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
    </Around>
  )
}

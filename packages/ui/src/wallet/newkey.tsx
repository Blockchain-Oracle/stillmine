/** A new device's own passkey for a wallet that's already there. */
import type { Fresh } from '@stillmine/core/wallet'
import { short } from '@stillmine/core/words'
import { useState } from 'react'
import { useAround } from '../data.tsx'
import { FaceId, Wallet } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet } from './bindings.tsx'
import { Title } from './frame.tsx'
import { Around, Mark, type usePasskey } from './outside.tsx'
import { Wrong } from './pieces.tsx'

/** Makes this device's own passkey, then reads it a second time. A browser wants a press for each. */
export function NewKey({
  title,
  say = 'This device gets a passkey of its own.',
  owner,
  busy,
  problem,
  onAgain,
  onBack,
  ask,
  onReady,
}: {
  title: string
  say?: string
  owner?: string
  busy: boolean
  problem?: string
  onAgain?: () => void
  onBack: () => void
  ask: ReturnType<typeof usePasskey>['ask']
  onReady: (fresh: Fresh) => void
}) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const [fresh, setFresh] = useState<Fresh>()
  return (
    <Around onBack={busy ? undefined : onBack}>
      <Mark>{fresh ? <FaceId size={26} /> : <Wallet size={26} />}</Mark>
      <Title className="wl-title !mt-5">{fresh ? 'Once more, to be sure' : title}</Title>
      <p className="wl-say">
        {fresh ? 'Then this passkey opens it on this device.' : `${owner ? `${short(owner)}. ` : ''}${say}`}
      </p>
      <div className="wl-foot">
        <Wrong>{problem}</Wrong>
        {onAgain ? (
          <Button onClick={onAgain}>Look again</Button>
        ) : (
          <Button
            busy={busy}
            disabled={!owner || !online}
            onClick={() =>
              fresh
                ? onReady(fresh)
                : void ask('new-key', async () => setFresh(await wallet.makeKey(owner ?? '')))
            }
          >
            {fresh ? 'Check my passkey' : 'Make a passkey'} {!busy && <FaceId size={20} />}
          </Button>
        )}
      </div>
    </Around>
  )
}

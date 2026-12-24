import { isAddress } from '@stillmine/core/address'
import type { NetworkId } from '@stillmine/core/config'
import { useState } from 'react'
import { Balance } from './balance.tsx'

/** An account we locked while testing: its old key has no say left. Something real to read before you paste yours. */
const LOCKED = 'GDOLK63EHVEXVAY6TWZ7EHCEVORMTZ5WHCCACSCMX3MJVXBDVFUAZH72'

/** Reads any address, live. The same screen on the website and in the extension. */
export function CheckAddress() {
  const [network, setNetwork] = useState<NetworkId>('testnet')
  const [text, setText] = useState(LOCKED)
  const address = text.trim()
  const good = isAddress(address)
  return (
    <section className="grid gap-4">
      <div role="tablist" aria-label="Network" className="flex gap-4 text-button">
        {(['testnet', 'mainnet'] as const).map((n) => (
          <button
            key={n}
            type="button"
            role="tab"
            aria-selected={n === network}
            onClick={() => setNetwork(n)}
            className={n === network ? 'text-ink' : 'text-soft'}
          >
            {n === 'testnet' ? 'Testnet' : 'Mainnet'}
          </button>
        ))}
      </div>
      <label className="grid gap-1">
        <span className="text-soft text-small">Stellar address</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-invalid={!good}
          className="h-10 w-full truncate rounded-chip bg-fill px-3 font-mono text-small"
        />
      </label>
      {good ? (
        <Balance key={`${network}${address}`} network={network} address={address} />
      ) : (
        <p role="alert" className="text-ask-ink">
          That isn’t a Stellar address. Check for a missing or wrong letter.
        </p>
      )}
    </section>
  )
}

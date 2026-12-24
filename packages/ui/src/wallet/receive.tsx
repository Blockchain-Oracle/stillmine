import { FIRST_COINS } from '@stillmine/core/config'
import { useMemo, useState } from 'react'
import { encode } from 'uqr'
import { ArrowDown } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useHome, useNews, useSaved } from './bindings.tsx'
import { Page } from './frame.tsx'
import { brief, CopyButton, fromWhom, Whole } from './pieces.tsx'

const list = new Intl.ListFormat('en-US')

/** Works offline: everything on it is already here. */
export function ReceivePage() {
  const { owner, network, place } = useSaved()
  const { data } = useHome()
  const news = useNews()
  // Anything the address hasn't added is refused by Stellar, so only what it holds is promised.
  const codes = data?.opened
    ? data.coins.map((c) => c.code)
    : FIRST_COINS[network].map((id) => (id === 'native' ? 'XLM' : (id.split(':')[0] ?? id)))
  // Where they came from, when it wasn't Home.
  const [from] = useState(() => (window.history.state === '/activity' ? '/activity' : '/'))
  const share = 'share' in navigator
  return (
    <Page title="Receive" back={from}>
      <p className="wl-say" role="status">
        {news ? (
          <span className="wl-news flex items-center gap-1.5">
            <ArrowDown size={18} />+{brief(news.amount)} {news.code} from {fromWhom(news)}
          </span>
        ) : place.friendbot ? (
          'Test money only, on Stellar’s test network.'
        ) : (
          `Only send ${list.format(codes)} here, on Stellar.`
        )}
      </p>
      <Code text={owner} />
      <p className="mx-auto max-w-72 text-center">
        <Whole of={owner} />
      </p>
      <div className={share ? 'wl-foot wl-both' : 'wl-foot'}>
        <CopyButton text={owner} half={share} />
        {share && (
          // Closing the share menu isn't a mistake, so it says nothing.
          <Button quiet onClick={() => void navigator.share({ text: owner }).catch(() => undefined)}>
            Share
          </Button>
        )}
      </div>
    </Page>
  )
}

/** Always dark on light, in the dark theme too: some cameras can't read the reverse. */
function Code({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const { data, size } = encode(text, { ecc: 'M', border: 0 })
    const path = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')
    return { path, size }
  }, [text])
  return (
    <div className="wl-code" role="img" aria-label="Code for your address">
      <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true">
        <path d={path} fill="currentColor" />
      </svg>
    </div>
  )
}

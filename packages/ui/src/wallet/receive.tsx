import { FIRST_COINS } from '@stillmine/core/config'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { ArrowDown } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useCalled, useHome, useNews, useSaved } from './bindings.tsx'
import { Code } from './code.tsx'
import { Page } from './frame.tsx'
import { brief, CopyButton, fromWhom, TextButton, Whole } from './pieces.tsx'

const list = new Intl.ListFormat('en-US')

/** Works offline: everything on it is already here. */
export function ReceivePage() {
  const { owner, network, place } = useSaved()
  const { data } = useHome()
  const news = useNews()
  const called = useCalled()
  const [, go] = useLocation()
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
            <ArrowDown size={18} />+{brief(news.amount)} {news.code} from {fromWhom(news, called)}
          </span>
        ) : place.friendbot ? (
          'Test money only, on Stellar’s test network.'
        ) : (
          `Only send ${list.format(codes)} here, on Stellar.`
        )}
      </p>
      <Code text={owner} name="Code for your address" />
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
        {data?.opened && (
          <span className={share ? 'col-span-2 grid' : 'grid'}>
            <TextButton onClick={() => go('/receive/ask')}>Ask for an amount</TextButton>
          </span>
        )}
      </div>
    </Page>
  )
}

import { t } from '@lingui/core/macro'
import { FIRST_COINS } from '@stillmine/core/config'
import { listed, ltr } from '@stillmine/core/say'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { ArrowDown } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useCalled, useHome, useNews, useSaved } from './bindings.tsx'
import { Code } from './code.tsx'
import { Page, usePanel } from './frame.tsx'
import { brief, CopyButton, fromWhom, TextButton, Whole } from './pieces.tsx'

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
  // Beside Home it's always there, so there's nothing to go back from.
  const { beside, quiet } = usePanel()
  return (
    <Page title={t`Receive`} back={beside ? undefined : from}>
      <p className="wl-say" role="status">
        {news ? (
          <span className="wl-news flex items-center gap-1.5">
            <ArrowDown size={18} />
            {t`${ltr(`+${brief(news.amount)} ${news.code}`)} from ${fromWhom(news, called)}`}
          </span>
        ) : place.friendbot ? (
          t`Test money only.`
        ) : (
          t`Only ${listed(codes)}, on Stellar.`
        )}
      </p>
      <Code text={owner} name={t`Code for your address`} />
      <p className="mx-auto max-w-72 text-center">
        <Whole of={owner} />
      </p>
      <div className={share ? 'wl-foot wl-both' : 'wl-foot'}>
        <CopyButton text={owner} half={share} quiet={quiet} />
        {share && (
          // Closing the share menu isn't a mistake, so it says nothing.
          <Button quiet onClick={() => void navigator.share({ text: owner }).catch(() => undefined)}>
            {t`Share`}
          </Button>
        )}
        {/* Its place is kept while that's being read, so nothing jumps when it comes. */}
        {data?.opened !== false && (
          <span className={`${share ? 'col-span-2 grid' : 'grid'} ${data ? '' : 'invisible'}`}>
            <TextButton onClick={() => go('/receive/ask')}>{t`Ask for an amount`}</TextButton>
          </span>
        )}
      </div>
    </Page>
  )
}

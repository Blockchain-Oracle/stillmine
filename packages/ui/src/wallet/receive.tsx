/** Their address, to show or to send, with the money it brings right above it. It works offline too. */

import { t } from '@lingui/core/macro'
import { FIRST_COINS } from '@stillmine/core/config'
import { listed } from '@stillmine/core/say'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { WifiOff } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { Came } from './balance.tsx'
import { useHome, useNews, useSaved } from './bindings.tsx'
import { Code } from './code.tsx'
import { Title, useBack, useWide } from './frame.tsx'
import { CopyButton, codeOf, TextButton, Whole } from './pieces.tsx'
import { useStands } from './protection/own.tsx'
import { Scene } from './scene.tsx'
import { MoneyAt } from './theirs-money.tsx'

export function ReceivePage() {
  const { owner, network, name } = useSaved()
  const { data } = useHome()
  const { online } = useAround()
  const state = useStands()
  const news = useNews()
  const back = useBack()
  const wide = useWide()
  const [, go] = useLocation()
  // Anything the address hasn't added is refused by Stellar, so only what it holds is promised.
  const codes = data?.opened ? data.coins.map((c) => c.code) : FIRST_COINS[network].map(codeOf)
  return (
    <Scene
      {...{ state }}
      above={name}
      says={state ? undefined : ''}
      held={<MoneyAt {...{ network, owner }} />}
      chip={news ? <Came of={news} /> : online ? undefined : <Offline />}
      onBack={back}
    >
      <Title className="sc-title">{t`Your address`}</Title>
      {/* An exchange always asks for a memo, and somebody without one doesn't dare to go on. */}
      <p className="sc-say">
        {codes.length > 4
          ? t`Only coins you’ve added, on Stellar. No memo needed.`
          : t`Only ${listed([...new Set(codes)])}, on Stellar. No memo needed.`}
      </p>
      <Code text={owner} name={t`Code for your address`} />
      <p className="sc-address">
        <Whole of={owner} />
      </p>
      <div className="sc-foot">
        <Give text={owner} />
        {/* Its place is kept while that's being read, so nothing jumps when it comes. */}
        {data?.opened !== false && (
          <span className={data ? 'sc-pairs' : 'sc-pairs invisible'}>
            <TextButton
              onClick={() => go('/receive/ask', { state: { from: '/receive' } })}
            >{t`Ask for an amount`}</TextButton>
            {/* On a phone it's one of Home's round buttons. */}
            {wide && <TextButton onClick={() => go('/add')}>{t`Add money from elsewhere`}</TextButton>}
          </span>
        )}
      </div>
    </Scene>
  )
}

/** The code still works, but this page can't tell them when they're paid. */
export const Offline = () => (
  <span className="sc-chip" role="status">
    <WifiOff size={18} />
    <span>{t`You’re offline. This still works.`}</span>
  </span>
)

/** What they hand over: their address, or a `link`. A finger shares it, and at a keyboard it's pasted. */
export function Give({ text, link }: { text: string; link?: boolean }) {
  const [can, setCan] = useState('share' in navigator && matchMedia('(pointer: coarse)').matches)
  if (!can) return <CopyButton {...{ text, link }} />
  const share = async () => {
    try {
      await navigator.share(link ? { url: text } : { text })
    } catch (e) {
      // Closing the menu isn't a mistake, so it says nothing. A browser that won't share leaves them copying.
      if ((e as Error).name !== 'AbortError') setCan(false)
    }
  }
  return (
    <div className="sc-two">
      <CopyButton {...{ text, link }} half quiet />
      <Button onClick={() => void share()}>{t`Share`}</Button>
    </div>
  )
}

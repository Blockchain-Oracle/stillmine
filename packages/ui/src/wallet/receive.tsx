import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { Button } from '../parts.tsx'
import { CopyButton } from './pieces-more.tsx'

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

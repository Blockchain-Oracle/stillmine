/** Three things worth knowing, the first time Home opens. They wait in the page, and cover nothing. */
import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useSaved } from './bindings.tsx'
import type { Need } from './need.tsx'

const KEY = 'stillmine-tips'
const TIPS = [
  {
    get title() {
      return t`Your passkey opens this wallet`
    },
    get text() {
      return t`Save backup words, in case you lose it.`
    },
  },
  {
    get title() {
      return t`Every payment asks for it`
    },
    get text() {
      return t`Your face, finger or passcode, every time.`
    },
  },
  {
    get title() {
      return t`Sending is free`
    },
    get text() {
      return t`We pay Stellar’s fee for you.`
    },
  },
]

const seen = () => {
  try {
    return localStorage.getItem(KEY) === 'seen'
  } catch {
    return true
  }
}

/** The one they haven't read yet. Not before they have a backup: that's asked for first. */
export function useTip(): Need | undefined {
  const [at, setAt] = useState(() => (seen() ? TIPS.length : 0))
  const { words } = useSaved()
  const tip = TIPS[at]
  if (!tip || !words) return undefined
  const last = at === TIPS.length - 1
  return {
    ...{ id: `tip-${at}`, title: tip.title, text: tip.text, does: last ? t`Got it` : t`Next` },
    go: () => {
      setAt(at + 1)
      if (last) localStorage.setItem(KEY, 'seen')
    },
  }
}

/** Three things worth knowing, the first time Home opens. They wait in the page, and cover nothing. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useState } from 'react'
import { useSaved } from './bindings.tsx'

const KEY = 'stillmine-tips'
const TIPS = [
  {
    get title() {
      return t`Your passkey opens this wallet`
    },
    get text() {
      return t`Save your backup words in case you lose it.`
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
      return t`We pay Stellar’s fee. A little XLM stays behind.`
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

export function Tips({ late }: { late?: boolean }) {
  const [at, setAt] = useState(() => (seen() ? TIPS.length : 0))
  const { words } = useSaved()
  const tip = TIPS[at]
  if (!tip) return null
  const to = (next: number) => {
    setAt(next)
    if (next >= TIPS.length) localStorage.setItem(KEY, 'seen')
  }
  const last = at === TIPS.length - 1
  // Somebody who just came back with their words doesn't need telling to save them.
  const text = at === 0 && words === 'saved' ? t`Your backup words do too.` : tip.text
  return (
    <section className={`wl-tip ${late ? 'wl-late' : ''}`} aria-label={t`Tip ${at + 1} of ${TIPS.length}`}>
      <div aria-live="polite">
        <h2>{tip.title}</h2>
        <p>{text}</p>
      </div>
      <footer>
        <span aria-hidden="true">
          <Trans>
            {at + 1} of {TIPS.length}
          </Trans>
        </span>
        {!last && (
          <button type="button" onClick={() => to(TIPS.length)}>
            <Trans>Skip</Trans>
          </button>
        )}
        <button type="button" className="wl-pill" onClick={() => to(at + 1)}>
          {last ? t`Got it` : t`Next`}
        </button>
      </footer>
    </section>
  )
}

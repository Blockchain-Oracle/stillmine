/** Three things worth knowing, the first time Home opens. They wait in the page, and cover nothing. */
import { useState } from 'react'

const KEY = 'stillmine-tips'
const TIPS = [
  {
    title: 'Your passkey is the only key',
    text: 'If it’s deleted, nobody can open this wallet.',
  },
  {
    title: 'Every payment asks for it',
    text: 'An unlocked device isn’t enough. It needs your face, your finger or your passcode.',
  },
  {
    title: 'Sending is free',
    text: 'We pay Stellar’s fee for you. A little XLM has to stay behind.',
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
  const tip = TIPS[at]
  if (!tip) return null
  const to = (next: number) => {
    setAt(next)
    if (next >= TIPS.length) localStorage.setItem(KEY, 'seen')
  }
  const last = at === TIPS.length - 1
  return (
    <section className={`wl-tip ${late ? 'wl-late' : ''}`} aria-label={`Tip ${at + 1} of ${TIPS.length}`}>
      <div aria-live="polite">
        <h2>{tip.title}</h2>
        <p>{tip.text}</p>
      </div>
      <footer>
        <span aria-hidden="true">
          {at + 1} of {TIPS.length}
        </span>
        {!last && (
          <button type="button" onClick={() => to(TIPS.length)}>
            Skip
          </button>
        )}
        <button type="button" className="wl-pill" onClick={() => to(at + 1)}>
          {last ? 'Got it' : 'Next'}
        </button>
      </footer>
    </section>
  )
}

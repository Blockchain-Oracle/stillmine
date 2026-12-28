/** One wallet in three places, in the colour of whichever address they press. All eight are real ones on Testnet. */
import { t } from '@lingui/core/macro'
import { ArrowRight } from '@stillmine/ui/icons/more'
import { drawn } from '@stillmine/ui/shape'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'wouter'
import { Browser, Phone, Popup } from '../devices.tsx'
import type { Pics } from '../pic.tsx'
import inks from './inks.json'

type Ink = keyof typeof inks
const files = import.meta.glob<string>('../pics/{web,pop,phone}-*.webp', { eager: true, import: 'default' })
const both = (kind: string, ink: Ink): Pics => [
  files[`../pics/${kind}-${ink}.webp`] as string,
  files[`../pics/${kind}-${ink}-dark.webp`] as string,
]
/** Their pictures are here before they press. */
const wants = (ink: Ink) => {
  const dark = document.documentElement.dataset.theme === 'dark' ? 1 : 0
  for (const kind of ['web', 'pop', 'phone']) new Image().src = both(kind, ink)[dark]
}

export function Places() {
  const [ink, setInk] = useState<Ink>('cobalt')
  const desk = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  // The extension opens once they can see the window.
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e?.isIntersecting && setOpen(true), { threshold: 0.45 })
    watch.observe(desk.current as HTMLElement)
    return () => watch.disconnect()
  }, [])
  return (
    <section className="places" id="places" data-place={ink}>
      <h2>{t`On the web, in Chrome and on your phone.`}</h2>
      <div
        ref={desk}
        className="desk trio"
        data-ink={ink}
        data-open={open || undefined}
        role="img"
        aria-label={t`Stillmine in a browser, as a Chrome extension and on a phone`}
      >
        <Browser of={both('web', ink)} />
        <Popup of={both('pop', ink)} />
        <Phone of={both('phone', ink)} />
      </div>
      <fieldset className="faces">
        <legend className="sr-only">{t`Every address has its own colour and pattern`}</legend>
        {(Object.entries(inks) as [Ink, string][]).map(([i, address]) => (
          <button
            key={i}
            type="button"
            data-ink={i}
            aria-pressed={i === ink}
            aria-label={`${address.slice(0, 4)}…${address.slice(-4)}`}
            onPointerEnter={() => wants(i)}
            onClick={() => setInk(i)}
          >
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <path d={drawn(address, false, false)} />
            </svg>
          </button>
        ))}
      </fieldset>
      <Link className="places-try" href="/try">
        {t`Try ours, it’s live`}
        <ArrowRight size={19} />
      </Link>
    </section>
  )
}

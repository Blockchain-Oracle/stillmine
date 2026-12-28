/** Light or dark: they pull the cord that hangs from the header, or press it. Light until they do. */
import { t } from '@lingui/core/macro'
import { opensFrom } from '@stillmine/ui/opens'
import { isDark, setTheme } from '@stillmine/ui/theme'
import { useEffect, useRef } from 'react'
import { type Hung, hangs } from './hangs.ts'
import { useDark } from './pic.tsx'

export default function Cord() {
  const cord = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLButtonElement>(null)
  const hung = useRef<Hung>(null)
  const dark = useDark()
  useEffect(() => {
    const it = hangs(cord.current as HTMLElement, () => {
      const lamp = knob.current?.firstElementChild as HTMLElement
      void opensFrom(lamp, () => setTheme(isDark() ? 'light' : 'dark'))
    })
    hung.current = it
    return it.stop
  }, [])
  return (
    <div ref={cord} className="cord">
      <svg aria-hidden="true">
        <path />
        <path className="cord-other" />
        <path />
      </svg>
      <button
        ref={knob}
        type="button"
        role="switch"
        aria-checked={dark}
        aria-label={t`Dark`}
        onClick={() => hung.current?.tug()}
      >
        <span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <mask id="moon">
              <path d="M0 0h24v24H0z" fill="#fff" />
              <circle className="light-bite" cx="24" cy="4" r="6.4" fill="#000" />
            </mask>
            <circle className="light-sun" cx="12" cy="12" r="5" mask="url(#moon)" />
            <path
              className="light-rays"
              d="M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7"
            />
          </svg>
        </span>
      </button>
    </div>
  )
}

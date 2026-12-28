/** The end of the page: a face that's anybody's until it's theirs, and where else to go. */
import { t } from '@lingui/core/macro'
import { DOCS, SOURCE } from '@stillmine/core/config'
import { LANGUAGES } from '@stillmine/core/say'
import { type LanguageChoice, pickedLanguage, pickLanguage } from '@stillmine/ui'
import { ChevronDown, Globe } from '@stillmine/ui/icons/few'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Name } from './head.tsx'
import { Start } from './start.tsx'

/** The first page of the wallet begins as this does, so somebody who saw it here isn't shown it again. */
const Told = lazy(() => import('@stillmine/ui/told').then((m) => ({ default: m.Told })))

export const End = () => (
  <section className="nd">
    <div className="nd-last" data-ink="yellow">
      <Opens />
      <div>
        <h2>{t`Every address has a face of its own. Come and see yours.`}</h2>
        <p>{t`Make a new wallet in about twenty seconds, or bring the address you have.`}</p>
        <Start />
      </div>
    </div>
    <footer>
      <Name />
      <a href={DOCS}>{t`How it works`}</a>
      <a href={`${DOCS}/use/extension`}>{t`Chrome extension`}</a>
      <a href={SOURCE}>{t`Source code`}</a>
      <a href={`${DOCS}/check/privacy`}>{t`Privacy`}</a>
      <a href="/credits.txt">{t`Credits`}</a>
      <Languages />
    </footer>
  </section>
)

/** Our icon. It winds open when it comes in sight. */
function Opens() {
  const box = useRef<HTMLSpanElement>(null)
  const [here, setHere] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e?.isIntersecting && setHere(true), { threshold: 0.3 })
    if (box.current) watch.observe(box.current)
    return () => watch.disconnect()
  }, [])
  return (
    <span ref={box} className="nd-face" data-face-here="open">
      <Suspense>{here && <Told now="hello" opens />}</Suspense>
    </span>
  )
}

/** The same choice as in the wallet's settings, and it stays when they go on to it. */
function Languages() {
  const [lost, setLost] = useState(false)
  const pick = (l: LanguageChoice) => {
    setLost(false)
    pickLanguage(l).catch(() => setLost(true))
  }
  return (
    <label className="nd-language">
      <Globe size={20} />
      <span className="sr-only">{t`Language`}</span>
      <select
        defaultValue={pickedLanguage() ?? 'device'}
        onChange={(e) => pick(e.target.value as LanguageChoice)}
      >
        <option value="device">{t`Same as my device`}</option>
        {Object.entries(LANGUAGES).map(([l, { name }]) => (
          <option key={l} value={l}>
            {name}
          </option>
        ))}
      </select>
      <ChevronDown size={18} />
      {lost && <span role="alert">{t`Couldn’t load that language.`}</span>}
    </label>
  )
}

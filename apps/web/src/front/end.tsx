/** The end of the page: a field where whoever reads it switches the old key off themselves, and where else to go. */
import { t } from '@lingui/core/macro'
import { DOCS, SOURCE } from '@stillmine/core/config'
import { LANGUAGES } from '@stillmine/core/say'
import { type LanguageChoice, pickedLanguage, pickLanguage } from '@stillmine/ui'
import { ChevronDown, Globe } from '@stillmine/ui/icons/few'
import { useState } from 'react'
import { Start } from './stage.tsx'

export function End() {
  const [on, setOn] = useState(true)
  return (
    <section className="fp-end" data-lit={on ? 'off' : 'on'}>
      <span className="fp-light" aria-hidden="true" />
      <div className="fp-last">
        <h2>
          <Either {...{ on }} is={t`Your old key is on.`} was={t`Your old key is off.`} />
        </h2>
        <button
          type="button"
          role="switch"
          className="fp-switch"
          aria-checked={on}
          aria-label={t`Your old key`}
          onClick={() => setOn(!on)}
        >
          <span />
        </button>
        <p>
          <Either
            {...{ on }}
            is={t`A big enough quantum computer could work it out from your address. None can today.`}
            was={t`Now nobody can pay with it, whoever works it out. That’s what Stillmine does.`}
          />
        </p>
        <Start />
      </div>
      <footer className="fp-foot">
        <span className="fp-name">Stillmine</span>
        <a href={DOCS}>{t`How it works`}</a>
        <a href={`${DOCS}/use/extension`}>{t`Browser extension`}</a>
        <a href={SOURCE}>{t`Source code`}</a>
        <a href={`${DOCS}/check/privacy`}>{t`Privacy`}</a>
        <a href="/credits.txt">{t`Credits`}</a>
        <Languages />
      </footer>
    </section>
  )
}

/** Both keep their room, so nothing moves when it's switched, however long a language makes them. */
const Either = ({ on, is, was }: { on: boolean; is: string; was: string }) => (
  <span className="fp-either" aria-live="polite">
    <span aria-hidden={!on} data-here={on || undefined}>
      {is}
    </span>
    <span aria-hidden={on} data-here={!on || undefined}>
      {was}
    </span>
  </span>
)

/** The same choice as in the wallet's settings, and it stays when they go on to it. */
function Languages() {
  const [lost, setLost] = useState(false)
  const pick = (l: LanguageChoice) => {
    setLost(false)
    pickLanguage(l).catch(() => setLost(true))
  }
  return (
    <label className="fp-language">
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

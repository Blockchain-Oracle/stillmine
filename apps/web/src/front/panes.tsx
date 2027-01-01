/** What the header opens into: everywhere they can have Stillmine, and every language it speaks. */
import { t } from '@lingui/core/macro'
import { ANDROID, DOCS, RELEASES } from '@stillmine/core/config/links'
import { LANGUAGES, type Language, language, locale } from '@stillmine/core/say'
import { pickLanguage, readyLanguage } from '@stillmine/ui'
import { Check } from '@stillmine/ui/icons/few'
import { SPOKEN } from '@stillmine/ui/logos/flags/spoken'
import { opensFrom } from '@stillmine/ui/opens'
import { type MouseEvent, type ReactNode, useState } from 'react'
import { Link } from 'wouter'
import { wallet } from '../at.ts'
import type { Shown } from './head.tsx'
import chrome from './logos/chrome.svg'
import { useStart } from './start.tsx'

const Globe = () => (
  <svg className="gl" data-line viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9.2" />
    <path d="M2.8 12h18.4M12 2.8c2.7 2.6 4 5.7 4 9.2s-1.3 6.6-4 9.2c-2.7-2.6-4-5.7-4-9.2s1.3-6.6 4-9.2z" />
  </svg>
)
const Book = () => (
  <svg className="gl" data-line viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zm0 0v14" />
  </svg>
)
const Film = () => (
  <svg className="gl" data-line viewBox="0 0 24 24" aria-hidden="true">
    <rect x="2.8" y="4.8" width="18.4" height="14.4" rx="3.6" />
    <path d="M10 9v6l5-3z" />
  </svg>
)
interface Place {
  id: Shown
  logo: ReactNode
  name: string
  says: string
  to: string
}
/** Everywhere they can have it. What stands beside the rows shows the one they point at. */
export function Get(p: { at: Shown; setAt: (at: Shown) => void; done: () => void; children: ReactNode }) {
  const start = useStart()
  const places: Place[] = [
    { ...{ id: 'web', logo: <Globe />, name: t`Website` }, says: t`Nothing to install`, to: wallet },
    {
      ...{ id: 'chrome', logo: <img className="gl" src={chrome} alt="" />, name: t`Chrome extension` },
      ...{ says: t`Install it from a file, in three steps`, to: `${DOCS}/use/extension` },
    },
    {
      ...{ id: 'iphone', logo: <span className="gl" data-logo="apple" />, name: 'iPhone' },
      ...{ says: t`The newest build, for Apple’s Simulator`, to: RELEASES },
    },
    {
      ...{ id: 'android', logo: <span className="gl" data-logo="android" />, name: 'Android' },
      ...{ says: t`Download the app`, to: ANDROID },
    },
  ]
  return (
    <>
      <div className="shows" data-at={p.at}>
        {p.children}
      </div>
      <ul>
        {places.map(({ id, logo, name, says, to }) => (
          <li key={id}>
            <a
              href={to}
              data-now={id === p.at || undefined}
              onPointerEnter={(e) => e.pointerType === 'mouse' && p.setAt(id)}
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && p.setAt(id)}
              onClick={(e) => {
                p.done()
                if (id === 'web') void start(e)
              }}
            >
              {logo}
              <span>
                <b>{name}</b>
                <small>{says}</small>
              </span>
            </a>
          </li>
        ))}
        <li className="thin">
          <Link href="/demo" onClick={p.done}>
            <Film />
            <span>
              <b>{t({ message: 'Demo', comment: 'The page with our video' })}</b>
              <small>{t`Watch it in one minute`}</small>
            </span>
          </Link>
        </li>
        <li className="thin">
          <a href={DOCS} onClick={p.done}>
            <Book />
            <span>
              <b>{t`Docs`}</b>
              <small>{t`How it works, step by step`}</small>
            </span>
          </a>
        </li>
      </ul>
    </>
  )
}

/** Each in its own words, so whoever is lost in this one finds theirs. The page opens again out of the flag they press. */
export function Languages({ done }: { done: () => void }) {
  const now = language()
  const [busy, setBusy] = useState<Language>()
  const [lost, setLost] = useState(false)
  const inThis = new Intl.DisplayNames(locale(), { type: 'language' })
  const pick = async (e: MouseEvent<HTMLElement>, l: Language) => {
    const flag = e.currentTarget.firstElementChild as HTMLElement
    if (l === now) return done()
    setBusy(l)
    setLost(false)
    try {
      await readyLanguage(l)
      await opensFrom(flag, () => pickLanguage(l))
    } catch {
      setLost(true)
    }
    setBusy(undefined)
  }
  return (
    <>
      <ul>
        {(Object.keys(LANGUAGES) as Language[]).map((l) => (
          <li key={l}>
            <button
              type="button"
              lang={l}
              aria-current={l === now || undefined}
              data-busy={l === busy || undefined}
              onClick={(e) => void pick(e, l)}
            >
              <img className="flag" src={SPOKEN[l]} alt="" />
              <span>
                <b>{LANGUAGES[l].name}</b>
                <small lang={now}>{inThis.of(l)}</small>
              </span>
              {l === now && <Check size={22} />}
            </button>
          </li>
        ))}
      </ul>
      {lost && <p role="alert">{t`Couldn’t load that language.`}</p>}
    </>
  )
}

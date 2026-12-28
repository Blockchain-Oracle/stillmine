/** The bar on top: the light, where to get it, and the way in. */
import { t } from '@lingui/core/macro'
import { DOCS, SOURCE } from '@stillmine/core/config'
import { ChevronDown } from '@stillmine/ui/icons/few'
import { isDark, setTheme } from '@stillmine/ui/theme'
import { type MouseEvent, useState } from 'react'
import { flushSync } from 'react-dom'
import home from './places/home.webp'
import homeDark from './places/home-dark.webp'
import wide from './places/wide.webp'
import wideDark from './places/wide-dark.webp'
import { calm, Start, useStart } from './start.tsx'

export const Name = () => (
  <span className="fr-name">
    <img src="/mark.svg" alt="" width={30} height={30} />
    Stillmine
  </span>
)

export const Head = () => (
  <header className="hd">
    <a href="/" aria-label="Stillmine">
      <Name />
    </a>
    <nav>
      <button type="button" className="hd-word" popoverTarget="get">
        {t`Get Stillmine`}
        <ChevronDown size={18} />
      </button>
      <a className="hd-word" href={DOCS}>{t`Docs`}</a>
      <Light />
      <Start small>{t`Open wallet`}</Start>
    </nav>
    <Get />
  </header>
)

/** The other light comes out of the button, as far as the corners. */
function Light() {
  const [dark, setDark] = useState(isDark)
  const turn = (e: MouseEvent<HTMLElement>) => {
    const change = () => {
      setTheme(dark ? 'light' : 'dark')
      setDark(!dark)
    }
    if (calm() || !document.startViewTransition) return change()
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect()
    const { dataset, style } = document.documentElement
    style.setProperty('--x', `${left + width / 2}px`)
    style.setProperty('--y', `${top + height / 2}px`)
    dataset.goes = 'light'
    const over = () => void delete dataset.goes
    document.startViewTransition(() => flushSync(change)).finished.then(over, over)
  }
  return (
    <button
      type="button"
      role="switch"
      className="hd-light"
      aria-checked={dark}
      aria-label={t`Dark`}
      onClick={turn}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <mask id="moon">
          <path d="M0 0h24v24H0z" fill="#fff" />
          <circle className="hd-bite" cx="24" cy="4" r="6.4" fill="#000" />
        </mask>
        <circle className="hd-sun" cx="12" cy="12" r="5" mask="url(#moon)" />
        <path
          className="hd-rays"
          d="M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7"
        />
      </svg>
    </button>
  )
}

/** One picture of the wallet, in four bodies: the one of the row they point at. */
function Get() {
  const [at, setAt] = useState('web')
  const start = useStart()
  const places = [
    { id: 'web', name: t`Website`, says: t`Nothing to install`, to: '/app', go: start },
    {
      ...{ id: 'chrome', name: t`Chrome extension` },
      ...{ says: t`Install it from a file, in three steps`, to: `${DOCS}/use/extension` },
    },
    { id: 'iphone', name: 'iPhone', says: t`From the source code`, to: SOURCE },
    { id: 'android', name: 'Android', says: t`From the source code`, to: SOURCE },
  ]
  return (
    <div id="get" popover="auto" className="gm">
      <div className="gm-shows" data-at={at} aria-hidden="true">
        <span className="gm-body">
          <img className="gm-wide" data-light src={wide} alt="" loading="lazy" />
          <img className="gm-wide" data-dark src={wideDark} alt="" loading="lazy" />
          <img data-light src={home} alt="" loading="lazy" />
          <img data-dark src={homeDark} alt="" loading="lazy" />
        </span>
      </div>
      <ul>
        {places.map(({ id, name, says, to, go }) => (
          <li key={id}>
            <a
              href={to}
              data-now={id === at || undefined}
              onPointerEnter={() => setAt(id)}
              onFocus={() => setAt(id)}
              onClick={go}
            >
              <b>{name}</b>
              <span>{says}</span>
            </a>
          </li>
        ))}
        <li>
          <small>{t`The apps aren’t in the stores yet.`}</small>
        </li>
      </ul>
    </div>
  )
}

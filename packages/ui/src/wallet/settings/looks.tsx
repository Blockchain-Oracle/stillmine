/** Light or dark, chosen from pictures of their own Home, and how long it stays open without them. */
import { plural, t } from '@lingui/core/macro'
import { LOCKS, type Prefs } from '@stillmine/core/prefs'
import { locale } from '@stillmine/core/say'
import { tokens } from '@stillmine/tokens'
import { inks } from '@stillmine/tokens/inks'
import type { CSSProperties, MouseEvent } from 'react'
import { opensFrom } from '../../opens.ts'
import { setTheme } from '../../theme.ts'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'
import { Face, inkOf } from '../face.tsx'

type Look = Prefs['theme']
/** Home as it's drawn by day or by night, in this wallet's own colour. */
function Small({ by, owner }: { by: 'light' | 'dark'; owner: string }) {
  const ink = inks[inkOf(owner)][by]
  const colours = {
    ...{ '--p': tokens[by].page, '--f': tokens[by].fill, '--s': tokens[by].hair },
    ...{ '--c': ink.field, '--o': ink['field-ink'] },
  } as CSSProperties
  return (
    <span className="dn-home" style={colours}>
      <span className="dn-field">
        <Face of={owner} size={14} />
        <b />
        <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 25C12 25 14 17 25 18s13 6 24 1S66 8 75 11s13-3 25-9" />
        </svg>
      </span>
      <span className="dn-acts">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="dn-row" />
      <span className="dn-row" />
    </span>
  )
}

export function Looks() {
  const { wallet } = useAroundWallet()
  const { owner } = useSaved()
  const { theme } = useWallet().prefs
  const names: Record<Look, string> = { light: t`Light`, dark: t`Dark`, device: t`Like this device` }
  const pick = (e: MouseEvent<HTMLElement>, look: Look) => {
    if (look === theme) return
    // The picture is what opens, and not the button with its name.
    opensFrom((e.currentTarget.firstElementChild ?? e.currentTarget) as HTMLElement, () => setTheme(look))
    void wallet.prefer({ theme: look })
  }
  return (
    <div className="dn" role="radiogroup" aria-label={t`Look`}>
      {(['light', 'dark', 'device'] as const).map((look) => (
        // biome-ignore lint/a11y/useSemanticElements: a picture is what's pressed
        <button
          key={look}
          type="button"
          role="radio"
          aria-checked={look === theme}
          onClick={(e) => pick(e, look)}
        >
          <span className="dn-picture" aria-hidden="true">
            <Small by={look === 'dark' ? 'dark' : 'light'} {...{ owner }} />
            {look === 'device' && <Small by="dark" {...{ owner }} />}
          </span>
          {names[look]}
        </button>
      ))}
    </div>
  )
}

const MINUTE = 60_000
const long = (ms: number) =>
  ms < 60 * MINUTE
    ? plural(ms / MINUTE, { one: '# minute', other: '# minutes' })
    : plural(ms / 60 / MINUTE, { one: '# hour', other: '# hours' })
const brief = (ms: number) => {
  const [n, unit] = ms < 60 * MINUTE ? [ms / MINUTE, 'minute'] : [ms / 60 / MINUTE, 'hour']
  const said = (unitDisplay: 'short' | 'narrow') =>
    new Intl.NumberFormat(locale(), { style: 'unit', unit, unitDisplay }).format(n)
  // “15 mins” is as long as it may get.
  return said('short').length > 7 ? said('narrow') : said('short')
}
export function LockAfter() {
  const { wallet } = useAroundWallet()
  const { lock } = useWallet().prefs
  return (
    <div
      className="st-after"
      role="radiogroup"
      aria-label={t`Lock after`}
      style={{ '--now': (LOCKS as readonly number[]).indexOf(lock) } as CSSProperties}
    >
      <i />
      {LOCKS.map((ms) => (
        // biome-ignore lint/a11y/useSemanticElements: a pill slides under them
        <button
          key={ms}
          type="button"
          role="radio"
          aria-checked={ms === lock}
          aria-label={long(ms)}
          onClick={() => void wallet.prefer({ lock: ms })}
        >
          {brief(ms)}
        </button>
      ))}
    </div>
  )
}

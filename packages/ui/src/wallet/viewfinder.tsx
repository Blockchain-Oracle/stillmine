/**
 * What stands over a camera's picture: the corners that close on a code, whose code it is, and what can be pressed. A
 * page and a phone's app each bring their own camera, and this is the same on both.
 */
import { t } from '@lingui/core/macro'
import { toUnits } from '@stillmine/core/money'
import { meant } from '@stillmine/core/people/typed'
import { ltr } from '@stillmine/core/say'
import { brokenCode, siteCode } from '@stillmine/core/sites/code'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'
import { Close, Picture, Torch } from '../icons/bold-more.tsx'
import { Globe, Link } from '../icons.tsx'
import { useCalled } from './bindings.tsx'
import { Face } from './face.tsx'
import { codeOf, exact } from './pieces.tsx'
import './scan.css'

/** Long enough to read whose it is, and no longer. */
const SHOWN = 800
/** What it says about a code that's of no use, before it can say so again. */
const SAID = 3_000

/** What a scanner is given, wherever it runs. */
export interface Scans {
  /** They're after a site's code, and not somebody's address. */
  code?: boolean
  /** A site's code is welcome here too. */
  sites?: boolean
  onFound: (text: string) => void
  onClose: () => void
  /** Their own code, for whoever is scanning them. */
  onMine?: () => void
}
/** Whose it is, or what it does. */
export interface Whose {
  of?: string
  name: string
  more?: string | undefined
  mark?: ReactNode
}
/** Nothing: it isn't for a wallet, or not for this page. */
function useWhose(code?: boolean, sites?: boolean) {
  const called = useCalled()
  return (text: string): Whose | undefined => {
    if (siteCode(text) || (code && brokenCode(text)))
      return code || sites ? { name: t`A site`, mark: <Globe size={44} /> } : undefined
    return code ? undefined : whoseFor(text, called)
  }
}
/** Somebody to pay, or money for them. */
export function whoseFor(text: string, called: (address: string) => string): Whose | undefined {
  const is = meant(text)
  if (is.is === 'address') return { of: is.to, name: called(is.to) }
  if (is.is === 'star') return { name: is.name, mark: <Link size={44} /> }
  if (is.is === 'other') return { name: t`An address on another network`, mark: <Globe size={44} /> }
  if (is.is !== 'link') return undefined
  const { link } = is
  if (link.kind !== 'ask') return { name: t`Money sent by link`, mark: <Link size={44} /> }
  const { to, amount, coin } = link.ask
  return {
    ...{ of: to, name: called(to) },
    more: amount && t`Asks for ${ltr(`${exact(toUnits(amount))}\u00a0${codeOf(coin)}`)}`,
  }
}

/** What has been read so far. `take` says whether that's what they came for, and it's handed over a moment later. */
export function useSeen({ code, sites, onFound }: Scans) {
  const [found, setFound] = useState<{ text: string; whose: Whose; at?: CSSProperties | undefined }>()
  const [says, say] = useState('')
  const whose = useWhose(code, sites)
  /** The last one that was no use, so it isn't said again while it's still in sight. */
  const last = useRef({ text: '', at: 0 })
  const take = (text: string, at?: CSSProperties): boolean => {
    const is = whose(text)
    if (is) {
      navigator.vibrate?.(12)
      say('')
      setFound({ text, whose: is, at })
      return true
    }
    const now = Date.now()
    if (text !== last.current.text || now - last.current.at > SAID)
      say(code ? t`This isn’t a site’s code.` : t`This code isn’t for a wallet.`)
    last.current = { text, at: now }
    return false
  }
  const done = useRef(onFound)
  done.current = onFound
  useEffect(() => {
    if (!found) return
    const id = setTimeout(() => done.current(found.text), SHOWN)
    return () => clearTimeout(id)
  }, [found])
  useEffect(() => {
    if (!says) return
    const id = setTimeout(() => say(''), SAID)
    return () => clearTimeout(id)
  }, [says])
  return { found, says, say, take }
}

export function Viewfinder({
  of: { code, sites, onClose, onMine },
  seen: { found, says },
  instead,
  onChoose,
  light,
}: {
  of: Scans
  seen: ReturnType<typeof useSeen>
  /** There's no camera to look through, so this stands in its place. */
  instead?: ReactNode
  /** A picture they already have, with a code in it. */
  onChoose: () => void
  /** Only where the camera has one. */
  light?: { on: boolean; turn: () => void } | undefined
}) {
  const who = found?.whose
  return (
    <>
      <header>
        <button type="button" aria-label={t`Close`} onClick={onClose}>
          <Close size={20} />
        </button>
        <h2>{t`Scan a code`}</h2>
      </header>
      {instead && !found ? (
        <div className="cm-none" role="alert">
          {instead}
        </div>
      ) : (
        <div className="cm-frame">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <path d="M2 24V14A12 12 0 0 1 14 2H24M76 2H86A12 12 0 0 1 98 14V24M98 76V86A12 12 0 0 1 86 98H76M24 98H14A12 12 0 0 1 2 86V76" />
          </svg>
          {who && (
            <span className="cm-face">
              {who.of ? (
                <Face of={who.of} name={/^[A-Z2-7]{4}…/.test(who.name) ? undefined : who.name} size={92} />
              ) : (
                who.mark
              )}
            </span>
          )}
        </div>
      )}
      <div className="cm-says" role="status" data-wrong={!!says || undefined}>
        {who ? (
          <>
            <b>{who.name}</b>
            {who.more}
          </>
        ) : (
          says ||
          (!instead &&
            (code
              ? t`Point it at the code on the site.`
              : sites
                ? t`An address, a request for money, or a site’s code`
                : t`Point it at somebody’s code.`))
        )}
      </div>
      <footer>
        {!instead && (
          <button type="button" aria-label={t`Choose a picture`} onClick={onChoose}>
            <Picture size={24} />
          </button>
        )}
        {onMine && (
          <button type="button" className="cm-mine" onClick={onMine}>
            {t`My code`}
          </button>
        )}
        {light && (
          <button
            type="button"
            aria-label={t({ message: 'Light', context: 'The lamp of a phone’s camera' })}
            aria-pressed={light.on}
            onClick={light.turn}
          >
            <Torch size={24} />
          </button>
        )}
      </footer>
    </>
  )
}

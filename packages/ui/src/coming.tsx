/** The very first moment, before the wallet's own code is here, and what's there when it never came. */
import { WALLET } from '@stillmine/core/config/links'
import { type ReactNode, useEffect, useState } from 'react'
import ring from './logos/ring.webp'
import { line } from './wallet/name.tsx'
import { INKS } from './wallet/shape.ts'

type Ink = (typeof INKS)[number]
const KEPT = 'stillmine-ink'

/** Only which of the eight colours it is, so the next visit begins in it. */
export function keepInk(ink: Ink | undefined) {
  try {
    if (ink) localStorage.setItem(KEPT, ink)
    else localStorage.removeItem(KEPT)
  } catch {
    // Then it begins in ours.
  }
}
const keptInk = () => {
  try {
    const kept = localStorage.getItem(KEPT)
    return INKS.find((i) => i === kept)
  } catch {
    return undefined
  }
}
/** Home and the lock are filled with their colour. Every other page of an open wallet is white, or black in the dark. */
const isInside = () =>
  (location.origin === WALLET ? /^\/./ : /^\/(app|try)\/./).test(location.pathname) ||
  /^#\/./.test(location.hash)

const BEGAN = performance.now()
/** A mark that's gone again within this long would only be a flash. */
const SOON = 200

/**
 * Our mark as it's on a phone's own screen. The first page opens it from exactly here. Several of these can follow each
 * other while things load, and it only comes once.
 */
export function Closed() {
  const [late] = useState(() => `${Math.round(BEGAN + SOON - performance.now())}ms`)
  return <img className="sc-closed" src={ring} alt="" style={{ animationDelay: late }} />
}

/** One page that waits often hands over to another, a moment later. Until then the ring carries on. */
let turnsUntil = 0
const HANDS_OVER = 500
/** Our ring, turning on white paper while a page is on its way. Most are here before it shows. */
export function Turns() {
  const [carries] = useState(() => performance.now() < turnsUntil)
  const [drawn, setDrawn] = useState(carries)
  useEffect(() => {
    if (carries) turnsUntil = Number.POSITIVE_INFINITY
    return () => {
      if (turnsUntil > performance.now()) turnsUntil = performance.now() + HANDS_OVER
    }
  }, [carries])
  return (
    <img
      className="sc-turns"
      src={ring}
      alt=""
      data-on={drawn || undefined}
      onLoad={() => setDrawn(true)}
      onTransitionStart={() => {
        turnsUntil = Number.POSITIVE_INFINITY
      }}
    />
  )
}

/** `ink`: whose colour it is, when that's known without looking. `null`: there's no wallet yet. */
export function Coming({ ink = keptInk() }: { ink?: Ink | null | undefined }) {
  if (ink)
    return (
      <main className="sc-coming" data-ink={ink} data-plain={isInside() || undefined} aria-busy>
        {isInside() && <Turns />}
      </main>
    )
  return (
    <main className="sc-coming" data-ink="yellow" aria-busy>
      <Closed />
    </main>
  )
}

/** From its edge to where it shines. The wallet's own rings have more of these, and more code. */
const ROUND = ['edge', 'body', 'shine']
/** Our mark with one of its lines come loose, over whatever they can do about it. */
export const Adrift = ({
  title,
  says,
  children,
}: {
  title: ReactNode
  says?: string
  children: ReactNode
}) => (
  <div className="nh">
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {ROUND.map((layer) => (
        <path key={layer} d={line(0.24)} data-layer={layer} />
      ))}
      {ROUND.map((layer) => (
        <path key={layer} d={line(-0.24)} pathLength={100} data-layer={layer} data-loose />
      ))}
    </svg>
    {typeof title === 'string' ? <h1>{title}</h1> : title}
    {says && <p>{says}</p>}
    {children}
  </div>
)

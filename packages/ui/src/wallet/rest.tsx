/**
 * The object on a page that tells or asks one thing. It rests on the page's name, and what it does is the message:
 * a ring that grows is work, a closed ring is quantum-safe, a yellow sign needs the person. It never moves otherwise,
 * because their money hasn't.
 */
import type { CSSProperties, ReactNode } from 'react'
import { AlertCircle, Check, XClose } from '../icons.tsx'
import aqua from '../logos/aqua.svg'
import eurc from '../logos/eurc.svg'
import pyusd from '../logos/pyusd.svg'
import usdc from '../logos/usdc.svg'
import xlm from '../logos/xlm.svg'
import { Logo } from './pieces.tsx'

/** `parts` is how many real steps there are, `done` how many are over. */
export interface Ringed {
  parts: number
  done: number
  /** One of them is happening right now. */
  now?: boolean
}
const GAP = 5
function Ring({ parts, done, now }: Ringed) {
  const closed = done >= parts
  const each = 100 / parts
  return (
    <svg className="wl-ring" viewBox="0 0 100 100" aria-hidden="true">
      {closed ? (
        <circle cx="50" cy="50" r="48" pathLength="100" data-is="closed" />
      ) : (
        Array.from({ length: parts }, (_, i) => (
          <circle
            // biome-ignore lint/suspicious/noArrayIndexKey: a step never changes places
            key={i}
            {...{ cx: 50, cy: 50, r: 48, pathLength: 100 }}
            strokeDasharray={`${each - GAP} 100`}
            strokeDashoffset={-(i * each + GAP / 2)}
            data-is={i < done ? 'done' : i === done && now ? 'now' : 'later'}
          />
        ))
      )}
    </svg>
  )
}

export function Rest({
  children = <Logo id="native" code="XLM" />,
  ring,
  asks,
  lands,
  pull,
}: {
  /** The coin it's about. XLM, when it's about the wallet itself. */
  children?: ReactNode
  /** `true` is closed: quantum-safe. */
  ring?: Ringed | true
  /** The person is needed. */
  asks?: boolean
  /** It has just come in. */
  lands?: boolean
  /** Which try this is. Each one lifts the coin, and it drops back where it was. */
  pull?: number
}) {
  return (
    <div className="wl-rest" data-ring={!!ring || undefined} data-lands={lands || undefined}>
      {pull ? (
        <span key={pull} className="wl-pulled">
          {children}
        </span>
      ) : (
        children
      )}
      {ring && <Ring {...(ring === true ? { parts: 1, done: 1 } : ring)} />}
      {asks && (
        <span className="wl-sign">
          <AlertCircle size={26} />
        </span>
      )}
    </div>
  )
}

/** An address is the thing itself here, so it's written big enough to read out. Copying it by hand gives it plain. */
export const BigAddress = ({ of }: { of: string }) => (
  <p
    className="wl-address"
    onCopy={(e) => {
      e.preventDefault()
      e.clipboardData.setData('text/plain', of)
    }}
  >
    <span aria-hidden="true">
      {of.match(/.{1,4}/g)?.map((four, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: an address never changes places
        <span key={i}>{four}</span>
      ))}
    </span>
    <span className="sr-only select-none">{of}</span>
  </p>
)

const LINES = Array.from({ length: 24 }, (_, i) => i)
/** The sheet their words go on: empty until they're written down. */
export const Paper = ({ full }: { full?: boolean }) => (
  <span className="wl-paper" data-full={full || undefined} aria-hidden="true">
    {LINES.map((n) => (
      <i key={n} style={{ width: `${62 + ((n * 37) % 38)}%` }} />
    ))}
  </span>
)

/** A phone or a computer with this wallet on it. */
export const Device = ({
  kind = 'phone',
  done,
  off,
}: {
  kind?: 'phone' | 'laptop'
  done?: boolean
  /** It doesn't open the wallet anymore. */
  off?: boolean
}) => (
  <span className="wl-device" data-kind={kind} aria-hidden="true">
    <span>{done ? <Check size={30} /> : off ? <XClose size={30} /> : <i />}</span>
  </span>
)

const COINS: { is: string; src: string }[] = [
  { is: 'usdc', src: usdc },
  { is: 'xlm', src: xlm },
  { is: 'eurc', src: eurc },
  { is: 'pyusd', src: pyusd },
  { is: 'aqua', src: aqua },
]
/** The first thing anyone sees: real coins from Stellar come in, one after another, and stay. */
export const Pile = () => (
  <div className="wl-pile" aria-hidden="true">
    {COINS.map(({ is, src }, i) => (
      <span key={is} className={`wl-logo wl-${is}`} style={{ '--n': i } as CSSProperties}>
        <img src={src} alt="" />
      </span>
    ))}
  </div>
)

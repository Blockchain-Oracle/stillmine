/**
 * A hand with a phone in it, in the colour of the wallet that's on it. From the front you see the screen. From the back
 * it's an Android phone, which is held against another one with its back. What's on the screen is laid over it.
 */
import type { ReactNode } from 'react'
import { ANDROID } from './meets.tsx'

/** The picture's size, and where the top of the phone is in it. */
export const DRAWN = { w: 300, h: 780, top: 8 }

/** From behind the edge: from the top, how far it reaches over the screen, and how thick. */
const FINGERS = [
  [112, 56, 41],
  [151, 62, 42],
  [191, 60, 41],
  [230, 50, 36],
] as const
/** On the back they lie across it. */
const ACROSS = [
  [176, 40],
  [215, 42],
  [255, 41],
  [292, 36],
] as const
const finger = (y: number, reach: number, h: number) =>
  `M68 ${y}H${58 + reach - h / 2}a${h / 2} ${h / 2} 0 0 1 0 ${h}H68q-14 ${-h / 2} 0 ${-h}Z`

const Drawn = ({ size, ink, children }: { size: number; ink?: string | undefined; children: ReactNode }) => (
  <svg
    className="hp"
    data-ink={ink}
    width={DRAWN.w * size}
    height={DRAWN.h * size}
    viewBox={`0 0 ${DRAWN.w} ${DRAWN.h}`}
    aria-hidden="true"
  >
    {children}
    <path className="hp-sleeve" d="M100 478H252L264 780H88Z" />
    <rect className="hp-cuff" x="94" y="452" width="164" height="36" rx="11" />
  </svg>
)

interface Held {
  size: number
  ink?: string | undefined
}
export const Front = (held: Held) => (
  <Drawn {...held}>
    <path
      className="hp-hand"
      d="M64 130C54 210 56 300 78 350C96 392 114 408 114 470H242C240 436 250 412 262 386C284 338 286 300 268 250L200 200Z"
    />
    <rect className="hp-phone" x="75" y="8" width="150" height="306" rx="30" />
    <rect className="hp-screen" x="82" y="15" width="136" height="292" rx="23.5" />
    <rect className="hp-phone" x="129" y="24" width="42" height="11" rx="5.5" />
    {FINGERS.map(([y, reach, h]) => (
      <path key={y} className="hp-hand" d={finger(y, reach, h)} transform={`rotate(-9 75 ${y + h / 2})`} />
    ))}
    {FINGERS.slice(1).map(([y, reach]) => (
      <path
        key={y}
        className="hp-line"
        strokeOpacity="0.55"
        d={`M62 ${y}H${36 + reach}`}
        transform={`rotate(-9 75 ${y + 20})`}
      />
    ))}
    <path
      className="hp-hand"
      d="M204 330C226 316 222 288 212 262C202 236 188 214 180 190C173 168 180 150 195 146C211 142 223 152 231 170C246 202 268 232 276 276C284 322 272 360 256 392L214 380Z"
    />
    <path
      className="hp-line"
      strokeOpacity="0.55"
      d="M206 330C224 312 222 286 212 262C204 241 192 220 184 199"
    />
    <path className="hp-line" strokeOpacity="0.55" d="M196 158C206 153 214 159 218 170" />
  </Drawn>
)
export const Back = ({ turned, ...held }: Held & { turned: number }) => (
  <Drawn {...held}>
    <path className="hp-thumb" d="M80 320C58 290 54 250 64 214" />
    <rect className="hp-phone" x="75" y="8" width="150" height="306" rx="30" />
    <rect className="hp-eyes" fillOpacity="0.18" x="86" y="19" width="42" height="70" rx="17" />
    <circle className="hp-eye" fillOpacity="0.6" cx="107" cy="38" r="12" />
    <circle className="hp-eye" fillOpacity="0.6" cx="107" cy="69" r="12" />
    <path
      className="tc-android"
      d={ANDROID}
      transform={`rotate(${-turned} 158 134) translate(127 103) scale(2.6)`}
    />
    <path
      className="hp-hand"
      d="M66 300C62 262 78 226 110 206L196 240L212 340C206 400 196 420 190 470H100C102 430 92 400 80 366C72 344 68 322 66 300Z"
    />
    {ACROSS.map(([y, thick]) => (
      <path
        key={y}
        className="hp-across"
        d={`M106 ${y + 38}C142 ${y + 26} 184 ${y + 8} 220 ${y}`}
        strokeWidth={thick}
      />
    ))}
    {[196, 236, 275].map((y) => (
      <path
        key={y}
        className="hp-line"
        strokeOpacity="0.55"
        d={`M118 ${y + 35}C150 ${y + 24} 188 ${y + 7} 226 ${y - 1}`}
      />
    ))}
  </Drawn>
)

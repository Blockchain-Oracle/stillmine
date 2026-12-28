/**
 * Everybody who can be saved: people on Stellar pay from many wallets, and from each of them a thread runs to this face.
 * Only wallets and exchanges that work where the wallet is now, each with its own logo.
 */
import binance from '../logos/exchanges/binance.svg'
import coinbase from '../logos/exchanges/coinbase.svg'
import kraken from '../logos/exchanges/kraken.svg'
import { useSaved } from './bindings.tsx'
import { Face } from './face.tsx'
import { knownLogo } from './known.ts'
import { twist } from './round.ts'
import './anyone.css'

const own = (...names: string[]) => names.map((n) => knownLogo(n) as string)
/** Exchanges only send on Mainnet, and so does LOBSTR. */
const TEST = own('albedo', 'xbull', 'varial', 'hana', 'rabet')
const MAIN = [coinbase, ...own('lobstr', 'varial'), kraken, binance]

/** Where they stand, from one side to the other, in a drawing 360 wide and 288 high. */
const SEATS = [
  [38, 140],
  [94, 62],
  [180, 30],
  [266, 62],
  [322, 140],
] as const
/** This face, how near a thread comes to its middle, and where round it each of them arrives. */
const [X, Y, NEAR] = [180, 230, 60]
const TURNS = [193, 232, 270, 308, 347]
const THREADS = SEATS.map(([x, y], i) => {
  const turn = ((TURNS[i] as number) * Math.PI) / 180
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  return twist(
    [x, y + 32],
    [x, y + 70],
    [X + (NEAR + 40) * cos, Y + (NEAR + 40) * sin],
    [X + NEAR * cos, Y + NEAR * sin],
  )
})

export function Anyone() {
  const { owner, name, place } = useSaved()
  return (
    <div className="an" aria-hidden="true">
      <svg viewBox="0 0 360 288" aria-hidden="true">
        {THREADS.map(([one, two]) => (
          <g key={one}>
            <path d={one} pathLength={1} />
            <path d={two} pathLength={1} data-second />
          </g>
        ))}
      </svg>
      {(place.friendbot ? TEST : MAIN).map((logo, i) => {
        const [x, y] = SEATS[i] as readonly [number, number]
        return (
          <img
            key={logo}
            src={logo}
            alt=""
            style={{ left: `${(x / 360) * 100}%`, top: `${(y / 288) * 100}%`, animationDelay: `${i * 60}ms` }}
          />
        )
      })}
      <span>
        <Face of={owner} name={name} size={88} />
      </span>
    </div>
  )
}

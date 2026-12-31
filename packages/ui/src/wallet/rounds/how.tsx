/** How a round works, told with the times of the one they're looking at. */
import { t } from '@lingui/core/macro'
import { NETWORKS, ORACLE } from '@stillmine/core/config'
import { closesAt, endsAt, type Round } from '@stillmine/core/rounds/check'
import { phaseOf } from '@stillmine/core/rounds/turns'
import { Seal, Tick } from '../../icons/bold.tsx'
import { Out } from '../../icons/bold-round.tsx'
import { useSaved } from '../bindings.tsx'
import { useWhen } from './clock.ts'
import { timesOf } from './words.ts'
import { clockAt } from './written.ts'

const PHASES = ['bet', 'made', 'runs', 'asks']

export function How({ r }: { r: Round }) {
  const { network } = useSaved()
  const at = useWhen((now) => PHASES.indexOf(phaseOf(r, now)))
  const [closes, end] = [closesAt(r), endsAt(r)]
  const all: [when: string, what: string, how: string][] = [
    [
      t`Until ${clockAt(closes)}`,
      t`You bet`,
      // On Mainnet nobody promises that.
      network === 'testnet'
        ? t`We put the same on both sides, so there’s always somebody to play.`
        : t`Up or Down. The money waits in a contract on Stellar.`,
    ],
    [
      t`${clockAt(closes)} to ${clockAt(r.start)}`,
      t`The price to beat is made`,
      t`The average of these five minutes.`,
    ],
    [
      timesOf(r),
      t({ message: 'It runs', context: 'A round is running: its five minutes, hour or day' }),
      r.minutes > 5
        ? t`The average of the last five minutes counts, not the last second. More green than red, and Up wins.`
        : t`The average counts, not the last second. More green than red, and Up wins.`,
    ],
    [
      t`About ${clockAt(end + 60)}`,
      t`The winners are paid`,
      t`Their own money back, and a share of the other side’s. We keep 3% of that share.`,
    ],
  ]
  return (
    <div className="ud-how">
      <ol>
        {all.map(([when, what, how], i) => (
          <li key={what} data-now={i === at || undefined} data-done={i < at || undefined}>
            <i>{i < at && <Tick size={12} />}</i>
            <div>
              <small>{when}</small>
              <b>{what}</b>
              <p>{how}</p>
              {i === 2 && <Rule />}
            </div>
          </li>
        ))}
      </ol>
      <a
        className="ud-more"
        href={`${NETWORKS[network].explorer}/contract/${ORACLE[network]}`}
        target="_blank"
        rel="noreferrer"
      >
        <span className="ud-round">
          <Seal size={22} />
        </span>
        <span>
          <b>{t`The prices are on Stellar`}</b>
          <small>{t`Reflector writes them there, not us`}</small>
        </span>
        <Out size={18} />
      </a>
    </div>
  )
}

/** A price that's above its line for longer than under it. */
const [WIDE, HIGH, LINE] = [150, 74, 41]
const overIt = (x: number) => 15 * Math.sin(x / 23 - 0.5) + 9 * Math.sin(x / 11) + 5
const XS = Array.from({ length: WIDE / 2 + 1 }, (_, i) => i * 2)
/** The threads on one side of the line, `k` of the way to the price. */
function side(up: boolean, k: number): string {
  let [d, on] = ['', false]
  for (const x of XS) {
    const y = overIt(x)
    const here = up ? y >= 0 : y <= 0
    if (here) d += `${on ? 'L' : 'M'}${x} ${(LINE - y * k).toFixed(1)}`
    on = here
  }
  return d
}
const threads = (up: boolean) => [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((k) => side(up, k)).join('')
const [GREEN, RED] = [threads(true), threads(false)]
const PRICE = XS.map((x) => `${x ? 'L' : 'M'}${x} ${(LINE - overIt(x)).toFixed(1)}`).join('')
const Rule = () => (
  <svg className="ud-rule" viewBox={`0 0 ${WIDE} ${HIGH}`} aria-hidden="true">
    <path d={GREEN} data-side="up" />
    <path d={RED} data-side="down" />
    <path d={`M0 ${LINE}H${WIDE}`} data-line="" />
    <path d={PRICE} data-line="price" />
  </svg>
)

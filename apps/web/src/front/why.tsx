/** Why now: what an address gives away, and who does something about it when. The line is whole as far as today. */
import { t } from '@lingui/core/macro'
import xlm from '@stillmine/ui/logos/xlm.svg?no-inline'
import { unbroken } from '@stillmine/ui/unbroken'
import { Away } from './away.tsx'
import { real } from './real.ts'
import { Face, Round } from './round.tsx'

/** Read on 2026-12-28. */
const PLANS = 'https://developers.stellar.org/docs/build/quantum-readiness'
const [W, H] = [1200, 100]
const wave = (turn: number) =>
  Array.from({ length: 201 }, (_, i) => {
    const y = H / 2 + Math.sin((i / 200) * Math.PI * 9 + turn) * 26
    return `${i ? 'L' : 'M'}${((i / 200) * W).toFixed(1)} ${y.toFixed(1)}`
  }).join('')
const LINES = [0, 0.5, 1, 1.5, 2].map(wave)
const Line = ({ is }: { is: 'whole' | 'dots' }) => (
  <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={`wy-${is}`} aria-hidden="true">
    {LINES.map((d) => (
      <path key={d} d={d} />
    ))}
  </svg>
)

export const Why = () => (
  <section className="wy">
    <h2>{t`On Stellar, your address is your public key.`}</h2>
    <p className="wy-says">
      {t`Everyone you’ve paid has it. A big enough quantum computer could work out your secret key from it, and then the money is theirs. None can today.`}
    </p>
    <div className="wy-when">
      <Line is="whole" />
      <Line is="dots" />
      <ol>
        <li>
          <Face of={real.address} />
          <b>{t`Today`}</b>
          <p>
            {unbroken(
              t`Stillmine switches the old key off, and a quantum-safe one takes over. Your address stays the same.`,
            )}
          </p>
        </li>
        <li>
          <Round logo={xlm} on="black" />
          <b>{t`Early 2027`}</b>
          <p>
            {t`Stellar plans new keys for ordinary addresses.`} <Away to={PLANS}>{t`Read their plan`}</Away>
          </p>
        </li>
        <li>
          <Face of={real.address} open />
          <b>{t`Nobody knows when`}</b>
          <p>{t`A quantum computer is big enough, and an address that still has its old key can be emptied.`}</p>
        </li>
      </ol>
    </div>
  </section>
)

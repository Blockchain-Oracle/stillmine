/** The first thing they see: what no other Stellar wallet does, in three real pictures of ours. */
import './opening.css'
import { t } from '@lingui/core/macro'
import { unbroken } from '@stillmine/ui/unbroken'
import { Browser, Phone, Popup } from './devices.tsx'
import pop from './pics/copy-pop.webp'
import popDark from './pics/copy-pop-dark.webp'
import phone from './pics/home-trades.webp'
import phoneDark from './pics/long-phone-dark.webp'
import web from './pics/round-web.webp'
import webDark from './pics/round-web-dark.webp'
import { Extension, Start } from './start.tsx'

export const Opening = () => (
  <section className="opening" data-place="yellow" data-ink="yellow">
    <div className="opening-copy">
      <h1>{unbroken(t`No other Stellar wallet does this.`)}</h1>
      <p>{t`Quantum-safe. Gas is on us. Always.`}</p>
      <div className="opening-acts">
        <Start />
        <Extension />
      </div>
    </div>
    <div
      className="trio"
      role="img"
      aria-label={t`In the browser, a five-minute round on Bitcoin. On the phone, a long on Bitcoin that’s open. In the extension, a trade about to be copied.`}
    >
      <Browser of={[web, webDark]} now />
      <Popup of={[popDark, pop]} now />
      <Phone of={[phone, phoneDark]} now />
    </div>
  </section>
)

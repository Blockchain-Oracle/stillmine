/** The first thing they see: what no other Stellar wallet does, in three real pictures of ours. */
import { t } from '@lingui/core/macro'
import { unbroken } from '@stillmine/ui/unbroken'
import pop from './pics/copy-pop.webp'
import popDark from './pics/copy-pop-dark.webp'
import phone from './pics/long-phone.webp'
import phoneDark from './pics/long-phone-dark.webp'
import web from './pics/round-web.webp'
import webDark from './pics/round-web-dark.webp'
import { Extension, Start } from './start.tsx'
import { Tale } from './tale.tsx'

export const Opening = () => (
  <Tale
    of={{ win: [web, webDark], pop: [pop, popDark], phone: [phone, phoneDark] }}
    shows={t`In the browser, a five-minute round on Bitcoin. On the phone, a long on Bitcoin that’s open. In the extension, a trade about to be copied.`}
    now
  >
    <div className="says" data-first>
      <h1>{unbroken(t`No other Stellar wallet does this.`)}</h1>
      <p>{t`Quantum-safe. Gas is on us. Always.`}</p>
      <div className="acts">
        <Start />
        <Extension />
      </div>
    </div>
  </Tale>
)

/** The first thing they see: what their own wallet can't do, in three real pictures of ours. */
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
      <h1>{unbroken(t`Do what your Stellar wallet can’t.`)}</h1>
      <p>{t`Trade perps up to 10×, bet on where Bitcoin is in five minutes, and copy a trade you like. All on the Stellar address you already have, now quantum-safe.`}</p>
      <div className="acts">
        <Start />
        <Extension />
      </div>
      <small>{t`Gas is on us. Always.`}</small>
    </div>
  </Tale>
)

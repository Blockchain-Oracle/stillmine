/** What this address is connected to. With nothing connected, it's the page to connect the first one. */
import { t } from '@lingui/core/macro'
import type { SiteNow } from '@stillmine/core/wallet'
import { Button } from '../../../parts.tsx'
import { useWallet } from '../../bindings.tsx'
import { Title, useBack, useOpen } from '../../frame.tsx'
import { One } from '../../need.tsx'
import { Letter, Waiting, Wrong } from '../../pieces.tsx'
import { Own } from '../../protection/own.tsx'
import { siteLetter, siteName, useVisit } from '../visit.tsx'
import { ConnectPage } from './connect.tsx'

export function SitesPage() {
  const { sites } = useWallet()
  const visit = useVisit()
  const open = useOpen()
  const back = useBack('/settings')
  const all = sites?.all?.filter((s): s is Extract<SiteNow, { at: 'here' }> => s.at === 'here')
  if (all && !all.length && !visit) return <ConnectPage first />
  return (
    <Own step="sites" onBack={back}>
      <Title className="sc-title">{t`Other sites`}</Title>
      <p className="sc-say">{t`They see your address. They get nothing you don’t approve here.`}</p>
      {visit && (
        <div className="mt-3">
          <One of={visit} />
        </div>
      )}
      {all ? (
        <ul className="sc-list">
          {all.map((s) => (
            <li key={s.id}>
              <button type="button" className="sc-row" onClick={() => open(`/sites/${s.id}`)}>
                <Letter of={siteLetter(s.who)} />
                <span className="sc-what">
                  <b>{siteName(s.who)}</b>
                  <small>{s.asks.length ? t`Asks for something` : s.who.name || t`Connected`}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        !sites?.silent && <Waiting label={t`Loading your sites`} of={[168]} />
      )}
      <div className="sc-foot">
        <Wrong>{sites?.silent && t`Couldn’t reach our server. We keep trying.`}</Wrong>
        <Button onClick={() => open('/sites/connect')}>{t`Connect a site`}</Button>
      </div>
    </Own>
  )
}

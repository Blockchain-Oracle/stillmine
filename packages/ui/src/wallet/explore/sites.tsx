/** Other sites on Stellar: the ones they're connected to, and the ones that work with this wallet. */
import { t } from '@lingui/core/macro'
import type { SiteNow } from '@stillmine/core/wallet'
import { Scan } from '../../icons/bold.tsx'
import { useSaved, useWallet } from '../bindings.tsx'
import { useOpen } from '../frame.tsx'
import { SiteLogo } from '../sites/logo.tsx'
import { type Place, placesOn, whoOf } from '../sites/places.ts'
import { siteName } from '../sites/visit.tsx'
import { Part } from '../watch.tsx'

/** A site that works with this wallet. */
export const SiteRow = ({ of: p, onOpen }: { of: Place; onOpen: () => void }) => (
  <li>
    <button type="button" className="sc-row ex-row" onClick={onOpen}>
      <SiteLogo of={whoOf(p)} size={42} />
      <span className="sc-what">
        <b>{p.name}</b>
        <small>{p.host}</small>
      </span>
      <span className="ex-does">{p.does()}</span>
    </button>
  </li>
)

/** So many stand here. All of them are on their own page. */
const CARDS = 4
export function SitesList() {
  const { network } = useSaved()
  const { sites } = useWallet()
  const open = useOpen()
  const here = (sites?.all ?? []).filter((s): s is Extract<SiteNow, { at: 'here' }> => s.at === 'here')
  const more = placesOn(
    network,
    here.map((s) => s.who),
  )
  return (
    <>
      {here.length > 0 && (
        <section>
          <Part name={t`Connected`} all={t`See all`} onAll={() => open('/sites')} />
          <ul className="ex-used">
            {here.slice(0, CARDS).map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => open(`/sites/${s.id}`)}>
                  <SiteLogo of={s.who} size={40} />
                  <b>{s.who.name || siteName(s.who)}</b>
                  <small>{s.asks.length ? t`Asks for something` : siteName(s.who)}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <Part name={here.length ? t`More for Stellar` : t`Works with your wallet`} />
        <ul>
          {more.map((p) => (
            <SiteRow key={p.id} of={p} onOpen={() => open('/sites/connect', { place: p.id })} />
          ))}
          <li>
            <button type="button" className="sc-row ex-row" onClick={() => open('/sites/connect')}>
              <span className="ex-scan">
                <Scan size={21} />
              </span>
              <span className="sc-what">
                <b>{t`Connect with a code`}</b>
                <small>{t`From a site open on another screen`}</small>
              </span>
            </button>
          </li>
        </ul>
      </section>
    </>
  )
}

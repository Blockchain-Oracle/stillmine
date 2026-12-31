/** What we may say while the app is closed, with a switch each, and every price they wait for. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { type About, type Alert, wants } from '@stillmine/core/alerts'
import { thingOf } from '@stillmine/core/market'
import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Bell, Down } from '../../icons/bold.tsx'
import { Bin, Plugs } from '../../icons/bold-find.tsx'
import { Trend } from '../../icons/bold-market.tsx'
import { Ticket } from '../../icons/bold-round.tsx'
import { type Icon, Percent } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { saidHere, useAlerts } from '../alerts.ts'
import { useAroundWallet, useMarket, useMoney, useVisits, useWallet } from '../bindings.tsx'
import { useOpen, useWhileHere } from '../frame.tsx'
import { note } from '../note.tsx'
import { Logo } from '../pieces.tsx'
import { offline, TextButton, Wrong } from '../pieces-more.tsx'
import { Foot } from '../swap/deal.tsx'
import { ThingLogo } from '../thing.tsx'
import { useAllowed, useCanTell } from '../told.tsx'

export function Messages({ onClose }: { onClose: () => void }) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { prefs } = useWallet()
  const { all } = useAlerts()
  const visits = useVisits()
  const tells = useCanTell()
  const allowed = useAllowed()
  const here = useWhileHere()
  const cache = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState(false)
  const refused = allowed === 'no'

  /** What they chose counts once our server knows it. If it can't be reached, everything is as it was. */
  const choose = async (does: () => Partial<typeof prefs>, asks: boolean) => {
    if (!tells || busy) return
    const page = here()
    const { told, tells: was } = wallet.get().prefs
    setWrong(false)
    setBusy(true)
    // The phone's own question, or the browser's. After a no, only their settings can change that.
    const may = !asks || (await tells.ask().catch(() => false))
    if (may) {
      await wallet.prefer(does())
      if (!(await tells.tell())) {
        await wallet.prefer({ told, tells: was })
        if (!page.aborted) setWrong(true)
      }
    }
    await cache.invalidateQueries({ queryKey: ['allowed'] })
    if (!page.aborted) setBusy(false)
  }
  const turn = (what: About, on: boolean) =>
    void choose(
      () => ({ told: prefs.told ?? 'off', tells: { ...wallet.get().prefs.tells, [what]: on } }),
      on && allowed !== 'yes',
    )
  const first = !prefs.told && !visits
  const kinds: [About, Icon, string, string][] = [
    ['money', Down, t`Money coming in`, t`How much, and who from`],
    ['price', Bell, t`Price alerts`, t`Once a coin gets to your price`],
    ['round', Ticket, t`My rounds`, t`What came of one you’re in`],
    ['trade', Trend, t`My trades`, t`When one gets near its end, and how it ended`],
    ['loan', Percent, t`My loan`, t`When it gets risky`],
    ['site', Plugs, t`Other sites`, t`When one you connected asks for something`],
  ]
  return (
    <div className="st-list ms">
      {tells ? (
        <>
          {refused && (
            <p className="ms-says" role="status">
              {tells.kind === 'web'
                ? t`Your browser keeps Stillmine quiet. Allow notifications beside this page’s address.`
                : t`Your phone keeps Stillmine quiet. Change it in its settings.`}
            </p>
          )}
          <ul>
            {kinds
              .filter(([what]) => !visits || what === 'price')
              .map(([what, Mark, name, more]) => (
                <li key={what}>
                  <button
                    type="button"
                    role="switch"
                    className="pk-row"
                    aria-checked={!refused && wants(prefs, what)}
                    disabled={refused}
                    onClick={() => turn(what, !wants(prefs, what))}
                  >
                    <Mark size={22} />
                    <span className="pk-what">
                      <b>{name}</b>
                      <small>{more}</small>
                    </span>
                    <i className="sc-toggle" />
                  </button>
                </li>
              ))}
          </ul>
          <p className="st-small">
            {tells.kind === 'web' ? (
              <Trans>Nothing else. They’re locked until they reach this browser.</Trans>
            ) : tells.kind === 'ios' ? (
              <Trans>Nothing else. Apple delivers them, so it can read them.</Trans>
            ) : (
              <Trans>Nothing else. Google delivers them, so it can read them.</Trans>
            )}
          </p>
          <Wrong>{wrong && (online ? t`Couldn’t reach our server. Try again.` : offline())}</Wrong>
          {refused
            ? tells.settings && (
                <Foot>
                  <Button onClick={tells.settings}>{t`Open settings`}</Button>
                </Foot>
              )
            : first && (
                <Foot>
                  <Button
                    {...{ busy }}
                    onClick={() =>
                      void choose(() => ({ told: 'on', tells: { ...prefs.tells, price: true } }), true)
                    }
                  >{t`Turn on`}</Button>
                  <TextButton
                    onClick={() => {
                      void wallet.prefer({ told: 'off' })
                      onClose()
                    }}
                  >{t`Not now`}</TextButton>
                </Foot>
              )}
        </>
      ) : (
        <p className="ms-says">{t`This browser can’t show messages while Stillmine is closed. You’ll see them in here.`}</p>
      )}
      <Prices>{all}</Prices>
    </div>
  )
}

/** Each opens its coin, with the line on the graph where it can be moved. */
function Prices({ children: all }: { children: Alert[] }) {
  const open = useOpen()
  const { drop } = useAlerts()
  const { data: market } = useMarket()
  const { price } = useMoney()
  const row = (a: Alert): ReactNode => {
    const it = thingOf(market?.things ?? [], a.coin)
    const at = saidHere(a)
    return (
      <li key={a.id} className="ms-one">
        <button type="button" className="pk-row" onClick={() => open(`/coin/${a.coin}`, { rings: a.id })}>
          {it ? <ThingLogo of={it} /> : <Logo id={a.coin} code={a.name} />}
          <span className="pk-what">
            <b>{a.name}</b>
            <small>{a.up ? t`When it rises to ${at}` : t`When it falls to ${at}`}</small>
          </span>
          {it && (
            <span className="pk-has">
              <b>{price(it.usd)}</b>
              <small>{t`Now`}</small>
            </span>
          )}
        </button>
        <button
          type="button"
          className="ms-bin"
          aria-label={t`Delete ${a.name} at ${at}`}
          onClick={() => void drop(a.id).then(() => note(t`Alert deleted`))}
        >
          <Bin size={20} />
        </button>
      </li>
    )
  }
  return (
    <section>
      <h3>{t`Prices you’re waiting for`}</h3>
      {all.length ? (
        <ul>{all.map(row)}</ul>
      ) : (
        <p className="ms-none">
          <span>{t`Set one on any coin’s page.`}</span>
          <TextButton onClick={() => open('/explore')}>{t`Find a coin`}</TextButton>
        </p>
      )}
    </section>
  )
}

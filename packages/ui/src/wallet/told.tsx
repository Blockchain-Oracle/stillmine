/** Hearing about it while the app is closed. Only the phone's own app can, so the website and the extension have none of it. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ArrowDown, Link as LinkMark, Percent } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { type PhoneTells, useAroundWallet, useWallet } from './bindings.tsx'
import { Title, useBack, useWhileHere } from './frame.tsx'
import { TextButton, Wrong } from './pieces.tsx'
import { Own } from './protection/own.tsx'

/** Whether this phone can be reached at all: it's the app, and our server has what Apple or Google want from it. */
export function useCanTell(when = true): PhoneTells | undefined {
  const { tells, server } = useAroundWallet()
  const { data } = useQuery({
    ...{ queryKey: ['reaches'], queryFn: () => server.reaches(), enabled: when && !!tells },
    ...{ staleTime: 3_600_000, refetchInterval: false, meta: { passing: true } },
  })
  return tells && data?.includes(tells.kind) ? tells : undefined
}

/** What its owner lets us do. Asked again when they come back, because it's changed in the phone's own settings. */
export function useAllowed() {
  const { tells } = useAroundWallet()
  const { data } = useQuery({
    ...{ queryKey: ['allowed'], queryFn: () => tells?.allowed() ?? 'no', enabled: !!tells },
    ...{ staleTime: 0, refetchInterval: false, refetchOnWindowFocus: 'always', meta: { passing: true } },
  })
  return data
}

export function ToldPage() {
  const { wallet, tells } = useAroundWallet()
  const { told } = useWallet().prefs
  const allowed = useAllowed()
  const back = useBack('/settings')
  const here = useWhileHere()
  const cache = useQueryClient()
  const [is, setIs] = useState<'busy' | 'silent'>()
  if (!tells) return null
  const refused = allowed === 'no' && told !== 'off'
  const on = told === 'on' && !refused

  const turn = async (to: 'on' | 'off') => {
    const page = here()
    setIs('busy')
    // The phone's own question. Once they've said no to it, only its settings can change that.
    const may = to === 'off' || (await tells.ask())
    if (may && !(await tells.tell(to === 'on'))) return page.aborted ? undefined : setIs('silent')
    await wallet.prefer({ told: to })
    await cache.invalidateQueries({ queryKey: ['allowed'] })
    if (!page.aborted) setIs(undefined)
  }
  return (
    <Own step={`told-${on}`} onBack={back}>
      <Title className="sc-title">{on ? t`Notifications are on` : t`Know when money arrives`}</Title>
      <p className="sc-say">
        {refused
          ? t`Your phone keeps Stillmine quiet. Change it in its settings.`
          : t`On this phone, even while Stillmine is closed.`}
      </p>
      <ul className="sc-list">
        {(
          [
            [ArrowDown, t`Money comes in`, t`How much, and who from`],
            [Percent, t`Something you put down may be sold`, t`While there’s time to stop it`],
            [LinkMark, t`A site asks for something`, t`Only the sites you connected`],
          ] as const
        ).map(([Icon, what, more]) => (
          <li key={what} className="sc-row">
            <span className="sc-mark">
              <Icon size={20} />
            </span>
            <span className="sc-what">
              <b>{what}</b>
              <small>{more}</small>
            </span>
          </li>
        ))}
      </ul>
      <p className="sc-say">
        {tells.kind === 'ios' ? (
          <Trans>Nothing else. Apple delivers them, so it can read them.</Trans>
        ) : (
          <Trans>Nothing else. Google delivers them, so it can read them.</Trans>
        )}
      </p>
      <div className="sc-foot">
        <Wrong>{is === 'silent' && t`Couldn’t reach our server. Try again.`}</Wrong>
        {refused ? (
          <Button onClick={tells.settings}>{t`Open settings`}</Button>
        ) : (
          <Button quiet={on} busy={is === 'busy'} onClick={() => void turn(on ? 'off' : 'on')}>
            {on ? t`Turn off` : t`Turn on`}
          </Button>
        )}
        {!told && (
          <TextButton
            onClick={() => {
              void wallet.prefer({ told: 'off' })
              back()
            }}
          >{t`Not now`}</TextButton>
        )}
      </div>
    </Own>
  )
}

/** The phone's app: everything that keeps this wallet safe, and its way out. One chunk, because all of it needs Stellar's library. */
import { plural, t } from '@lingui/core/macro'
import { FIX, STANDS } from '@stillmine/core/words'
import { useState } from 'react'
import { Redirect, useParams } from 'wouter'
import { useAround } from '../../../data.tsx'
import { ArrowRight } from '../../../icons/more.tsx'
import { ClockRewind, FaceId, type Icon, Key, Lock, ShieldTick } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { saveFile } from '../../../save.ts'
import { useAroundWallet, useHealth, useHome, useSaved, useWallet } from '../../bindings.tsx'
import { Title, useBack, useOpen, useWhileHere } from '../../frame.tsx'
import { OldKey, One, useTurnOff } from '../../need.tsx'
import { usePasskey } from '../../outside.tsx'
import { Again, addressOf, Outside, offline, TextButton, Wrong } from '../../pieces.tsx'
import { useOurs, useVisit } from '../../sites/visit.tsx'
import { inDrawer } from '../../swap/over.ts'
import { CoinPage } from '../coin.tsx'
import { Gone } from '../gone.tsx'
import { Own, useSure } from '../own.tsx'
import { healing, on, onlyA, trouble } from '../says.ts'
import { ChangingPage } from './changing.tsx'
import { AddPage, DevicesPage, LostPage } from './devices.tsx'
import { LeavePage } from './leave.tsx'
import { WordsPage } from './words.tsx'

/** `asked`: Home's question about a backup, which can be put off. */
export default function Protection({ asked }: { asked?: boolean }) {
  const { change } = useWallet()
  const { page } = useParams<{ page?: string }>()
  if (asked) return change ? <Redirect to="/protection" replace /> : <WordsPage asked />
  if (change && inDrawer && onlyA('coin', change)) return <Redirect to="/protection/coin" replace />
  if (change) return <ChangingPage key={change.at} change={change} />
  switch (page) {
    case undefined:
      return <Hub />
    case 'words':
      return <WordsPage />
    case 'devices':
      return <DevicesPage />
    case 'add':
      return <AddPage />
    case 'lost':
      return <LostPage />
    case 'renewals':
      return <RenewPage />
    case 'coin':
      return <CoinPage />
    case 'leave':
      return <LeavePage />
    default:
      return <Redirect to="/protection" replace />
  }
}

function Hub() {
  const { wallet } = useAroundWallet()
  const saved = useSaved()
  const { online } = useAround()
  const { data: home } = useHome()
  const { data: h, isError, isFetching, refetch } = useHealth()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const turnOff = useTurnOff()
  const back = useBack()
  const visit = useVisit()
  const ours = useOurs()
  // Opened from this device, it's closed without a passkey, and has a row of its own.
  const stuck = !!useWallet().sites?.visit?.stuck && !!h?.visit
  const wrong = ours && !stuck ? undefined : trouble(h, stuck)
  const cut = h && !h.keys.includes(saved.key)
  const words = h?.keys.filter((k) => saved.keys?.[k]?.is === 'words').length ?? 0
  // A key nobody named could be backup words, so then they aren't all called devices.
  const named = h?.keys.every((k) => k === saved.key || saved.keys?.[k])
  const devices = h ? h.keys.length - words : 0
  /** Said only while nothing on this page says otherwise. */
  const sure = useSure()
  const off = !!home && sure && !visit && !home.oldKey

  if (h?.stands === 'left' || cut)
    return (
      <Own step="gone" onBack={back}>
        <Title className="sc-title">{cut ? t`This device was removed` : STANDS.left.title}</Title>
        <p className="sc-say">{cut ? FIX['key-removed'] : `${STANDS.left.fix}.`}</p>
        <div className="sc-foot">
          {cut ? (
            <Gone />
          ) : (
            <Button onClick={() => void wallet.forgetWallet()}>{t`Forget it on this device`}</Button>
          )}
        </div>
      </Own>
    )
  const saw = { saved: t`Saved`, unknown: t`Not known on this device`, no: t`Not saved yet` }
  return (
    <Own step="safety" onBack={back}>
      <Title className="sc-title">{t`Safety`}</Title>
      {off && <p className="sc-say">{t`This address’s old key is off for good.`}</p>}
      {home?.oldKey && !wrong ? (
        <div className="mt-3">
          <OldKey onPress={turnOff} />
        </div>
      ) : (
        wrong &&
        h && (
          <div className="mt-3">
            <One
              of={{
                ...{ id: h.stands, title: wrong.title, text: wrong.fix, busy: !!busy || !online },
                go: () => void ask('change', () => wallet.change(healing(h), here())),
              }}
            />
          </div>
        )
      )}
      {visit && !stuck && (
        <div className="mt-3">
          <One of={visit} />
        </div>
      )}
      <Wrong>{online ? problem : offline()}</Wrong>
      {isError && online && (
        <Again busy={isFetching} onClick={() => void refetch()}>{t`Couldn’t check on Stellar.`}</Again>
      )}
      <ul className="sc-list">
        {off && (
          <Outside href={addressOf(saved.network, saved.owner)} Mark={ShieldTick} name={t`See for yourself`}>
            {t`Stellar’s public record`}
          </Outside>
        )}
        <Part to="/protection/words" Mark={Key} name={t`Backup words`}>
          {words > 1 ? t`Old ones still work` : saw[saved.words ?? 'no']}
        </Part>
        <Part to="/protection/devices" Mark={Lock} name={t`Devices`}>
          {h &&
            (named
              ? plural(devices, { one: '# device', other: '# devices' })
              : plural(devices, { one: '# key', other: '# keys' }))}
        </Part>
        <Part to="/protection/renewals" Mark={ClockRewind} name={t`Renewals`}>
          {h && (h.stands === 'renews' && !h.added ? t`Needs you` : t`By itself`)}
        </Part>
        <Part to="/protection/leave" Mark={ArrowRight} name={t`Leave Stillmine`}>
          {t`Your address goes with you`}
        </Part>
      </ul>
    </Own>
  )
}

/** One part of what keeps it safe, and how that stands. Until Stellar was read it has the room, and says nothing. */
function Part({
  to,
  Mark,
  name,
  children,
}: {
  to: string
  Mark: Icon
  name: string
  children?: string | undefined
}) {
  const open = useOpen()
  return (
    <li>
      <button type="button" className="sc-row" onClick={() => open(to)}>
        <span className="sc-mark">
          <Mark size={20} />
        </span>
        <span className="sc-what">
          <b>{name}</b>
          <small>{children || '\u00a0'}</small>
        </span>
      </button>
    </li>
  )
}

function RenewPage() {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { data: h } = useHealth()
  const { busy, problem, ask, say } = usePasskey()
  const here = useWhileHere()
  const back = useBack('/protection')
  const [copy, setCopy] = useState<'making' | 'saved'>()
  // Read once, so the date doesn't move while someone looks at it.
  const [now] = useState(Date.now)
  const soon = h?.ends !== undefined && h.ends - now < 10 * 86_400_000
  /** Renewals are already signed, so a copy of them works without us. */
  const keep = async () => {
    setCopy('making')
    say(undefined)
    try {
      const kept = await saveFile('stillmine-renewals.json', await wallet.renewals(), 'application/json')
      setCopy(kept ? 'saved' : undefined)
    } catch {
      setCopy(undefined)
      say(t`Couldn’t get them right now. Try again.`)
    }
  }
  return (
    <Own step="renewals" onBack={back}>
      <Title className="sc-title">{soon ? t`Renew it now` : t`Your protection renews itself`}</Title>
      <p className="sc-say">
        {h?.ends
          ? soon
            ? t`Sending stops on ${on(h.ends)}. Our own renewal didn’t get through.`
            : t`Good until ${on(h.ends)}. We renew it long before, for free.`
          : t`Stellar asks for this every few months. We do it, for free.`}
      </p>
      {copy === 'saved' && (
        <p className="sc-say" role="status">
          {t`Copy saved. Save a new one after any change.`}
        </p>
      )}
      <div className="sc-foot">
        <Wrong>{online ? problem : offline()}</Wrong>
        <Button
          quiet={!soon}
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('change', () => wallet.change({ kind: 'renew' }, here()))}
        >
          {!busy && <FaceId size={22} />} {t`Renew now`}
        </Button>
        {copy !== 'saved' && (
          <TextButton disabled={!online || !!busy || copy === 'making'} onClick={keep}>
            {t`Save a copy, in case we’re gone`}
          </TextButton>
        )}
      </div>
    </Own>
  )
}

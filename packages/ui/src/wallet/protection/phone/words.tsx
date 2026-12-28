/** Backup words: a second key, on paper, for the day every device is gone. */
import { t } from '@lingui/core/macro'
import { type ReactNode, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../../../data.tsx'
import { FaceId } from '../../../icons.tsx'
import { Button } from '../../../parts.tsx'
import { useAroundWallet, useSaved } from '../../bindings.tsx'
import { Title, useBack, useWhileHere } from '../../frame.tsx'
import { usePasskey } from '../../outside.tsx'
import { offline, SeeRest, Slow, TextButton, Wrong } from '../../pieces.tsx'
import { useWhole } from '../../whole.ts'
import { type Listed, namesOf, useKeys } from '../keys.ts'
import { useNewWords } from '../new-words.ts'
import { Own } from '../own.tsx'
import { on } from '../says.ts'
import { Staying } from './keys.tsx'
import { Checked, Written } from './written.tsx'

/** `asked`: it came up by itself once their own money was here, or they pressed it on Home. It can wait. */
export function WordsPage({ asked }: { asked?: boolean }) {
  const { wallet, site } = useAroundWallet()
  const saved = useSaved()
  const { online } = useAround()
  const { busy, problem, ask, say } = usePasskey()
  const { all: keys, order, sure, isError, again, changed } = useKeys()
  const [, go] = useLocation()
  const here = useWhileHere()
  const back = useBack('/protection')
  const all = useNewWords()
  const [now, setNow] = useState<'asks' | 'written' | 'checking' | 'checked' | 'saved'>('asks')
  // The ones from before this visit. New ones are added first, so there's never a moment without any.
  const [before] = useState(() => Object.entries(saved.keys ?? {}).filter(([, k]) => k.is === 'words'))
  // Written down before the passkey is asked for, so until the list is read it only says that they were made.
  const old = before.filter(([k]) => (keys ? order.includes(k) : saved.words === 'saved'))
  // New words count as read only once they're in the list too.
  const fresh = Object.entries(saved.keys ?? {}).filter(
    ([k, x]) => x.is === 'words' && !before.some(([b]) => b === k),
  )
  const read = sure && fresh.every(([k]) => order.includes(k))
  const since = old.at(-1)?.[1].at
  const leave = () => (asked ? go('/') : back())
  const staying = (off: string[]) => keys?.filter((k) => !off.includes(k.key)) ?? []
  const switchOff = (off: string[]) =>
    ask('change', async () => {
      const no = await changed()
      if (no) return say(no)
      await wallet.change(
        { kind: 'remove', keys: off, keep: staying(off).map((k) => k.key), was: 'words' },
        here(),
      )
    })
  const about = { read, isError, again, busy: !!busy, problem }

  if (now === 'written' && all)
    return (
      <Own step={now} onBack={() => setNow('asks')}>
        <Written
          all={all}
          title={t`Write these down`}
          say={t`On paper, in this order. Whoever has them has your money.`}
          onDone={() => setNow('checking')}
        />
      </Own>
    )
  if (now === 'checking' && all)
    return (
      <Own step={now} onBack={() => setNow('written')}>
        <Checked all={all} onDone={() => setNow('checked')} onAgain={() => setNow('written')} />
      </Own>
    )
  if (now === 'checked' && all)
    return (
      <Own step={now} onBack={busy ? undefined : () => setNow('written')}>
        <Title className="sc-title">{t`Save these words`}</Title>
        <p className="sc-say">{t`They don’t open your wallet until you do.`}</p>
        <div className="sc-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          <Slow busy={!!busy}>{t`Keep your paper.`}</Slow>
          <Button
            busy={!!busy}
            disabled={!online}
            onClick={() =>
              ask('save-words', async () => {
                await wallet.saveWords(all.join(' '), here())
                setNow('saved')
                again()
              })
            }
          >
            {!busy && <FaceId size={22} />} {busy ? t`Saving` : t`Save them`}
          </Button>
        </div>
      </Own>
    )
  if (now === 'saved')
    return (
      <Own step={now}>
        <Title className="sc-title">{t`Backup words saved`}</Title>
        {old.length ? (
          <OldOnes
            {...about}
            say={t`The old ones still work until you switch them off.`}
            list={staying(old.map(([k]) => k))}
            does={t`Switch off the old ones`}
            onOff={() => switchOff(old.map(([k]) => k))}
          >
            <TextButton disabled={!!busy} onClick={leave}>{t`Not now`}</TextButton>
          </OldOnes>
        ) : (
          <>
            <p className="sc-say">
              {t`If you lose your passkey, they bring your wallet back. No website ever needs them, not even ours.`}
            </p>
            <div className="sc-foot">
              <Button onClick={leave}>{t`Done`}</Button>
            </div>
          </>
        )}
      </Own>
    )
  // Somebody went back to the question after answering it.
  if (asked && saved.words) return <Redirect to="/" replace />
  // They chose "Not now" before, or closed the page. The newest ones stay.
  const sets = order.filter((k) => saved.keys?.[k]?.is === 'words')
  // The guard lists the oldest first. Dates can't tell: a device let in by link only knows the day.
  const replaced = sets.slice(0, -1)
  if (replaced.length)
    return (
      <Own step="replaced" onBack={leave}>
        <Title className="sc-title">{t`Your old words still work`}</Title>
        <OldOnes
          {...about}
          say={t`Whoever has them can open this wallet.`}
          list={staying(replaced)}
          does={t`Switch them off`}
          onOff={() => switchOff(replaced)}
        >
          <TextButton disabled={!!busy || !all} onClick={() => setNow('written')}>
            {t`Make new ones`}
          </TextButton>
        </OldOnes>
      </Own>
    )
  const first = !old.length && saved.words !== 'unknown'
  return (
    <Own step={now} onBack={asked ? undefined : leave}>
      <Title className="sc-title">{first ? t`Back up your wallet` : t`Backup words`}</Title>
      <p className="sc-say">
        {first && order.length > 1
          ? t`Only your devices open it. If you lose them all, 24 words on paper bring your money back.`
          : first
            ? t`Only your passkey opens it. If you lose that, 24 words on paper bring your money back.`
            : old.length
              ? since
                ? t`Saved on ${on(since)}. Lost or seen by someone? Make new ones.`
                : t`Saved. Lost or seen by someone? Make new ones.`
              : t`This device can’t tell if you saved any. If you did, they still work.`}
        {site && ` ${t`You type them only in our browser extension, never on a website.`}`}
      </p>
      <div className="sc-foot">
        <Button quiet={!!old.length} disabled={!all} onClick={() => setNow('written')}>
          {first ? t`Show my words` : t`Make new ones`}
        </Button>
        {asked && <TextButton onClick={leave}>{t`Not now`}</TextButton>}
      </div>
    </Own>
  )
}

/** Words from before still open it. What stays is shown first, and switching them off waits until it was read. */
function OldOnes({
  say,
  list,
  does,
  onOff,
  read,
  isError,
  again,
  busy,
  problem,
  children,
}: {
  say: string
  list: Listed[]
  does: string
  onOff: () => void
  read: boolean
  isError: boolean
  again: () => void
  busy: boolean
  problem?: string
  children: ReactNode
}) {
  const { online } = useAround()
  const { end, seen, down } = useWhole(read ? namesOf(list) : '')
  return (
    <>
      <p className="sc-say">{say}</p>
      <Staying list={read ? list : undefined} />
      <span ref={end} />
      <div className="sc-foot">
        <Wrong>{online ? (problem ?? (isError && t`Couldn’t reach Stellar.`)) : offline()}</Wrong>
        {isError && online ? (
          <Button onClick={again}>{t`Try again`}</Button>
        ) : !seen ? (
          <SeeRest onClick={down} />
        ) : (
          <Button busy={busy || (online && !read)} disabled={!online || !read} onClick={onOff}>
            {!busy && read && <FaceId size={22} />} {does}
          </Button>
        )}
        {children}
      </div>
    </>
  )
}

/** Backup words: a second key, on paper, for the day every device is gone. The sheet ends in an envelope with their face on it. */
import { t } from '@lingui/core/macro'
import { type ReactNode, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import { useBack, useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { offline, SeeRest, Slow, TextButton } from '../pieces.tsx'
import { Foot } from '../swap/deal.tsx'
import { useWhole } from '../whole.ts'
import { Envelope } from './envelope.tsx'
import { type Listed, namesOf, useKeys } from './keys.ts'
import { useNewWords } from './new-words.ts'
import { on } from './says.ts'
import { Checked, Written } from './sheet-of-words.tsx'
import { Stays } from './stays.tsx'
import { Step } from './step.tsx'

/** `asked`: it came up by itself once their own money was here, or they pressed it on Home. It can wait. */
export function WordsPage({ asked }: { asked?: boolean }) {
  const { wallet, site } = useAroundWallet()
  const saved = useSaved()
  const { owner, name: whose } = saved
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
  const name = t`Backup words`
  const art = (is: 'out' | 'in' | 'sealed') => <Envelope {...{ is, owner }} name={whose} />

  if (now === 'written' && all)
    return (
      <Step
        {...{ is: now, name, onBack: () => setNow('asks') }}
        title={t`Write these down`}
        says={t`On paper, in this order. Whoever has them has your money.`}
      >
        <Written {...{ all, owner }} onDone={() => setNow('checking')} />
      </Step>
    )
  if (now === 'checking' && all)
    return (
      <Step
        {...{ is: now, name, onBack: () => setNow('written') }}
        title={t`Look at your paper`}
        says={t`Three of your words, to be sure they’re all there.`}
      >
        <Checked {...{ all, owner }} onDone={() => setNow('checked')} onAgain={() => setNow('written')} />
      </Step>
    )
  if (now === 'checked' && all)
    return (
      <Step
        {...{ is: now, name, onBack: busy ? undefined : () => setNow('written'), art: art('in') }}
        title={t`Save these words`}
        says={t`They don’t open your wallet until you do.`}
      >
        <Slow busy={!!busy}>{t`Keep your paper.`}</Slow>
        <Foot wrong={online ? problem : offline()}>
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
        </Foot>
      </Step>
    )
  if (now === 'saved')
    return (
      <Step
        {...{ is: now, name, art: art('sealed') }}
        title={t`Backup words saved`}
        says={
          old.length
            ? t`The old ones still work until you switch them off.`
            : t`If you lose your passkey, they bring your wallet back. No website ever needs them, not even ours.`
        }
      >
        {old.length ? (
          <OldOnes
            {...about}
            list={staying(old.map(([k]) => k))}
            does={t`Switch off the old ones`}
            onOff={() => switchOff(old.map(([k]) => k))}
          >
            <TextButton disabled={!!busy} onClick={leave}>{t`Not now`}</TextButton>
          </OldOnes>
        ) : (
          <Foot>
            <Button onClick={leave}>{t`Done`}</Button>
          </Foot>
        )}
      </Step>
    )
  // Somebody went back to the question after answering it.
  if (asked && saved.words) return <Redirect to="/" replace />
  // They chose "Not now" before, or closed the page. The newest ones stay.
  const sets = order.filter((k) => saved.keys?.[k]?.is === 'words')
  // The guard lists the oldest first. Dates can't tell: a device let in by link only knows the day.
  const replaced = sets.slice(0, -1)
  if (replaced.length)
    return (
      <Step
        {...{ is: 'replaced', name, onBack: leave }}
        title={t`Your old words still work`}
        says={t`Whoever has them can open this wallet.`}
      >
        <OldOnes
          {...about}
          list={staying(replaced)}
          does={t`Switch them off`}
          onOff={() => switchOff(replaced)}
        >
          <TextButton disabled={!!busy || !all} onClick={() => setNow('written')}>
            {t`Make new ones`}
          </TextButton>
        </OldOnes>
      </Step>
    )
  const first = !old.length && saved.words !== 'unknown'
  return (
    <Step
      {...{ is: now, name, onBack: asked ? undefined : leave, art: art(old.length ? 'sealed' : 'out') }}
      title={first ? t`Back up your wallet` : old.length ? t`Your words are saved` : t`Backup words`}
      says={
        <>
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
        </>
      }
    >
      <Foot>
        <Button quiet={!!old.length} disabled={!all} onClick={() => setNow('written')}>
          {first ? t`Show my words` : t`Make new ones`}
        </Button>
        {asked && <TextButton onClick={leave}>{t`Not now`}</TextButton>}
      </Foot>
    </Step>
  )
}

/** Words from before still open it. What stays is shown first, and switching them off waits until it was read. */
function OldOnes({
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
  list: Listed[]
  does: string
  onOff: () => void
  read: boolean
  isError: boolean
  again: () => void
  busy: boolean
  problem?: string | undefined
  children: ReactNode
}) {
  const { online } = useAround()
  const { end, seen, down } = useWhole(read ? namesOf(list) : '')
  return (
    <>
      <Stays list={read ? list : undefined} />
      <span ref={end} />
      <Foot wrong={online ? (problem ?? (isError && t`Couldn’t reach Stellar.`)) : offline()}>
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
      </Foot>
    </>
  )
}

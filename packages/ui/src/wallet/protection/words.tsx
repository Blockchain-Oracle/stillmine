/** Backup words: a second key, on paper, for the day every device is gone. The sheet ends in an envelope with their face on it. */
import { t } from '@lingui/core/macro'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { type ReactNode, useState } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import { useBack, useWhileHere } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { offline, SeeRest, Slow, TextButton } from '../pieces-more.tsx'
import { useWhole } from '../whole.ts'
import { Envelope, type Is } from './envelope.tsx'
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
  /** The ones they have, for as long as they're on screen. */
  const [read, setRead] = useState<string[]>()
  // The ones from before this visit. New ones are added first, so there's never a moment without any.
  const [before] = useState(() => Object.entries(saved.keys ?? {}).filter(([, k]) => k.is === 'words'))
  // Written down before the passkey is asked for, so until the list is read it only says that they were made.
  const old = before.filter(([k]) => (keys ? order.includes(k) : saved.words === 'saved'))
  // New words count as read only once they're in the list too.
  const fresh = Object.entries(saved.keys ?? {}).filter(
    ([k, x]) => x.is === 'words' && !before.some(([b]) => b === k),
  )
  const known = sure && fresh.every(([k]) => order.includes(k))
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
  const save = () =>
    ask('save-words', async () => {
      if (!all) return
      await wallet.saveWords(all.join(' '), here())
      setNow('saved')
      again()
    })
  const about = { known, isError, again, busy: !!busy, problem }
  const art = (is: Is) => <Envelope {...{ is, owner }} name={whose} />
  // The guard lists the oldest first. Dates can't tell: a device let in by link only knows the day.
  const sets = order.filter((k) => saved.keys?.[k]?.is === 'words')
  const newest = sets.at(-1) ?? old.at(-1)?.[0]
  /** Made or typed on this device, so its passkey opens them. */
  const mine = newest && saved.keys?.[newest]?.copy?.to === saved.key ? newest : undefined

  if (read)
    return (
      <Written
        {...{ all: read, again: true }}
        title={t`Your backup words`}
        says={t`Whoever has them has your money.`}
        onBack={() => setRead(undefined)}
        onDone={() => setRead(undefined)}
      />
    )
  if (now === 'written' && all)
    return (
      <Written
        {...{ all }}
        title={t`Your backup words`}
        says={t`Write them down or copy them. Whoever has them has your money.`}
        onBack={() => setNow('asks')}
        // A word written by hand can be wrong. One that was copied can't.
        onDone={(copied) => {
          setNow(copied ? 'checked' : 'checking')
          if (copied) save()
        }}
      />
    )
  if (now === 'checking' && all)
    return <Checked {...{ all }} onBack={() => setNow('written')} onDone={() => setNow('checked')} />
  if (now === 'checked' && all)
    return (
      <Step
        {...{ is: now, onBack: busy ? undefined : () => setNow('written'), art: art('in') }}
        title={t`Save these words`}
        says={t`They don’t open your wallet until you do.`}
        wrong={online ? problem : offline()}
        acts={
          <Button busy={!!busy} disabled={!online} onClick={save}>
            {!busy && <FaceId size={22} />} {busy ? t`Saving` : t`Save them`}
          </Button>
        }
      >
        {busy && <Slow busy>{t`Keep them safe.`}</Slow>}
      </Step>
    )
  if (now === 'saved')
    return old.length ? (
      <OldOnes
        {...about}
        is={now}
        art={art('sealed')}
        title={t`Backup words saved`}
        says={t`The old ones still work until you switch them off.`}
        list={staying(old.map(([k]) => k))}
        does={t`Switch off the old ones`}
        onOff={() => switchOff(old.map(([k]) => k))}
      >
        <TextButton disabled={!!busy} onClick={leave}>{t`Not now`}</TextButton>
      </OldOnes>
    ) : (
      <Step
        {...{ is: now, art: art('sealed') }}
        title={t`Backup words saved`}
        says={t`If you lose your passkey, they bring your wallet back. No website ever needs them, not even ours.`}
        acts={<Button onClick={leave}>{t`Done`}</Button>}
      />
    )
  // Somebody went back to the question after answering it.
  if (asked && saved.words) return <Redirect to="/" replace />
  // They chose "Not now" before, or closed the page. The newest ones stay.
  const replaced = sets.slice(0, -1)
  if (replaced.length)
    return (
      <OldOnes
        {...about}
        is="replaced"
        art={art('sealed')}
        onBack={leave}
        title={t`Your old words still work`}
        says={t`Whoever has them can open this wallet.`}
        list={staying(replaced)}
        does={t`Switch them off`}
        onOff={() => switchOff(replaced)}
      >
        <TextButton disabled={!!busy || !all} onClick={() => setNow('written')}>
          {t`Make new ones`}
        </TextButton>
      </OldOnes>
    )
  const first = !old.length && saved.words !== 'unknown'
  const make = first ? t`Show my words` : t`Make new ones`
  const day = since ? t`Saved on ${on(since)}.` : t`Saved.`
  return (
    <Step
      {...{ is: now, onBack: asked ? undefined : leave, art: art(old.length ? 'sealed' : 'out') }}
      title={first ? t`Back up your wallet` : old.length ? t`Your words are saved` : t`Backup words`}
      says={
        <>
          {first && order.length > 1
            ? t`Only your devices open it. If you lose them all, 24 words bring your money back.`
            : first
              ? t`Only your passkey opens it. If you lose that, 24 words bring your money back.`
              : mine
                ? `${day} ${t`Lost or seen by someone? Make new ones.`}`
                : old.length
                  ? `${day} ${t`They weren’t made on this device, so it can’t show them.`}`
                  : t`This device can’t tell if you saved any. If you did, they still work.`}
          {site && !mine && ` ${t`You type them only in our browser extension, never on a website.`}`}
        </>
      }
      wrong={problem}
      acts={
        mine ? (
          <>
            <Button
              busy={!!busy}
              onClick={() =>
                ask('show-words', async () => {
                  try {
                    setRead((await wallet.wordsAgain(mine, here())).split(' '))
                  } catch (e) {
                    if (e instanceof PasskeyError) throw e
                    say(t`This device can’t open them anymore. Make new ones.`)
                  }
                })
              }
            >
              {!busy && <FaceId size={22} />} {t`Show my words`}
            </Button>
            <TextButton disabled={!all || !!busy} onClick={() => setNow('written')}>
              {make}
            </TextButton>
          </>
        ) : (
          <>
            <Button quiet={!!old.length} disabled={!all} onClick={() => setNow('written')}>
              {make}
            </Button>
            {asked && <TextButton onClick={leave}>{t`Not now`}</TextButton>}
          </>
        )
      }
    />
  )
}

/** Words from before still open it. What stays is shown first, and switching them off waits until it was read. */
function OldOnes({
  list,
  does,
  onOff,
  known,
  isError,
  again,
  busy,
  problem,
  children,
  ...page
}: {
  is: string
  art: ReactNode
  title: string
  says: string
  onBack?: () => void
  list: Listed[]
  does: string
  onOff: () => void
  /** Every key is read, the newest one too. */
  known: boolean
  isError: boolean
  again: () => void
  busy: boolean
  problem?: string | undefined
  children: ReactNode
}) {
  const { online } = useAround()
  const { end, seen, down } = useWhole(known ? namesOf(list) : '')
  return (
    <Step
      {...{ ...page, end }}
      wrong={online ? (problem ?? (isError && t`Couldn’t reach Stellar.`)) : offline()}
      acts={
        <>
          {isError && online ? (
            <Button onClick={again}>{t`Try again`}</Button>
          ) : !seen ? (
            <SeeRest onClick={down} />
          ) : (
            <Button busy={busy || (online && !known)} disabled={!online || !known} onClick={onOff}>
              {!busy && known && <FaceId size={22} />} {does}
            </Button>
          )}
          {children}
        </>
      }
    >
      <Stays list={known ? list : undefined} />
    </Step>
  )
}

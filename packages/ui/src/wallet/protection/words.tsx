/** Backup words: a second key, on paper, for the day every device is gone. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import { Page } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { offline, SeeRest, Slow, TextButton, Wrong } from '../pieces.tsx'
import { Paper, Rest } from '../rest.tsx'
import { useWhole } from '../whole.ts'
import { Stay, useKeys, Waits } from './keys.tsx'
import { on } from './says.ts'
import { useNewWords, Written } from './written.tsx'

/** `must`: with real money there's no "later". */
export function WordsPage({ must }: { must?: boolean }) {
  const { wallet } = useAroundWallet()
  const saved = useSaved()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const { all: keys, order, sure, isError, again } = useKeys()
  const [, go] = useLocation()
  const all = useNewWords()
  const [now, setNow] = useState<'asks' | 'written' | 'checked' | 'saved'>('asks')
  // The ones from before this visit. New ones are added first, so there's never a moment without any.
  const [before] = useState(() => Object.entries(saved.keys ?? {}).filter(([, k]) => k.is === 'words'))
  const old = before.filter(([k]) => !keys || order.includes(k))
  // New words count as read only once they're in the list too.
  const fresh = Object.entries(saved.keys ?? {}).filter(
    ([k, x]) => x.is === 'words' && !before.some(([b]) => b === k),
  )
  const read = sure && fresh.every(([k]) => order.includes(k))
  const back = must ? undefined : '/protection'
  const since = old.at(-1)?.[1].at
  const whole = useWhole(keys?.length)
  const staying = (off: string[]) => keys?.filter((k) => !off.includes(k.key)) ?? []
  const switchOff = (off: string[]) =>
    ask('change', () =>
      wallet.change({ kind: 'remove', keys: off, keep: staying(off).map((k) => k.key), was: 'words' }),
    )

  if (now === 'written' && all)
    return <Written all={all} back={() => setNow('asks')} onDone={() => setNow('checked')} />
  if (now === 'checked' && all)
    return (
      <Page
        out={must}
        title={t`One last step`}
        back={busy ? undefined : () => setNow('written')}
        rest={
          <Rest>
            <Paper full />
          </Rest>
        }
      >
        <p className="wl-say">
          <Trans>They don’t work until you save them.</Trans>
        </p>
        <div className="wl-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          <Slow busy={!!busy}>{t`Keep your paper.`}</Slow>
          <Button
            busy={!!busy}
            disabled={!online}
            onClick={() =>
              ask('save-words', async () => {
                await wallet.saveWords(all.join(' '))
                setNow('saved')
                again()
              })
            }
          >
            {busy ? t`Saving` : t`Save them`} {!busy && <FaceId size={20} />}
          </Button>
        </div>
      </Page>
    )
  if (now === 'saved')
    return (
      <Page
        title={t`Backup words saved`}
        rest={
          <Rest>
            <Paper full />
          </Rest>
        }
      >
        <p className="wl-say">
          {old.length
            ? t`The old ones still work until you switch them off.`
            : t`Lose everything, and they bring your wallet back.`}
        </p>
        {!!old.length && (read ? <Stay list={staying(old.map(([k]) => k))} /> : !isError && <Waits />)}
        <span ref={whole.end} />
        <div className="wl-foot">
          <Wrong>
            {online ? (problem ?? (!!old.length && isError && t`Couldn’t reach Stellar.`)) : offline()}
          </Wrong>
          {old.length ? (
            <>
              {isError && online ? (
                <Button onClick={again}>{t`Try again`}</Button>
              ) : !whole.seen ? (
                <SeeRest onClick={whole.down} />
              ) : (
                <Button
                  busy={!!busy || (online && !read)}
                  disabled={!online || !read}
                  onClick={() => switchOff(old.map(([k]) => k))}
                >
                  {t`Switch off the old ones`} {!busy && read && <FaceId size={20} />}
                </Button>
              )}
              <TextButton disabled={!!busy} onClick={() => go('/protection')}>
                {t`Not now`}
              </TextButton>
            </>
          ) : (
            <Button onClick={() => go(must ? '/' : '/protection')}>{t`Done`}</Button>
          )}
        </div>
      </Page>
    )
  // They chose "Not now" before, or closed the page. The newest ones stay.
  const sets = order.filter((k) => saved.keys?.[k]?.is === 'words')
  // The guard lists the oldest first. Dates can't tell: a device let in by link only knows the day.
  const replaced = sets.slice(0, -1)
  if (replaced.length)
    return (
      <Page
        title={t`Your old words still work`}
        back={back}
        rest={
          <Rest asks>
            <Paper full />
          </Rest>
        }
      >
        <p className="wl-say">
          <Trans>Whoever has them can open this wallet.</Trans>
        </p>
        <Stay list={staying(replaced)} />
        <span ref={whole.end} />
        <div className="wl-foot">
          <Wrong>{online ? (problem ?? (isError && t`Couldn’t reach Stellar.`)) : offline()}</Wrong>
          {isError && online ? (
            <Button onClick={again}>{t`Try again`}</Button>
          ) : !whole.seen ? (
            <SeeRest onClick={whole.down} />
          ) : (
            <Button
              busy={!!busy || (online && !read)}
              disabled={!online || !read}
              onClick={() => switchOff(replaced)}
            >
              {t`Switch them off`} {!busy && read && <FaceId size={20} />}
            </Button>
          )}
          <TextButton disabled={!!busy || !all} onClick={() => setNow('written')}>
            {t`Make new ones`}
          </TextButton>
        </div>
      </Page>
    )
  const unknown = !old.length && saved.words === 'unknown'
  return (
    <Page
      out={must}
      title={old.length || unknown ? t`Backup words` : t`Save your backup words`}
      back={back}
      rest={
        <Rest>
          <Paper full={!!old.length} />
        </Rest>
      }
    >
      <p className="wl-say">
        {old.length
          ? since
            ? t`Saved on ${on(since)}. Lost or seen by someone? Make new ones.`
            : t`Saved. Lost or seen by someone? Make new ones.`
          : unknown
            ? t`This device can’t tell if you saved any. If you did, they still work.`
            : t`They open your wallet if you lose your passkey. Get a pen.`}
      </p>
      <div className="wl-foot">
        <Button quiet={!!old.length} disabled={!all} onClick={() => setNow('written')}>
          {old.length || unknown ? t`Make new ones` : t`Show my words`}
        </Button>
        {!must && !old.length && <TextButton onClick={() => go('/')}>{t`Later`}</TextButton>}
      </div>
    </Page>
  )
}

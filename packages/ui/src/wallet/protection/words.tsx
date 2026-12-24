/** Backup words: a second key, on paper, for the day every device is gone. */
import { useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { CheckCircle, FaceId, Key } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useSaved } from '../bindings.tsx'
import { Page } from '../frame.tsx'
import { usePasskey } from '../outside.tsx'
import { OFFLINE, Slow, TextButton, Wrong } from '../pieces.tsx'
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
  const staying = (off: string[]) => keys?.filter((k) => !off.includes(k.key)) ?? []
  const switchOff = (off: string[]) =>
    ask('change', () =>
      wallet.change({ kind: 'remove', keys: off, keep: staying(off).map((k) => k.key), was: 'words' }),
    )

  if (now === 'written' && all)
    return <Written all={all} back={() => setNow('asks')} onDone={() => setNow('checked')} />
  if (now === 'checked' && all)
    return (
      <Page title="One last step" back={busy ? undefined : () => setNow('written')} mark={<Key size={26} />}>
        <p className="wl-say">They don’t work until you save them.</p>
        <div className="wl-foot">
          <Wrong>{online ? problem : OFFLINE}</Wrong>
          <Slow busy={!!busy}>Keep your paper.</Slow>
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
            {busy ? 'Saving' : 'Save them'} {!busy && <FaceId size={20} />}
          </Button>
        </div>
      </Page>
    )
  if (now === 'saved')
    return (
      <Page title="Backup words saved" back={undefined} mark={<CheckCircle size={26} />}>
        <p className="wl-say">
          {old.length
            ? 'The old ones still work until you switch them off.'
            : 'Lose everything, and they bring your wallet back.'}
        </p>
        {!!old.length && (read ? <Stay list={staying(old.map(([k]) => k))} /> : !isError && <Waits />)}
        <div className="wl-foot">
          <Wrong>
            {online ? (problem ?? (!!old.length && isError && 'Couldn’t reach Stellar.')) : OFFLINE}
          </Wrong>
          {old.length ? (
            <>
              {isError && online ? (
                <Button onClick={again}>Try again</Button>
              ) : (
                <Button
                  busy={!!busy || (online && !read)}
                  disabled={!online || !read}
                  onClick={() => switchOff(old.map(([k]) => k))}
                >
                  Switch off the old ones {!busy && read && <FaceId size={20} />}
                </Button>
              )}
              <TextButton disabled={!!busy} onClick={() => go('/protection')}>
                Not now
              </TextButton>
            </>
          ) : (
            <Button onClick={() => go(must ? '/' : '/protection')}>Done</Button>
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
      <Page title="Your old words still work" back={back} mark={<Key size={26} />} asks>
        <p className="wl-say">Whoever has them can open this wallet.</p>
        <Stay list={staying(replaced)} />
        <div className="wl-foot">
          <Wrong>{online ? (problem ?? (isError && 'Couldn’t reach Stellar.')) : OFFLINE}</Wrong>
          {isError && online ? (
            <Button onClick={again}>Try again</Button>
          ) : (
            <Button
              busy={!!busy || (online && !read)}
              disabled={!online || !read}
              onClick={() => switchOff(replaced)}
            >
              Switch them off {!busy && read && <FaceId size={20} />}
            </Button>
          )}
          <TextButton disabled={!!busy || !all} onClick={() => setNow('written')}>
            Make new ones
          </TextButton>
        </div>
      </Page>
    )
  const unknown = !old.length && saved.words === 'unknown'
  return (
    <Page
      title={old.length || unknown ? 'Backup words' : 'Save your backup words'}
      back={back}
      mark={<Key size={26} />}
    >
      <p className="wl-say">
        {old.length
          ? `Saved${since ? ` on ${on(since)}` : ''}. Make new ones if someone may have seen them, or they’re lost.`
          : unknown
            ? 'This device can’t tell if you saved any. If you did, they still work.'
            : '24 words that open this wallet if you ever lose your passkey. You’ll need a pen.'}
      </p>
      <div className="wl-foot">
        <Button quiet={!!old.length} disabled={!all} onClick={() => setNow('written')}>
          {old.length || unknown ? 'Make new ones' : 'Show my words'}
        </Button>
        {!must && !old.length && <TextButton onClick={() => go('/')}>Later</TextButton>}
      </div>
    </Page>
  )
}

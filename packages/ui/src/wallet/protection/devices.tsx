/** Every key that opens this wallet: let another device in, or cut one off. */
import { letters, pairingText } from '@stillmine/core/change'
import type { Fresh, NewDevice } from '@stillmine/core/wallet'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { AlertCircle, CheckCircle, ChevronRight, FaceId, Lock } from '../../icons.tsx'
import { Button, Spinner } from '../../parts.tsx'
import { useAroundWallet, useHealth, useSaved } from '../bindings.tsx'
import { Code } from '../code.tsx'
import { thisDevice } from '../device.ts'
import { Page } from '../frame.tsx'
import { linkFor } from '../link.ts'
import { usePasskey } from '../outside.tsx'
import { CopyButton, OFFLINE, Slow, TextButton, Wrong } from '../pieces.tsx'
import { Keys, type Listed, listed, others, Stay, useKeys, Waits } from './keys.tsx'

export function DevicesPage() {
  const { online } = useAround()
  const [, go] = useLocation()
  const keys = useKeys()
  const { all, isError, again } = keys
  const [gone, setGone] = useState<string>()

  if (gone && all?.some((k) => k.key === gone))
    return <Remove {...keys} all={all} one={gone} back={() => setGone(undefined)} />
  return (
    <Page title="Devices" back="/protection">
      {all && all.length > 1 && <p className="wl-say">Each of these opens this wallet.</p>}
      <ul className="mt-3">
        {all ? (
          <Keys
            list={all}
            act={(k) =>
              k.is === 'here'
                ? undefined
                : () => (k.is === 'words' ? go('/protection/words') : setGone(k.key))
            }
          />
        ) : (
          !isError && <Waits />
        )}
      </ul>
      <div className="wl-foot">
        <Wrong>{online ? isError && 'Couldn’t reach Stellar.' : OFFLINE}</Wrong>
        {isError && online ? (
          <Button onClick={again}>Try again</Button>
        ) : (
          <Button disabled={!online} onClick={() => go('/protection/add')}>
            Add a device
          </Button>
        )}
        <TextButton onClick={() => go('/protection/lost')}>I lost a device</TextButton>
      </div>
    </Page>
  )
}

/**
 * While it's open for the change, whoever still holds a key can get in the way. So their money can go first.
 * `one`: the key they pressed. Without it, everything goes but this device and their words.
 */
function Remove({
  all,
  one,
  sure,
  isError,
  again,
  back,
}: {
  all: Listed[]
  one?: string
  sure: boolean
  isError: boolean
  again: () => void
  back: () => void
}) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const [, go] = useLocation()
  const [too, setToo] = useState<string[]>([])
  const gone = one ? all.filter((k) => k.key === one || too.includes(k.key)) : others(all)
  const stay = all.filter((k) => !gone.includes(k))
  const [first, ...more] = gone
  const odd = gone.some((k) => k.is === 'other')
  const words = all.some((k) => k.is === 'words')
  const [title, say] = !one
    ? [
        'Keep only this passkey?',
        words
          ? 'Other devices stop, your backup words don’t. If someone can unlock one, send money first.'
          : `Everything else stops working${odd ? ', maybe your backup words too' : ''}. If someone can unlock one, send your money first.`,
      ]
    : more.length
      ? [
          `Cut off ${more.length > 1 ? `these ${gone.length}` : 'both'}?`,
          'They stop opening this wallet. If someone can unlock one, send your money first.',
        ]
      : odd
        ? [
            'Cut off this key?',
            `It could be ${words ? 'a lost device' : 'your backup words'}. If someone else has it, send your money first.`,
          ]
        : [
            `Cut off ${first?.is === 'old' ? 'the old passkey' : first?.name === 'Another device' ? 'that device' : first?.name}?`,
            'It stops opening this wallet. If someone can unlock it, send your money first.',
          ]
  return (
    <Page title={title} back={back} mark={<Lock size={26} />}>
      <p className="wl-say">{say}</p>
      <Stay list={stay} onCut={(k) => setToo((all) => [...all, k])} />
      <div className="wl-foot">
        <Wrong>{online ? (problem ?? (isError && 'Couldn’t reach Stellar.')) : OFFLINE}</Wrong>
        {isError && online ? (
          <Button onClick={again}>Try again</Button>
        ) : (
          <Button
            busy={!!busy || (online && !sure)}
            disabled={!online || !sure}
            onClick={() =>
              ask('change', () =>
                wallet.change({
                  kind: 'remove',
                  keys: gone.map((k) => k.key),
                  keep: stay.map((k) => k.key),
                  ...(!one && { rest: true }),
                  ...(!more.length && first?.is === 'old' && { was: 'passkey' }),
                }),
              )
            }
          >
            Cut {more.length ? 'them' : 'it'} off {!busy && sure && <FaceId size={20} />}
          </Button>
        )}
        <TextButton disabled={!!busy} onClick={() => go('/send')}>
          Send money first
        </TextButton>
      </div>
    </Page>
  )
}

/** The link never goes through us. The new device's code does, with a mark only that link can make. */
export function AddPage() {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const [, go] = useLocation()
  const { busy, problem, ask } = usePasskey()
  const { refetch } = useHealth(false)
  const [link, setLink] = useState<string>()
  const [came, setCame] = useState<{ code: NewDevice; letters: string }>()
  const [done, setDone] = useState(false)
  const [over, setOver] = useState(false)
  const [away, setAway] = useState(false)
  const [turn, setTurn] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: each turn makes a new link
  useEffect(() => {
    const end = new AbortController()
    void wallet.invite(thisDevice()).then(async (p) => {
      if (end.signal.aborted) return
      setLink(linkFor(pairingText(p)))
      const code = await wallet.code(p, end.signal, (there) => setAway(!there))
      if (end.signal.aborted) return
      if (code) setCame({ code, letters: letters(p.guard, code) })
      else setOver(true)
    })
    return () => end.abort()
  }, [wallet, turn])

  if (done)
    return (
      <Page title="It’s in" mark={<CheckCircle size={26} />}>
        <p className="wl-say">That device opens this wallet with its own passkey.</p>
        <div className="wl-foot">
          <Button onClick={() => go('/protection/devices')}>Done</Button>
        </div>
      </Page>
    )
  if (came)
    return (
      <Page title="Same code on both?" back="/protection/devices">
        <p className="wl-same-code">{came.letters}</p>
        <p className="wl-say">If they differ, someone else is trying to get in.</p>
        <div className="wl-foot">
          <Wrong>{online ? problem : OFFLINE}</Wrong>
          <Slow busy={!!busy}>Keep this open.</Slow>
          <Button
            busy={!!busy}
            disabled={!online}
            onClick={() =>
              ask('change', async () => {
                await wallet.letIn(came.code)
                setDone(true)
                void refetch()
              })
            }
          >
            {busy ? 'Letting it in' : 'Yes, let it in'} {!busy && <FaceId size={20} />}
          </Button>
          <TextButton disabled={!!busy} onClick={() => go('/protection/devices')}>
            They differ
          </TextButton>
        </div>
      </Page>
    )
  if (over)
    return (
      <Page title="That code ran out" back="/protection/devices" mark={<AlertCircle size={26} />} asks>
        <p className="wl-say">Each one works for 15 minutes.</p>
        <div className="wl-foot">
          <Button
            onClick={() => {
              setOver(false)
              setLink(undefined)
              setTurn((n) => n + 1)
            }}
          >
            Make a new one
          </Button>
        </div>
      </Page>
    )
  return (
    <Page title="Scan with the new device" back="/protection/devices">
      <p className="wl-say">Use its camera. Works for 15 minutes.</p>
      {link ? <Code text={link} name="Code for the new device" /> : <div className="wl-code" />}
      <p role="status" className="flex items-center justify-center gap-2 text-soft">
        <Spinner /> {away && online ? 'Our server is away. Trying again' : 'Waiting for it'}
      </p>
      <div className="wl-foot">
        <Wrong>{!online && OFFLINE}</Wrong>
        <CopyButton text={link ?? ''} what="link" />
      </div>
    </Page>
  )
}

/** Which one it was decides what to do, so that comes first. */
export function LostPage() {
  const { online } = useAround()
  const keys = useKeys()
  const { all, sure, isError, again } = keys
  /** `rest`: everything but this device and the words. */
  const [gone, setGone] = useState<string>()
  const [shares, setShares] = useState<'only' | 'picked'>()
  const list = all && others(all)

  // Kept, because moving to a new passkey adds a line to the list, and the page must not change under them.
  if (!shares && sure && !list?.length) setShares('only')
  if (shares)
    return <Shared back={shares === 'picked' ? () => setShares(undefined) : '/protection/devices'} />
  if (all && gone && (gone === 'rest' || all.some((k) => k.key === gone)))
    return (
      <Remove {...keys} all={all} {...(gone !== 'rest' && { one: gone })} back={() => setGone(undefined)} />
    )
  return (
    <Page title="Which one is lost?" back="/protection/devices">
      <ul className="mt-3">
        {list ? (
          <>
            <Keys list={list} act={(k) => () => setGone(k.key)} />
            <li>
              <button type="button" className="wl-row" onClick={() => setShares('picked')}>
                <span className="wl-mark">
                  <FaceId size={22} />
                </span>
                <span className="wl-name">
                  It isn’t here
                  <small>It shares this device’s passkey</small>
                </span>
                <ChevronRight size={20} />
              </button>
            </li>
          </>
        ) : (
          !isError && <Waits />
        )}
      </ul>
      <div className="wl-foot">
        <Wrong>{online ? isError && 'Couldn’t reach Stellar.' : OFFLINE}</Wrong>
        {isError && online && <Button onClick={again}>Try again</Button>}
        {list && list.length > 1 && (
          <TextButton onClick={() => setGone('rest')}>Keep only this passkey</TextButton>
        )}
      </div>
    </Page>
  )
}

/**
 * Apple and Google copy one passkey to all of someone's devices, so cutting off the lost one would cut off this one
 * too. This device moves to a passkey of its own first.
 */
function Shared({ back }: { back: string | (() => void) }) {
  const { wallet } = useAroundWallet()
  const saved = useSaved()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const { data, isError, isFetching, refetch } = useHealth(false)
  const [, go] = useLocation()
  const [fresh, setFresh] = useState<Fresh>()
  const [moved, setMoved] = useState(false)
  const before = useRef(saved.key)
  // Read after the move, so the new passkey is in it.
  const seen = moved && data?.keys.includes(saved.key) ? listed(data, saved) : undefined
  const stay = seen?.filter((k) => k.key !== before.current)

  if (moved)
    return (
      <Page title="Now cut off the old one" back="/protection/devices" mark={<Lock size={26} />}>
        <p className="wl-say">If someone can unlock the lost device, send your money first.</p>
        {stay ? <Stay list={stay} /> : !isError && <Waits />}
        <div className="wl-foot">
          <Wrong>{online ? (problem ?? (isError && 'Couldn’t reach Stellar.')) : OFFLINE}</Wrong>
          {!stay && online && !isFetching && (
            <TextButton onClick={() => void refetch()}>Look again</TextButton>
          )}
          <Button
            busy={!!busy}
            disabled={!online || !stay}
            onClick={() =>
              ask('change', () =>
                wallet.change({
                  kind: 'remove',
                  keys: [before.current],
                  keep: stay?.map((k) => k.key) ?? [],
                  was: 'passkey',
                }),
              )
            }
          >
            Cut it off {!busy && <FaceId size={20} />}
          </Button>
          <TextButton disabled={!!busy} onClick={() => go('/send')}>
            Send money first
          </TextButton>
        </div>
      </Page>
    )
  if (fresh)
    return (
      <Page
        title="Once more, to be sure"
        back={busy ? undefined : () => setFresh(undefined)}
        mark={<FaceId size={26} />}
      >
        <p className="wl-say">First the new passkey, then the one you use now.</p>
        <div className="wl-foot">
          <Wrong>{online ? problem : OFFLINE}</Wrong>
          <Slow busy={!!busy}>Keep this open.</Slow>
          <Button
            busy={!!busy}
            disabled={!online}
            onClick={() =>
              ask('change', async () => {
                await wallet.replace(fresh)
                setMoved(true)
                void refetch()
              })
            }
          >
            Check both {!busy && <FaceId size={20} />}
          </Button>
        </div>
      </Page>
    )
  return (
    <Page title="A new passkey first" back={back} mark={<FaceId size={26} />}>
      <p className="wl-say">
        Devices on one Apple or Google account share one passkey. Afterwards, cut off the old one.
      </p>
      <div className="wl-foot">
        <Wrong>{online ? problem : OFFLINE}</Wrong>
        <Button
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('new-key', async () => setFresh(await wallet.makeKey(saved.owner)))}
        >
          Make a new passkey {!busy && <FaceId size={20} />}
        </Button>
      </div>
    </Page>
  )
}

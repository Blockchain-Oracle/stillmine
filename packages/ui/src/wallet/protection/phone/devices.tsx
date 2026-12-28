/** Every key that opens this wallet: let another device in, or cut one off. */
import { t } from '@lingui/core/macro'
import { letters, pairingText } from '@stillmine/core/change'
import { TIME } from '@stillmine/core/config'
import type { Fresh, NewDevice } from '@stillmine/core/wallet'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useAround } from '../../../data.tsx'
import { FaceId } from '../../../icons.tsx'
import { Button, Spinner } from '../../../parts.tsx'
import { useAroundWallet, useHealth, useSaved } from '../../bindings.tsx'
import { Code } from '../../code.tsx'
import { thisDevice } from '../../device.ts'
import { Title, useBack, useOpen, useWhileHere } from '../../frame.tsx'
import { linkFor } from '../../link.ts'
import { usePasskey } from '../../outside.tsx'
import { CopyButton, offline, SeeRest, Slow, TextButton, Wrong } from '../../pieces.tsx'
import { useWhole } from '../../whole.ts'
import { changed, type Listed, listed, namesOf, others, useKeys } from '../keys.ts'
import { Own } from '../own.tsx'
import { Keys, Staying, Waits } from './keys.tsx'

export function DevicesPage() {
  const { online } = useAround()
  const open = useOpen()
  const back = useBack('/protection')
  const keys = useKeys()
  const { all, isError, again } = keys
  const [gone, setGone] = useState<string>()

  if (gone && all?.some((k) => k.key === gone))
    return <Remove {...keys} all={all} one={gone} back={() => setGone(undefined)} />
  return (
    <Own step="devices" onBack={back}>
      <Title className="sc-title">{t`Devices`}</Title>
      {all && all.length > 1 && <p className="sc-say">{t`Each of these opens this wallet.`}</p>}
      <Wrong>{online ? isError && t`Couldn’t reach Stellar.` : offline()}</Wrong>
      <ul className="sc-list" aria-busy={!all && !isError}>
        {all ? (
          <Keys
            list={all}
            act={(k) =>
              k.is === 'here'
                ? undefined
                : () => (k.is === 'words' ? open('/protection/words') : setGone(k.key))
            }
          />
        ) : (
          !isError && <Waits />
        )}
      </ul>
      <div className="sc-foot">
        {isError && online ? (
          <Button onClick={again}>{t`Try again`}</Button>
        ) : (
          <Button disabled={!online} onClick={() => open('/protection/add')}>
            {t`Add a device`}
          </Button>
        )}
        <TextButton onClick={() => open('/protection/lost')}>{t`I lost a device`}</TextButton>
      </div>
    </Own>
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
  changed,
  back,
}: {
  all: Listed[]
  one?: string
  sure: boolean
  isError: boolean
  again: () => void
  changed: () => Promise<string | undefined>
  back: () => void
}) {
  const { wallet } = useAroundWallet()
  const { busy, problem, ask, say: tell } = usePasskey()
  const here = useWhileHere()
  const [too, setToo] = useState<string[]>([])
  const gone = one ? all.filter((k) => k.key === one || too.includes(k.key)) : others(all)
  const stay = all.filter((k) => !gone.includes(k))
  const [first, ...more] = gone
  const [title, say] = asking(all, gone, !one)
  const cut = () =>
    ask('change', async () => {
      // When everything goes, a new one goes too. Asking again each time would let a thief hold them up.
      const no = one && (await changed())
      if (no) return tell(no)
      await wallet.change(
        {
          kind: 'remove',
          keys: gone.map((k) => k.key),
          keep: stay.map((k) => k.key),
          ...(!one && { rest: true }),
          ...(!more.length && first?.is === 'old' && { was: 'passkey' }),
        },
        here(),
      )
    })
  return (
    <Own step="cut" onBack={busy ? undefined : back}>
      <Title className="sc-title">{title}</Title>
      <p className="sc-say">{say}</p>
      <Staying list={stay} onCut={(k) => setToo((all) => [...all, k])} />
      <Cut
        {...{ isError, again, problem, cut }}
        ready={sure}
        busy={!!busy}
        parts={namesOf(stay)}
        does={more.length ? t`Cut them off` : t`Cut it off`}
      />
    </Own>
  )
}

/** What cutting these off means, in one question and one line. `rest`: everything but this device and the words. */
function asking(all: Listed[], gone: Listed[], rest: boolean): [string, string] {
  const [first, ...more] = gone
  const odd = gone.some((k) => k.is === 'other')
  const words = all.some((k) => k.is === 'words')
  // One that nobody named can be newer words, also when this device knows some.
  if (rest)
    return [
      t`Keep only this passkey?`,
      odd
        ? t`Everything else stops, maybe your backup words too. If someone can unlock a device, send your money first.`
        : words
          ? t`Your backup words stay too. If someone can unlock a device, send your money first.`
          : t`Everything else stops. If someone can unlock a device, send your money first.`,
    ]
  if (more.length)
    return [
      more.length > 1 ? t`Cut off these ${gone.length}?` : t`Cut off both?`,
      t`If someone can unlock one, send your money first.`,
    ]
  if (odd)
    return [
      t`Cut off this key?`,
      t`It could be your backup words. If someone else has it, send your money first.`,
    ]
  return [
    first?.is === 'old'
      ? t`Cut off the old passkey?`
      : first?.kind
        ? t`Cut off ${first.name}?`
        : t`Cut off that device?`,
    t`If someone can unlock it, send your money first.`,
  ]
}

/**
 * The end of a page that cuts something off. The button comes once all of what stays was in sight, and works once that
 * was read from Stellar.
 */
function Cut({
  ready,
  busy,
  isError,
  again,
  problem,
  parts,
  does,
  cut,
}: {
  ready: boolean
  busy: boolean
  isError: boolean
  again: () => void
  problem?: string | undefined
  /** What stays, so a new one has to be in sight too. */
  parts: string
  does: string
  cut: () => void
}) {
  const { online } = useAround()
  const open = useOpen()
  const { end, seen, down } = useWhole(parts)
  return (
    <>
      <span ref={end} />
      <div className="sc-foot">
        <Wrong>{online ? (problem ?? (isError && t`Couldn’t reach Stellar.`)) : offline()}</Wrong>
        {isError && online ? (
          <Button onClick={again}>{t`Try again`}</Button>
        ) : ready && !seen ? (
          <SeeRest onClick={down} />
        ) : (
          <Button busy={busy || (online && !ready)} disabled={!online || !ready} onClick={cut}>
            {!busy && ready && <FaceId size={22} />} {does}
          </Button>
        )}
        <TextButton disabled={busy} onClick={() => open('/send')}>{t`Send money first`}</TextButton>
      </div>
    </>
  )
}

/** The link never goes through us. The new device's code does, with a mark only that link can make. */
export function AddPage() {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const { refetch } = useHealth(false)
  const here = useWhileHere()
  const back = useBack('/protection/devices')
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
      <Own step="in">
        <Title className="sc-title">{t`It’s in`}</Title>
        <p className="sc-say" role="status">{t`That device opens this wallet with its own passkey.`}</p>
        <div className="sc-foot">
          <Button onClick={back}>{t`Done`}</Button>
        </div>
      </Own>
    )
  if (came)
    return (
      <Own step="same" onBack={busy ? undefined : back}>
        <Title className="sc-title">{t`Same code on both?`}</Title>
        <p className="wl-same-code">{came.letters}</p>
        <p className="sc-say">{t`If they differ, someone else is trying to get in.`}</p>
        <div className="sc-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          <Slow busy={!!busy}>{t`Keep this open.`}</Slow>
          <Button
            busy={!!busy}
            disabled={!online}
            onClick={() =>
              ask('change', async () => {
                await wallet.letIn(came.code, here())
                setDone(true)
                void refetch()
              })
            }
          >
            {!busy && <FaceId size={22} />} {busy ? t`Letting it in` : t`Yes, let it in`}
          </Button>
          <TextButton disabled={!!busy} onClick={back}>{t`They differ`}</TextButton>
        </div>
      </Own>
    )
  if (over)
    return (
      <Own step="over" onBack={back}>
        <Title className="sc-title">{t`That code ran out`}</Title>
        <p className="sc-say">{t`Each one works for 15 minutes.`}</p>
        <div className="sc-foot">
          <Button
            onClick={() => {
              setOver(false)
              setLink(undefined)
              setTurn((n) => n + 1)
            }}
          >
            {t`Make a new one`}
          </Button>
        </div>
      </Own>
    )
  return (
    <Own step="scan" onBack={back}>
      <Title className="sc-title">{t`Scan with the new device`}</Title>
      <p className="sc-say">{t`Use its camera. Works for 15 minutes.`}</p>
      {link ? <Code text={link} name={t`Code for the new device`} /> : <div className="wl-code ghost" />}
      <div role="status" className="sc-say flex items-center justify-center gap-2">
        <Spinner /> {away && online ? t`Our server is away. Trying again` : t`Waiting for it`}
      </div>
      <div className="sc-foot">
        <Wrong>{!online && offline()}</Wrong>
        <CopyButton text={link ?? ''} link />
      </div>
    </Own>
  )
}

/** Which one it was decides what to do, so that comes first. */
export function LostPage() {
  const { online } = useAround()
  const back = useBack('/protection/devices')
  const keys = useKeys()
  const { all, sure, isError, again } = keys
  /** `rest`: everything but this device and the words. */
  const [gone, setGone] = useState<string>()
  const [shares, setShares] = useState<'only' | 'picked'>()
  const list = all && others(all)

  // Kept, because moving to a new passkey adds a line to the list, and the page must not change under them.
  if (!shares && sure && !list?.length) setShares('only')
  if (shares) return <Shared back={shares === 'picked' ? () => setShares(undefined) : back} />
  if (all && gone && (gone === 'rest' || all.some((k) => k.key === gone)))
    return (
      <Remove {...keys} all={all} {...(gone !== 'rest' && { one: gone })} back={() => setGone(undefined)} />
    )
  return (
    <Own step="lost" onBack={back}>
      <Title className="sc-title">{t`Which one is lost?`}</Title>
      <Wrong>{online ? isError && t`Couldn’t reach Stellar.` : offline()}</Wrong>
      <ul className="sc-list" aria-busy={!list && !isError}>
        {list ? (
          <>
            <Keys list={list} act={(k) => () => setGone(k.key)} />
            <li>
              <button type="button" className="sc-row" onClick={() => setShares('picked')}>
                <span className="sc-mark">
                  <FaceId size={22} />
                </span>
                <span className="sc-what">
                  <b>{t`It isn’t here`}</b>
                  <small>{t`It shares this device’s passkey`}</small>
                </span>
              </button>
            </li>
          </>
        ) : (
          !isError && <Waits />
        )}
      </ul>
      <div className="sc-foot">
        {isError && online && <Button onClick={again}>{t`Try again`}</Button>}
        {list && list.length > 1 && (
          <TextButton onClick={() => setGone('rest')}>{t`Keep only this passkey`}</TextButton>
        )}
      </div>
    </Own>
  )
}

/**
 * Apple and Google copy one passkey to all of someone's devices, so cutting off the lost one would cut off this one
 * too. This device moves to a passkey of its own first.
 */
function Shared({ back }: { back: () => void }) {
  const { wallet } = useAroundWallet()
  const saved = useSaved()
  const { online } = useAround()
  const { busy, problem, ask, say } = usePasskey()
  const here = useWhileHere()
  const home = useBack('/protection/devices')
  const [fresh, setFresh] = useState<Fresh>()
  const [moved, setMoved] = useState(false)
  const { data, isError, isFetching, refetch } = useHealth(moved)
  /** Keys nobody knows. Whoever has the lost device may have added one of their own. */
  const [too, setToo] = useState<string[]>([])
  const before = useRef(saved.key)
  // Read after the move, so the new passkey is in it.
  const seen = moved && data?.keys.includes(saved.key) ? listed(data, saved) : undefined
  const gone = [before.current, ...too]
  const stay = seen?.filter((k) => !gone.includes(k.key))
  // Stellar's list can be a few blocks behind the passkey that was just added, so it's looked at until it shows.
  const behind = moved && !stay && !isFetching && !isError
  useEffect(() => {
    if (!behind) return
    const id = setTimeout(() => void refetch(), TIME.block)
    return () => clearTimeout(id)
  }, [behind, refetch])
  const foot = (button: ReactNode) => (
    <div className="sc-foot">
      <Wrong>{online ? problem : offline()}</Wrong>
      <Slow busy={busy === 'change'}>{t`Keep this open.`}</Slow>
      {button}
    </div>
  )

  if (moved)
    return (
      <Own step="moved" onBack={busy ? undefined : home}>
        <Title className="sc-title">{t`Now cut off the old one`}</Title>
        <p className="sc-say">{t`If someone can unlock the lost device, send your money first.`}</p>
        <Staying list={stay} onCut={(k) => setToo((all) => [...all, k])} />
        <Cut
          isError={isError}
          again={() => void refetch()}
          ready={!!stay && !isError}
          busy={!!busy}
          problem={problem}
          parts={namesOf(stay)}
          does={too.length ? t`Cut them off` : t`Cut it off`}
          cut={() =>
            ask('change', async () => {
              const no = await changed(refetch, data)
              if (no) return say(no)
              await wallet.change(
                {
                  kind: 'remove',
                  keys: gone,
                  keep: stay?.map((k) => k.key) ?? [],
                  ...(!too.length && { was: 'passkey' }),
                },
                here(),
              )
            })
          }
        />
      </Own>
    )
  if (fresh)
    return (
      <Own step="both" onBack={busy ? undefined : () => setFresh(undefined)}>
        <Title className="sc-title">{t`Check your new passkey`}</Title>
        <p className="sc-say">{t`First the new passkey, then the one you use now.`}</p>
        {foot(
          <Button
            busy={!!busy}
            disabled={!online}
            onClick={() =>
              ask('change', async () => {
                await wallet.replace(fresh, here())
                setMoved(true)
              })
            }
          >
            {!busy && <FaceId size={22} />} {t`Check both`}
          </Button>,
        )}
      </Own>
    )
  return (
    <Own step="new" onBack={back}>
      <Title className="sc-title">{t`A new passkey first`}</Title>
      <p className="sc-say">{t`The lost device shares this one’s passkey. Then you cut the old one off.`}</p>
      {foot(
        <Button
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('new-key', async () => setFresh(await wallet.makeKey(saved.owner)))}
        >
          {!busy && <FaceId size={22} />} {t`Make a new passkey`}
        </Button>,
      )}
    </Own>
  )
}

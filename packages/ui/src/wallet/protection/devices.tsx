/** Every key that opens this wallet: let another device in, or cut one off. */
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { letters, pairingText } from '@stillmine/core/change'
import type { Fresh, NewDevice } from '@stillmine/core/wallet'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../../data.tsx'
import { ChevronRight, FaceId } from '../../icons.tsx'
import { Button, Spinner } from '../../parts.tsx'
import { useAroundWallet, useHealth, useSaved } from '../bindings.tsx'
import { Code } from '../code.tsx'
import { thisDevice } from '../device.ts'
import { Page } from '../frame.tsx'
import { linkFor } from '../link.ts'
import { usePasskey } from '../outside.tsx'
import { CopyButton, offline, SeeRest, Slow, TextButton, Wrong } from '../pieces.tsx'
import { Device, Rest } from '../rest.tsx'
import { useWhole } from '../whole.ts'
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
    <Page title={t`Devices`} back="/protection">
      {all && all.length > 1 && !(isError || !online) && (
        <p className="wl-say">
          <Trans>Each of these opens this wallet.</Trans>
        </p>
      )}
      <Wrong>{online ? isError && t`Couldn’t reach Stellar.` : offline()}</Wrong>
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
        {isError && online ? (
          <Button onClick={again}>{t`Try again`}</Button>
        ) : (
          <Button disabled={!online} onClick={() => go('/protection/add')}>
            {t`Add a device`}
          </Button>
        )}
        <TextButton onClick={() => go('/protection/lost')}>{t`I lost a device`}</TextButton>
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
        t`Keep only this passkey?`,
        words
          ? t`Your backup words stay too. If someone can unlock a device, send your money first.`
          : odd
            ? t`Everything else stops, maybe your backup words too. If someone can unlock a device, send your money first.`
            : t`Everything else stops. If someone can unlock a device, send your money first.`,
      ]
    : more.length
      ? [
          more.length > 1 ? t`Cut off these ${gone.length}?` : t`Cut off both?`,
          t`If someone can unlock one, send your money first.`,
        ]
      : odd
        ? [
            t`Cut off this key?`,
            words
              ? t`It could be a lost device. If someone else has it, send your money first.`
              : t`It could be your backup words. If someone else has it, send your money first.`,
          ]
        : [
            first?.is === 'old'
              ? t`Cut off the old passkey?`
              : first?.kind
                ? t`Cut off ${first.name}?`
                : t`Cut off that device?`,
            t`If someone can unlock it, send your money first.`,
          ]
  const whole = useWhole(stay.length)
  return (
    <Page
      title={title}
      back={back}
      rest={
        <Rest asks>
          <Device kind={first?.kind ?? 'phone'} />
        </Rest>
      }
    >
      <p className="wl-say">{say}</p>
      <Stay list={stay} onCut={(k) => setToo((all) => [...all, k])} />
      <span ref={whole.end} />
      <div className="wl-foot">
        <Wrong>{online ? (problem ?? (isError && t`Couldn’t reach Stellar.`)) : offline()}</Wrong>
        {isError && online ? (
          <Button onClick={again}>{t`Try again`}</Button>
        ) : !whole.seen ? (
          <SeeRest onClick={whole.down} />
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
            {more.length ? t`Cut them off` : t`Cut it off`} {!busy && sure && <FaceId size={20} />}
          </Button>
        )}
        <TextButton disabled={!!busy} onClick={() => go('/send')}>
          {t`Send money first`}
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
      <Page
        title={t`It’s in`}
        rest={
          <Rest>
            <Device done />
          </Rest>
        }
      >
        <p className="wl-say">
          <Trans>That device opens this wallet with its own passkey.</Trans>
        </p>
        <div className="wl-foot">
          <Button onClick={() => go('/protection/devices')}>{t`Done`}</Button>
        </div>
      </Page>
    )
  if (came)
    return (
      <Page title={t`Same code on both?`} back="/protection/devices">
        <p className="wl-same-code">{came.letters}</p>
        <p className="wl-say">
          <Trans>If they differ, someone else is trying to get in.</Trans>
        </p>
        <div className="wl-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          <Slow busy={!!busy}>{t`Keep this open.`}</Slow>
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
            {busy ? t`Letting it in` : t`Yes, let it in`} {!busy && <FaceId size={20} />}
          </Button>
          <TextButton disabled={!!busy} onClick={() => go('/protection/devices')}>
            {t`They differ`}
          </TextButton>
        </div>
      </Page>
    )
  if (over)
    return (
      <Page
        title={t`That code ran out`}
        back="/protection/devices"
        rest={
          <Rest asks>
            <Device />
          </Rest>
        }
      >
        <p className="wl-say">
          <Trans>Each one works for 15 minutes.</Trans>
        </p>
        <div className="wl-foot">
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
      </Page>
    )
  return (
    <Page title={t`Scan with the new device`} back="/protection/devices">
      <p className="wl-say">
        <Trans>Use its camera. Works for 15 minutes.</Trans>
      </p>
      {link ? <Code text={link} name={t`Code for the new device`} /> : <div className="wl-code" />}
      <p role="status" className="flex items-center justify-center gap-2 text-soft">
        <Spinner /> {away && online ? t`Our server is away. Trying again` : t`Waiting for it`}
      </p>
      <div className="wl-foot">
        <Wrong>{!online && offline()}</Wrong>
        <CopyButton text={link ?? ''} link />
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
    <Page title={t`Which one is lost?`} back="/protection/devices">
      <Wrong>{online ? isError && t`Couldn’t reach Stellar.` : offline()}</Wrong>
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
                  <Trans>It isn’t here</Trans>
                  <small>
                    <Trans>It shares this device’s passkey</Trans>
                  </small>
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
        {isError && online && <Button onClick={again}>{t`Try again`}</Button>}
        {list && list.length > 1 && (
          <TextButton onClick={() => setGone('rest')}>{t`Keep only this passkey`}</TextButton>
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
  const whole = useWhole(stay?.length)

  if (moved)
    return (
      <Page
        title={t`Now cut off the old one`}
        back="/protection/devices"
        rest={
          <Rest asks>
            <Device />
          </Rest>
        }
      >
        <p className="wl-say">
          <Trans>If someone can unlock the lost device, send your money first.</Trans>
        </p>
        {stay ? <Stay list={stay} /> : !isError && <Waits />}
        <span ref={whole.end} />
        <div className="wl-foot">
          <Wrong>{online ? (problem ?? (isError && t`Couldn’t reach Stellar.`)) : offline()}</Wrong>
          {!stay && online && !isFetching && (
            <TextButton onClick={() => void refetch()}>{t`Look again`}</TextButton>
          )}
          {stay && !whole.seen ? (
            <SeeRest onClick={whole.down} />
          ) : (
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
              {t`Cut it off`} {!busy && <FaceId size={20} />}
            </Button>
          )}
          <TextButton disabled={!!busy} onClick={() => go('/send')}>
            {t`Send money first`}
          </TextButton>
        </div>
      </Page>
    )
  if (fresh)
    return (
      <Page
        title={t`Check your new passkey`}
        back={busy ? undefined : () => setFresh(undefined)}
        rest={
          <Rest>
            <Device />
          </Rest>
        }
      >
        <p className="wl-say">
          <Trans>First the new passkey, then the one you use now.</Trans>
        </p>
        <div className="wl-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          <Slow busy={!!busy}>{t`Keep this open.`}</Slow>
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
            {t`Check both`} {!busy && <FaceId size={20} />}
          </Button>
        </div>
      </Page>
    )
  return (
    <Page
      title={t`A new passkey first`}
      back={back}
      rest={
        <Rest>
          <Device />
        </Rest>
      }
    >
      <p className="wl-say">
        <Trans>The lost device shares this one’s passkey. Then you cut the old one off.</Trans>
      </p>
      <div className="wl-foot">
        <Wrong>{online ? problem : offline()}</Wrong>
        <Button
          busy={!!busy}
          disabled={!online}
          onClick={() => ask('new-key', async () => setFresh(await wallet.makeKey(saved.owner)))}
        >
          {t`Make a new passkey`} {!busy && <FaceId size={20} />}
        </Button>
      </div>
    </Page>
  )
}

/**
 * Money sent by link, for as long as it's waiting and after. It's the same banknote with an empty frame: the link's code
 * stands in it until somebody takes the money, and then their face does. What became of it is read from Stellar. The
 * link itself is never kept: the passkey makes it again.
 */
import { t } from '@lingui/core/macro'
import { atMinute, TIME } from '@stillmine/core/config'
import type { Action } from '@stillmine/core/flow'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { toUnits } from '@stillmine/core/money'
import { toTake } from '@stillmine/core/people/make-link'
import type { Row } from '@stillmine/core/read/rows'
import { ltr } from '@stillmine/core/say'
import { passkeyProblem, short } from '@stillmine/core/words'
import { useQueryClient } from '@tanstack/react-query'
import { type CSSProperties, useState } from 'react'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useCalled, useHome, useNow, useSaved, useWaited } from '../bindings.tsx'
import { Code } from '../code.tsx'
import { useWhileHere } from '../frame.tsx'
import { site } from '../link.ts'
import { exact, fullDate } from '../pieces.tsx'
import { OnRecord, offline, TextButton } from '../pieces-more.tsx'
import { Give } from '../receive.tsx'
import { Foot, Line, Lines } from '../swap/deal.tsx'
import { Note } from '../swap/note.tsx'
import { Ends } from './ends.tsx'
import { Portrait } from './portrait.tsx'

interface Sent {
  address: string
  /** What its key is made from. */
  number?: string
  coin: { id: string; code: string }
  units: bigint
  /** When it was sent, and when it goes back. */
  at: number
  until: number
  hash?: string
}

/** Made a moment ago. The history doesn't know it yet, or only just. */
export function JustMade({ of: a, onClose }: { of: Action; onClose: () => void }) {
  const { data: home } = useHome()
  const { link } = a.job
  if (!link || a.what.kind !== 'send') return null
  const row = home?.history?.rows.find((r) => r.link?.address === link.helper)
  const sent = {
    ...{ address: link.helper, number: a.id, coin: a.what.coin, units: BigInt(a.what.amount) },
    ...{ at: a.at, until: atMinute(link.until), ...(a.end?.hash && { hash: a.end.hash }) },
  }
  return <ByLink of={sent} known={a.emptied} {...{ onClose }} {...(row && { row })} />
}

/** Opened from a list. */
export const FromHistory = ({ of: r, onClose }: { of: Row; onClose: () => void }) =>
  r.link && r.coin ? (
    <ByLink
      row={r}
      onClose={onClose}
      of={{
        ...{ address: r.link.address, coin: r.coin, units: toUnits(r.amount ?? '0') },
        ...{ at: r.at, until: r.link.until, hash: r.hash, ...(r.link.number && { number: r.link.number }) },
      }}
    />
  ) : null

/** `known`: what this device already did, or found out, about it. */
function ByLink({
  of: s,
  row,
  known,
  onClose,
}: {
  of: Sent
  row?: Row
  known?: Action['emptied']
  onClose: () => void
}) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const called = useCalled()
  const now = useNow(10_000)
  const here = useWhileHere()
  const { address, number, coin, units } = s
  const [key, setKey] = useState(() => (number ? wallet.linkKey(number) : undefined))
  const [busy, setBusy] = useState<'show' | 'cancel'>()
  const [problem, setProblem] = useState<string>()
  const [elsewhere, setElsewhere] = useState(!number)
  /** What cancelling found out. The history says the same a few seconds later, with when and who. */
  const [found, setFound] = useState<Action['emptied']>()
  const read = row?.link
  const is = read && read.state !== 'open' ? read.state : (found ?? known ?? 'open')
  const open = is === 'open'

  const ask = async (which: 'show' | 'cancel', what: (id: string, page: AbortSignal) => Promise<void>) => {
    if (!number) return
    const page = here()
    setBusy(which)
    setProblem(undefined)
    try {
      await what(number, page)
    } catch (e) {
      setProblem(
        e instanceof PasskeyError
          ? passkeyProblem(e.problem, 'change')
          : t`Couldn’t reach Stellar. Try again.`,
      )
    }
    setBusy(undefined)
  }
  const show = () =>
    ask('show', async (id, page) => {
      const made = await wallet.makeLink({ address, number: id }, page)
      if (made) setKey(made)
      else setElsewhere(true)
    })
  const cancel = () =>
    ask('cancel', async (id, page) => {
      const end = await wallet.takeBack({ address, number: id, coin: coin.id, units }, page)
      void cache.invalidateQueries({ queryKey: [network, owner, 'home'] })
      if (end === 'elsewhere') setElsewhere(true)
      else if (end === 'still-there')
        setProblem(t`That didn’t work, and the money is still there. Try again.`)
      else setFound(end === 'home' ? 'back' : end)
    })

  const late = now > s.until
  const slow = useWaited(TIME.slow, busy === 'cancel')
  const amount = ltr(`${exact(units)}\u00a0${coin.code}`)
  const who = is === 'taken' && read?.state === 'taken' ? row?.who : undefined
  const over = read?.over
  const text = key && open && !late ? toTake(site, { network, key }) : undefined

  const [title, say] = !open
    ? is === 'taken'
      ? [found ? t`Somebody took it first` : who ? t`${called(who)} took it` : t`Taken`]
      : is === 'gone'
        ? [t`It isn’t there any more`, t`Somebody took it, or it came back. Activity says which in a moment.`]
        : [
            found === 'back' || (over ? over < s.until : !late)
              ? t`You cancelled it`
              : t`Nobody took it in time`,
            t`It’s back in your wallet, and the link doesn’t work any more.`,
          ]
    : late
      ? [t`Nobody took it in time`, t`It comes back by itself in a few minutes.`]
      : key
        ? [t`Send them this link`, t`Whoever opens it first can take the money.`]
        : elsewhere
          ? [t`It’s still waiting`, t`Another device sent this. Show the link, or cancel it, from there.`]
          : [t`It’s still waiting`, t`Your passkey can show the link again.`]

  return (
    <div className="ck lk">
      <div className="py-bill">
        <Note place="stellar" owner={owner}>
          <div className="py-who">
            <Portrait
              size={text ? 148 : 96}
              by={address}
              of={who}
              name={who && called(who) !== short(who) ? called(who) : undefined}
            >
              {text && (
                <span className="lk-code">
                  <Code text={text} name={t`The link, as a code`} />
                </span>
              )}
            </Portrait>
          </div>
          <p className="lk-sum" style={{ '--n': amount.length } as CSSProperties}>
            {amount}
          </p>
        </Note>
      </div>
      <p className="go-says" role="status">
        <b>{title}</b>
        {(slow || say) && <span>{slow ? t`Taking longer than usual. You can close this.` : say}</span>}
      </p>
      <Lines>
        {open && (
          <Line name={late ? t`Time ran out` : t`Goes back`}>
            {fullDate(s.until)}
            {!late && <small>{t`If nobody takes it`}</small>}
          </Line>
        )}
        {over && <Line name={is === 'taken' ? t`Taken` : t`Came back`}>{fullDate(over)}</Line>}
        {who && (
          <Line name={t`Taken by`}>
            <Ends of={who} />
          </Line>
        )}
        {(!open || !key) && <Line name={t`Sent`}>{fullDate(s.at)}</Line>}
      </Lines>
      <Foot wrong={open && (online ? problem : !elsewhere && offline())}>
        {open && !elsewhere ? (
          late ? (
            <Button busy={busy === 'cancel'} disabled={!!busy || !online} onClick={() => void cancel()}>
              {t`Bring it back now`} {busy !== 'cancel' && <FaceId size={20} />}
            </Button>
          ) : (
            <>
              {text ? (
                <Give text={text} link />
              ) : (
                <Button busy={busy === 'show'} disabled={!!busy} onClick={() => void show()}>
                  {t`Show the link`} {busy !== 'show' && <FaceId size={20} />}
                </Button>
              )}
              <TextButton busy={busy === 'cancel'} disabled={!!busy || !online} onClick={() => void cancel()}>
                {t`Cancel it`}
              </TextButton>
            </>
          )
        ) : (
          <>
            <Button onClick={onClose}>{t`Done`}</Button>
            {!open && s.hash && <OnRecord network={network} hash={s.hash} />}
          </>
        )}
      </Foot>
    </div>
  )
}

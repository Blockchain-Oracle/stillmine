/**
 * Money sent by link, for as long as it's waiting and after. The same page straight after making it and, any time later,
 * from Activity. What became of it is read from Stellar. The link itself is never kept: the passkey makes it again.
 */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { atMinute, TIME } from '@stillmine/core/config'
import type { Action } from '@stillmine/core/flow'
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { toUnits } from '@stillmine/core/money'
import { toTake } from '@stillmine/core/people/links'
import type { Row } from '@stillmine/core/read/rows'
import { ltr } from '@stillmine/core/say'
import { passkeyProblem } from '@stillmine/core/words'
import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useAround } from '../../data.tsx'
import { Check, FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useCalled, useHome, useNow, useSaved, useWaited } from '../bindings.tsx'
import { Coins, Cross } from '../drawn.tsx'
import { Title, useBack, useWhileHere } from '../frame.tsx'
import { site } from '../link.ts'
import { exact, Fact, Facts, fullDate, offline, recordOf, TextButton, Wrong } from '../pieces.tsx'
import { useStands } from '../protection/own.tsx'
import { Give } from '../receive.tsx'
import { Scene } from '../scene.tsx'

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
export function JustMade({ of: a }: { of: Action }) {
  const { data: home } = useHome()
  const { link } = a.job
  if (!link || a.what.kind !== 'send') return null
  const row = home?.history?.rows.find((r) => r.link?.address === link.helper)
  const sent = {
    ...{ address: link.helper, number: a.id, coin: a.what.coin, units: BigInt(a.what.amount) },
    ...{ at: a.at, until: atMinute(link.until), ...(a.end?.hash && { hash: a.end.hash }) },
  }
  return <ByLink of={sent} row={row} known={a.emptied} />
}

/** Opened from Activity. */
export const FromHistory = ({ of: r }: { of: Row }) =>
  r.link &&
  r.coin && (
    <ByLink
      row={r}
      of={{
        ...{ address: r.link.address, coin: r.coin, units: toUnits(r.amount ?? '0') },
        ...{ at: r.at, until: r.link.until, hash: r.hash, ...(r.link.number && { number: r.link.number }) },
      }}
    />
  )

/** `known`: what this device already did, or found out, about it. */
function ByLink({ of: s, row, known }: { of: Sent; row?: Row; known?: Action['emptied'] }) {
  const { wallet } = useAroundWallet()
  const { network, owner } = useSaved()
  const { online } = useAround()
  const cache = useQueryClient()
  const called = useCalled()
  const stands = useStands()
  const now = useNow(10_000)
  const close = useBack('/activity')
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
  const chip =
    is === 'taken'
      ? t`Taken`
      : is === 'back'
        ? t`Back in your wallet`
        : is === 'gone'
          ? undefined
          : late
            ? t`On its way back`
            : t`Not taken yet`
  const amount = ltr(`${exact(units)}\u00a0${coin.code}`)

  return (
    <Scene
      // While it waits there, this wallet's guard isn't what keeps it.
      state={is === 'open' || is === 'gone' ? undefined : stands}
      above={t`By link`}
      held={<Coins amount={exact(units)} code={coin.code} />}
      says=""
      chip={
        chip && (
          <Cross of={chip}>
            <span className="sc-chip">
              {is !== 'open' && <Check size={18} />}
              {chip}
            </span>
          </Cross>
        )
      }
      step={is === 'open' ? (key ? 'link' : 'waits') : is}
      // Cancelling goes on without this page, and a passkey that's being asked for is called off.
      onBack={close}
    >
      {is === 'open' ? waiting() : over()}
    </Scene>
  )

  function waiting() {
    const can = !elsewhere
    const [title, say] = late
      ? [t`Nobody took it in time`, t`It comes back by itself in a few minutes.`]
      : key
        ? [t`Send them this link`, t`Whoever opens it first can take the money.`]
        : elsewhere
          ? [t`It’s still waiting`, t`Another device sent this. Show the link, or cancel it, from there.`]
          : [t`It’s still waiting`, t`Your passkey can show the link again.`]
    return (
      <>
        <Title className="sc-title">{title}</Title>
        <p className="sc-say" role="status">
          {slow ? t`Taking longer than usual. You can close this.` : say}
        </p>
        <Facts>
          {late ? (
            <Fact name={t`Time ran out`}>{fullDate(s.until)}</Fact>
          ) : (
            <Fact name={t`Goes back`}>
              {fullDate(s.until)}
              <small>
                <Trans>If nobody takes it</Trans>
              </small>
            </Fact>
          )}
          {!key && <Fact name={t`Sent`}>{fullDate(s.at)}</Fact>}
        </Facts>
        <div className="sc-foot">
          <Wrong>{online ? problem : can && offline()}</Wrong>
          {can && !late && (
            <>
              {key ? (
                <Give text={toTake(site, { network, key })} link />
              ) : (
                <Button busy={busy === 'show'} disabled={!!busy} onClick={() => void show()}>
                  {t`Show the link`} {busy !== 'show' && <FaceId size={20} />}
                </Button>
              )}
              <TextButton busy={busy === 'cancel'} disabled={!!busy || !online} onClick={() => void cancel()}>
                {t`Cancel it`}
              </TextButton>
            </>
          )}
          {can && late && (
            <Button busy={busy === 'cancel'} disabled={!!busy || !online} onClick={() => void cancel()}>
              {t`Bring it back now`} {busy !== 'cancel' && <FaceId size={20} />}
            </Button>
          )}
        </div>
      </>
    )
  }

  function over() {
    const who = is === 'taken' && read?.state === 'taken' ? row?.who : undefined
    const when = read?.over
    let title: ReactNode
    if (is === 'taken')
      title = found ? (
        <Title className="sc-title">{t`Somebody took it first`}</Title>
      ) : (
        <Title className="sr-only">{t`${amount} was taken`}</Title>
      )
    else if (is === 'gone') title = <Title className="sc-title">{t`It isn’t there any more`}</Title>
    else
      title = (
        <Title className="sc-title">
          {found === 'back' || (when ? when < s.until : !late)
            ? t`You cancelled it`
            : t`Nobody took it in time`}
        </Title>
      )
    return (
      <>
        {title}
        {is !== 'taken' && (
          <p className="sc-say">
            {is === 'back'
              ? t`The link doesn’t work any more.`
              : t`Somebody took it, or it came back. Activity says which in a moment.`}
          </p>
        )}
        <Facts>
          {when && <Fact name={is === 'taken' ? t`Taken` : t`Came back`}>{fullDate(when)}</Fact>}
          <Fact name={t`Sent`}>{fullDate(s.at)}</Fact>
          <Fact name={t`Fee`}>{t`None`}</Fact>
          {who && (
            <Fact name={t`Taken by`} whole={who} copies>
              {called(who)}
            </Fact>
          )}
        </Facts>
        <div className="sc-foot">
          <Button onClick={close}>{t`Done`}</Button>
          {s.hash && (
            <a
              href={recordOf(network, s.hash)}
              target="_blank"
              rel="noreferrer"
              className="wl-text grid place-items-center"
            >
              <Trans>See the public record</Trans>
            </a>
          )}
        </div>
      </>
    )
  }
}

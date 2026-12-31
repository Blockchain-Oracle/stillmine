/** One thing that happened, as the paper that proves it: the amount, who, when, and a record anyone can check. */
import { t } from '@lingui/core/macro'
import { written } from '@stillmine/core/across/address'
import { isThere } from '@stillmine/core/across/circle'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { isTiny } from '@stillmine/core/read/activity'
import { cameIn } from '@stillmine/core/read/arrivals'
import { worthOn } from '@stillmine/core/read/query'
import type { Row } from '@stillmine/core/read/rows'
import { ltr } from '@stillmine/core/say'
import { placeName, short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { type ReactNode, Suspense } from 'react'
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround, useOnline } from '../../data.tsx'
import { AlertCircle, ArrowUp } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { RecordThere } from '../across/records.tsx'
import { useAroundWallet, useCalled, useHome, useKnown, useMoney, useSaved, useWallet } from '../bindings.tsx'
import { useBringBack } from '../bringback.ts'
import { withMemo, writeWho } from '../draft.ts'
import { namesOf } from '../earn/names.ts'
import { useOpen } from '../frame.tsx'
import { useHistory } from '../history.ts'
import { later } from '../later.tsx'
import { perpAt } from '../perps/at.ts'
import { useWhichOf, type Which } from '../perps/mine.ts'
import { titleOf } from '../perps/words.ts'
import { exact, fullDate, itemName } from '../pieces.tsx'
import { memoSaid, OnRecord, offline, TextButton, Thumb, unasked } from '../pieces-more.tsx'
import { roundAt } from '../rounds/at.ts'
import { kindOf, markOf, named, onRound, roundOf, runsAt, TRADED } from '../rows.tsx'
import type { Shown } from '../sheet.tsx'
import { Foot } from '../swap/deal.tsx'
import { writeSwap } from '../swap/draft.ts'
import { Coin } from '../swap/note.tsx'
import { costs } from '../swap/says.ts'
import { Ends } from './ends.tsx'
import { FromHistory } from './link.tsx'
import { Paper, Said } from './paper.tsx'
import { Portrait } from './portrait.tsx'
import { ShareReceipt } from './share.tsx'

const Slip = later(() => import('../perps/slip.tsx').then((m) => m.Slip))

const HOUR = 3_600_000

/** Our live line's own row gets another id once Stellar's history has it. One transaction can pay the same to two. */
const isSame = (a: Row, b: Row) =>
  a.hash === b.hash &&
  kindOf(a) === kindOf(b) &&
  a.who === b.who &&
  a.coin?.id === b.coin?.id &&
  a.amount === b.amount

/**
 * The row comes along from the list. As soon as the history has it, that one counts: it knows how it stands now. `lost`:
 * opened by its address alone, or no longer what it was.
 */
export function useReceipt(
  id: string | undefined,
  onClose: () => void,
): { shown?: Shown | undefined; lost?: boolean } {
  const { id: mine } = useSaved()
  const { pages } = useHistory()
  const q = useHome()
  const online = useOnline()
  const state = useHistoryState() as { row?: Row; of?: string } | null
  const kept = id && state?.of === mine ? state.row : undefined
  const rows = pages?.rows
  // What was still open when it was pressed has moved on since, and only the history knows where to.
  const still = kept && (!rows || (!kept.halfway && !kept.unsure)) ? kept : undefined
  const row = id
    ? (rows?.find((r) => r.id === id) ?? (kept && rows?.find((r) => isSame(r, kept))) ?? still)
    : undefined
  const known = useKnown(rows)
  const { which, waits } = useWhichOf(row)
  const prices = q.data?.prices
  if (!id) return {}
  // It has a life of its own, with a card that follows it.
  if (row?.link && !cameIn(row))
    return {
      shown: {
        name: t`By link`,
        view: 'link',
        children: <FromHistory key={id} of={row} onClose={onClose} />,
      },
    }
  // One that's over has a slip of its own: what they put in, and what came of it.
  const over = row?.kind === 'trade-back' ? which?.ended : undefined
  if (over)
    return {
      shown: {
        ...{ name: t`Receipt`, view: 'slip', bare: true, dim: 'light' },
        children: (
          <Suspense>
            <Slip of={over} onClose={onClose} />
          </Suspense>
        ),
      },
    }
  if (row && !waits)
    return {
      shown: {
        ...{ name: t`Receipt`, view: 'paper' },
        children: (
          <Receipt
            key={id}
            of={row}
            {...{ which, onClose }}
            stranger={!!prices && isTiny(row, prices, known)}
          />
        ),
      },
    }
  if (!waits && (rows || q.isError || !online || (q.data && !q.isFetching))) return { lost: true }
  return {
    shown: {
      ...{ name: t`Receipt`, view: 'paper' },
      children: <div className="ck ck-waits" role="status" aria-label={t`Loading your activity`} />,
    },
  }
}

/** `stranger`: less than a cent, from someone they don't know. That's how a thief gets an address into this list. */
function Receipt({
  of: r,
  which,
  onClose,
  stranger,
}: {
  of: Row
  which: Which | undefined
  onClose: () => void
  stranger: boolean
}) {
  const { server } = useAroundWallet()
  const { id, owner, network } = useSaved()
  const { people } = useWallet()
  const { money } = useMoney()
  const called = useCalled()
  const [, go] = useLocation()
  const open = useOpen()
  const { online, now } = useAround()
  const { busy, problem, elsewhere, bring } = useBringBack()
  const came = cameIn(r)
  const units = r.amount && Number(r.amount) > 0 ? toUnits(r.amount) : undefined
  const code = r.coin?.code ?? ''
  const of = (x: { coin: { code: string }; amount: string }) =>
    ltr(`${exact(toUnits(x.amount))}\u00a0${x.coin.code}`)
  /** Another coin paid for all of it: then the paper says what went in, and that on a line of its own. */
  const turned = !r.also && r.into
  const coin = r.coin?.id
  /** What a swap took. What it brought is the amount. */
  const gave = !r.does && r.gave && ltr(`${exact(toUnits(r.gave.amount))}\u00a0${r.gave.coin.code}`)
  const { data: then } = useQuery({
    queryKey: ['worth', network, coin, new Date(r.at).toDateString()],
    queryFn: async () => (await worthOn(server, network, coin ?? '', r.at)) ?? null,
    enabled: !!coin && units !== undefined && !r.item,
    ...{ staleTime: Number.POSITIVE_INFINITY, refetchInterval: false },
  })
  const them = r.who && r.kind !== 'app' && !gave ? r.who : undefined
  /** To another network, or from one. */
  const far = r.across
  const place = far && placeName(far.id)
  // Leaving Stellar isn't arriving. Only Circle can say that it did.
  const there = useQuery({
    queryKey: [network, 'is-there', r.hash],
    queryFn: async ({ signal }) =>
      (far?.id &&
        (await isThere(network, r.hash, { amount: `${units ?? 0n}`, there: far.id, to: far.who }, signal))) ||
      null,
    enabled: !!far?.id && r.kind === 'sent',
    ...{ staleTime: 60_000, retry: 1, meta: { passing: true } },
    refetchInterval: ({ state }) => (state.data ? false : 10_000),
  })
  const known = people.some((p) => p.network === network && p.address === them)
  /** Nothing here helps them answer it, name it, pass it on or copy its address. */
  const strange = stranger || !!r.item?.strange
  const stays = r.halfway || r.unsure

  const again = () => {
    if (far?.id) {
      writeSwap(id, {
        ...{ giveAt: undefined, intoAt: far.id, of: undefined, amount: fromUnits(units ?? 0n) },
        ...(far.who && { to: far.who }),
      })
      return go('/swap', { state: 'bridge' })
    }
    if (!them) return
    // The receiver is looked up again, so what was true last time isn't taken for granted. An address that only looks
    // like a friend's is stopped there too: a thief sends a little, and hopes for more to come back.
    writeWho(id, them, {
      ...(came ? { amount: '' } : { amount: fromUnits(units ?? 0n) }),
      ...{ coin: coin ?? 'native', item: undefined },
      ...(!came && withMemo(r.memo)),
    })
    go('/send', { state: 'on' })
  }

  const who = place ?? (them && called(them))
  const name = them && called(them) !== short(them) ? called(them) : undefined
  /** It went to them, or came from them, and that's all there is to it. */
  const plain = !r.halfway && r.kind !== 'back' && !r.unsure && !strange && !r.item && !far
  const round = roundOf(r)
  const title = round
    ? onRound(round, r.round?.side)
    : which
      ? titleOf(which)
      : gave
        ? t`You got`
        : !who
          ? named(r)
          : came && r.kind !== 'back'
            ? plain
              ? t`${who} paid you`
              : t`From ${who}`
            : r.kind === 'sent' || r.kind === 'back'
              ? plain
                ? t`You paid ${who}`
                : t`To ${who}`
              : named(r)
  const out = ['sent', 'left', 'bet', 'trade'].includes(r.kind)
  const back = r.kind === 'paid-out' || r.kind === 'trade-back'
  const amount = units === undefined ? undefined : ltr(`${exact(units)}\u00a0${code}`)
  const big = r.item
    ? itemName(r.item)
    : turned
      ? of(turned)
      : amount &&
        (stays || r.kind === 'back'
          ? amount
          : out
            ? `−${amount}`
            : came || gave || back
              ? `+${amount}`
              : amount)
  const worth =
    then && units !== undefined && !r.unsure && !strange
      ? t`${money(Number(fromUnits(units)) * then)} that day`
      : undefined
  /** It has left Stellar, and Circle hasn't seen it land. */
  const under = !!far?.id && !came && there.data === null
  const chip = r.halfway
    ? t`Not there yet`
    : r.unsure
      ? t`Not confirmed yet`
      : r.kind === 'back'
        ? t`Back in your wallet`
        : under
          ? t`On its way`
          : undefined
  const s = r.halfway && coin && { helper: r.halfway.address, number: r.halfway.number, coin }
  /** It should have come back by itself by now. */
  const late = now - r.at > HOUR
  const says: ReactNode = s
    ? elsewhere
      ? late
        ? t`Another device sent this. Bring it back from there.`
        : t`Another device sent this. It should come back within the hour, or bring it back from there.`
      : late
        ? t`It’s still at a one-time address of yours.`
        : t`It’s at a one-time address of yours. It should come back within the hour.`
    : r.unsure
      ? t`Stellar hasn’t shown this one yet. Don’t count on it before it does.`
      : r.item?.strange && came
        ? unasked()
        : stranger && t`You don’t know who sent this. Don’t send anything back.`

  const record = r.unsure ? undefined : { network, hash: r.hash }
  const fee = far?.fee
    ? ltr(`${exact(toUnits(far.fee))}\u00a0${code}`)
    : r.fee && !came && !far
      ? r.fee.by === owner
        ? t`${exact(toUnits(r.fee.xlm))} XLM`
        : t`None`
      : undefined
  const memo = r.memo && (r.memo.kind !== 'hash' || !came) ? memoSaid(r.memo) : undefined
  const mayShare = !!big && !stays && !strange
  const mayAgain = (!!them || (!!far?.id && !came)) && !r.item && mayShare
  const lines: [string, string][] = [
    [t`When`, fullDate(r.at)],
    ...(r.who && !gave ? [[came ? t`From` : t`To`, short(r.who)] as [string, string]] : []),
    ...(far?.who
      ? [[came ? t`From` : t`To`, `${short(written(far.who))} · ${place}`] as [string, string]]
      : []),
    ...(gave ? [[t`You gave`, gave] as [string, string]] : []),
    ...(memo ? [[t`Memo`, memo] as [string, string]] : []),
    ...(fee ? [[t`Fee`, fee] as [string, string]] : []),
  ]
  const picture = {
    ...{ network, hash: r.hash, who: them, name, title, big: big ?? '', under: worth },
    ...{ at: r.at, came, lines, owner, proof: proof() },
  }

  return (
    <div className="ck">
      <Paper
        mark={
          r.item ? (
            <Thumb item={{ ...r.item, ...(r.item.strange && { picture: false }) }} />
          ) : them ? (
            <Portrait of={them} name={name} size={76} />
          ) : coin && units !== undefined ? (
            <Coin
              of={{ coin: turned ? turned.coin.id : coin, at: far?.id && !came ? far.id : 'stellar' }}
              size={64}
            />
          ) : (
            <span className="pp-mark">{markOf(r, 28)}</span>
          )
        }
        says={title}
        {...{ big, code: record }}
        coin={them && !r.item ? r.coin?.id : undefined}
        tone={
          stays || strange || r.kind === 'back' || r.item
            ? undefined
            : out
              ? 'out'
              : came || gave || back
                ? 'in'
                : undefined
        }
        under={worth}
        note={
          chip || says ? (
            <>
              {chip && (
                <b>
                  {under ? <ArrowUp size={16} /> : <AlertCircle size={16} />} {chip}
                </b>
              )}
              {says}
            </>
          ) : undefined
        }
      >
        {round && <Said name={t`Round`}>{runsAt(round, now)}</Said>}
        {round && back && <Said name={t`What it did`}>{t`Paid you out`}</Said>}
        {r.trade && <Said name={t`What it did`}>{TRADED[r.trade.does]() ?? t`Opened it`}</Said>}
        {r.does && (
          <Said name={t`Where`}>{r.vault ? namesOf(r.vault, network).name : t`A pool on Blend`}</Said>
        )}
        {turned && amount && <Said name={t`Paid with`}>{amount}</Said>}
        {r.also && <Said name={t`And with`}>{of(r.also)}</Said>}
        {r.home && <Said name={t`Back in your wallet`}>{of(r.home)}</Said>}
        {r.does && r.gave && (
          <Said name={t`You put down`}>
            {ltr(`${exact(toUnits(r.gave.amount))}\u00a0${r.gave.coin.code}`)}
          </Said>
        )}
        {gave && r.gave && units !== undefined && (
          <Said name={t`You gave`}>
            {gave}
            <small>
              {ltr(costs(r.gave.coin.code, code, { gives: toUnits(r.gave.amount), gets: units }))}
            </small>
          </Said>
        )}
        <Said name={t`When`}>{fullDate(r.at)}</Said>
        {r.who && (
          <Said name={r.kind === 'app' ? t`App` : came ? t`From` : t`To`}>
            <Ends of={r.who} copies={!strange} />
          </Said>
        )}
        {far?.who && (
          <Said name={came ? t`From` : t`To`}>
            <Ends of={written(far.who)} copies={!strange} />
            <small>{t`On ${placeName(far.id)}`}</small>
          </Said>
        )}
        {memo && <Said name={t`Memo`}>{memo}</Said>}
        {fee && <Said name={t`Fee`}>{fee}</Said>}
        {r.kind === 'app' && <Said name={t`Money moved`}>{t`None`}</Said>}
        {r.kind === 'back' && <Said name={t`Why`}>{t`They didn’t take it`}</Said>}
        {r.kind === 'left' && (
          <Said name={t`Moved by`}>
            {t`Not this wallet`}
            <small>{t`Often a sale, or an old permission`}</small>
          </Said>
        )}
        {r.kind === 'opened' && <Said name={t`What it did`}>{t`Opened this wallet`}</Said>}
        {r.deposit && (
          <Said name={t`Stellar’s deposit`}>
            {t`${ltr(`${exact(toUnits(r.deposit))} XLM`)}, on us`}
            <small>{t`Every address on Stellar needs one`}</small>
          </Said>
        )}
        {r.kind === 'protected' && <Said name={t`What it did`}>{t`Only you can move this money`}</Said>}
        {/* Their support searches by the sender it saw, and that address is gone by the time anyone asks. */}
        {r.through && (
          <>
            <Said name={t`They see it from`}>
              <Ends of={r.through} />
              <small>{t`A one-time address`}</small>
            </Said>
            <Said name={t`Refund address`}>
              <Ends of={owner} />
              <small>{t`This wallet`}</small>
            </Said>
          </>
        )}
      </Paper>
      <Foot wrong={s && !elsewhere && (online ? problem : offline())}>
        {s && !elsewhere ? (
          <Button busy={busy} disabled={!online} onClick={() => bring(s).then((ok) => ok && onClose())}>
            {t`Bring it back`}
          </Button>
        ) : round || which ? (
          <Button
            onClick={() =>
              round
                ? go(roundAt(round), { replace: true })
                : which &&
                  go(perpAt(which.on), { replace: true, state: r.trade?.id && { trade: r.trade.id } })
            }
          >
            {round ? t`See the round` : t`See the trade`}
          </Button>
        ) : mayAgain ? (
          <div className="sc-two">
            <ShareReceipt of={picture} said={saidOf(title, big, r.at)} />
            <Button onClick={again}>{came ? t`Send back` : t`Send again`}</Button>
          </div>
        ) : mayShare ? (
          <ShareReceipt of={picture} said={saidOf(title, big, r.at)} />
        ) : (
          <Button onClick={onClose}>{t`Done`}</Button>
        )}
        <div className="pp-more">
          {them && !known && !strange && (
            <TextButton // Many people can share an exchange's address. Only this payment's own memo says whose it was.
              onClick={() => open(`/people/${them}/edit`, { memo: (!came && r.memo) || null })}
            >{t`Save person`}</TextButton>
          )}
          {r.unsure && <OnRecord network={network} hash={r.hash} />}
          {far?.id && there.data && <RecordThere at={far.id} hash={there.data} />}
        </div>
      </Foot>
    </div>
  )
}
/** What stands beside the code on the picture. */
export const proof = () => t`Scan it to check this payment on Stellar’s public record.`
/** In one line, for whoever gets it without the picture. */
export const saidOf = (title: string, big: string, at: number) => `${title}: ${big}, ${fullDate(at)}`

/** One thing that happened, on a page of its own: the amount, who, when, and proof anyone can check. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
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
import type { ReactNode } from 'react'
import { Redirect, useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../../data.tsx'
import { AlertCircle, ArrowUp, Check } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { RecordThere } from '../across/arriving.tsx'
import { useAroundWallet, useCalled, useHome, useKnown, useMoney, useSaved, useWallet } from '../bindings.tsx'
import { useBringBack } from '../bringback.ts'
import { withMemo, writeWho } from '../draft.ts'
import { Coins } from '../drawn.tsx'
import { Title, useBack, useOpen } from '../frame.tsx'
import { useHistory } from '../history.ts'
import {
  exact,
  Fact,
  Facts,
  fullDate,
  itemName,
  memoSaid,
  OnRecord,
  offline,
  recordOf,
  TextButton,
  Thumb,
  unasked,
  useCopy,
  Waiting,
  Wrong,
} from '../pieces.tsx'
import { Own, useStands } from '../protection/own.tsx'
import { kindOf, named } from '../rows.tsx'
import { Scene } from '../scene.tsx'
import { costs } from '../swap/says.ts'
import { FromHistory } from './bylink.tsx'

/** Our live line's own row gets another id once Stellar's history has it. One transaction can pay the same to two. */
const isSame = (a: Row, b: Row) =>
  a.hash === b.hash &&
  kindOf(a) === kindOf(b) &&
  a.who === b.who &&
  a.coin?.id === b.coin?.id &&
  a.amount === b.amount

/** The row comes along with the page. As soon as the history has it, that one counts: it knows how it stands now. */
export function ReceiptPage({ id }: { id: string }) {
  const { id: mine } = useSaved()
  const { pages } = useHistory()
  const q = useHome()
  const { online } = useAround()
  const back = useBack('/activity')
  const came = useHistoryState() as { row?: Row; of?: string } | null
  const kept = came?.of === mine ? came.row : undefined
  const rows = pages?.rows
  // What was still open when it was pressed has moved on since, and only the history knows where to.
  const still = kept && (!rows || (!kept.halfway && !kept.unsure)) ? kept : undefined
  const row = rows?.find((r) => r.id === id) ?? (kept && rows?.find((r) => isSame(r, kept))) ?? still
  const known = useKnown(rows)
  const prices = q.data?.prices
  // It has a life of its own, with a page that follows it.
  if (row?.link && !cameIn(row)) return <FromHistory of={row} />
  if (row) return <Receipt of={row} back={back} stranger={!!prices && isTiny(row, prices, known)} />
  // Opened by its address alone, or no longer what it was. The money is told before the list is.
  return rows || q.isError || !online || (q.data && !q.isFetching) ? (
    <Redirect to="/activity" replace />
  ) : (
    <Own step="opening" onBack={back}>
      <Waiting label={t`Loading your activity`} of={[132, 120, 126]} />
    </Own>
  )
}

/** `stranger`: less than a cent, from someone they don't know. That's how a thief gets an address into this list. */
function Receipt({ of: r, back, stranger }: { of: Row; back: () => void; stranger: boolean }) {
  const { server } = useAroundWallet()
  const { id, owner, network } = useSaved()
  const { people } = useWallet()
  const { money } = useMoney()
  const called = useCalled()
  const stands = useStands()
  const [, go] = useLocation()
  const open = useOpen()
  const { copy, is } = useCopy()
  const { online, now } = useAround()
  const { busy, problem, elsewhere, bring } = useBringBack()
  const came = cameIn(r)
  const units = r.amount && Number(r.amount) > 0 ? toUnits(r.amount) : undefined
  const code = r.coin?.code ?? ''
  const amount = r.item
    ? itemName(r.item)
    : units !== undefined
      ? ltr(`${exact(units)}\u00a0${code}`)
      : undefined
  const coin = r.coin?.id
  /** What a swap took. What it brought stands on the field. */
  const gave = !r.does && r.gave && ltr(`${exact(toUnits(r.gave.amount))}\u00a0${r.gave.coin.code}`)
  const { data: then } = useQuery({
    queryKey: ['worth', network, coin, new Date(r.at).toDateString()],
    queryFn: async () => (await worthOn(server, network, coin ?? '', r.at)) ?? null,
    enabled: !!coin && units !== undefined && !r.item,
    ...{ staleTime: Number.POSITIVE_INFINITY, refetchInterval: false },
  })
  /** In one sentence, for whoever hears it instead of seeing it, or gets it from them. */
  const title = !amount
    ? named(r)
    : r.halfway
      ? t`${amount} hasn’t arrived`
      : r.unsure
        ? t`${amount} isn’t confirmed`
        : r.kind === 'back'
          ? t`${amount} came back`
          : r.kind === 'left'
            ? t`${amount} left this wallet`
            : r.kind === 'sent'
              ? t`Sent ${amount}`
              : came
                ? t`Received ${amount}`
                : gave
                  ? t`Swapped ${gave} for ${amount}`
                  : `${named(r)} · ${amount}`
  const record = recordOf(network, r.hash)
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

  const share = async () => {
    const from = place ?? (r.who && short(r.who))
    const said =
      !from || gave ? title : came || r.kind === 'back' ? t`${title} from ${from}` : t`${title} to ${from}`
    const text = `${said}, ${fullDate(r.at)}`
    try {
      if ('share' in navigator) return await navigator.share({ text, url: record })
    } catch (e) {
      // Closing the menu isn't a mistake, so it says nothing. A browser that won't share copies it instead.
      if ((e as Error).name === 'AbortError') return
    }
    void copy(`${text}\n${record}`)
  }
  const again = () => {
    if (far?.id) {
      const { id: there, who: to } = far
      writeWho(id, to, { there, amount: fromUnits(units ?? 0n), coin: coin ?? 'native', item: undefined })
      return go('/send/amount')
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
  const above = !amount
    ? ''
    : gave
      ? t`You got`
      : !who
        ? named(r)
        : r.halfway || r.kind === 'back'
          ? t`To ${who}`
          : came
            ? r.unsure || r.item || strange || far
              ? t`From ${who}`
              : t`${who} paid you`
            : r.kind === 'sent'
              ? r.item || far
                ? t`Sent to ${who}`
                : t`You paid ${who}`
              : named(r)
  const stays = r.halfway || r.unsure
  /** It has left Stellar, and Circle hasn't seen it land. */
  const under = !!far?.id && !came && there.data === null
  const chip = r.halfway
    ? t`Not there yet`
    : r.unsure
      ? t`Not confirmed yet`
      : r.kind === 'back'
        ? t`Back in your wallet`
        : came || (r.kind === 'sent' && (!far?.id || there.data))
          ? t`Arrived`
          : under
            ? t`On its way`
            : t`Final on Stellar`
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
  const shares = (
    <Button onClick={() => void share()}>
      {is === 'copied' ? t`Copied` : is === 'refused' ? t`Couldn’t copy` : t`Share`}
    </Button>
  )

  return (
    <Scene
      state={r.halfway ? undefined : stands}
      above={above}
      onBack={back}
      {...(amount ? {} : { title: named(r) })}
      held={
        r.item ? (
          <Thumb item={{ ...r.item, ...(r.item.strange && { picture: false }) }} big />
        ) : (
          units !== undefined && <Coins amount={exact(units)} code={code} />
        )
      }
      chip={
        <span className="sc-chip">
          {stays ? <AlertCircle size={18} /> : under ? <ArrowUp size={18} /> : <Check size={18} />}
          {chip}
        </span>
      }
    >
      {amount && <Title className="sr-only">{title}</Title>}
      {says && <p className="sc-say">{says}</p>}
      <Facts>
        {r.item && <Fact name={t`Collectible`}>{itemName(r.item)}</Fact>}
        {r.does && <Fact name={t`Where`}>{t`A pool on Blend`}</Fact>}
        {r.does && r.gave && (
          <Fact name={t`You put down`}>
            {ltr(`${exact(toUnits(r.gave.amount))}\u00a0${r.gave.coin.code}`)}
          </Fact>
        )}
        {gave && r.gave && units !== undefined && (
          <Fact name={t`You gave`}>
            {gave}
            <small>
              {ltr(costs(r.gave.coin.code, code, { gives: toUnits(r.gave.amount), gets: units }))}
            </small>
          </Fact>
        )}
        <Fact name={t`When`}>{fullDate(r.at)}</Fact>
        {!!then && units !== undefined && !r.unsure && !strange && (
          <Fact name={t`Worth that day`}>{money(Number(fromUnits(units)) * then)}</Fact>
        )}
        {r.fee && !came && !far && (
          <Fact name={t`Fee`}>{r.fee.by === owner ? t`${exact(toUnits(r.fee.xlm))} XLM` : t`None`}</Fact>
        )}
        {r.kind === 'app' && <Fact name={t`Money moved`}>{t`None`}</Fact>}
        {r.kind === 'back' && <Fact name={t`Why`}>{t`They didn’t take it`}</Fact>}
        {r.kind === 'left' && (
          <Fact name={t`Moved by`}>
            {t`Not this wallet`}
            <small>
              <Trans>Often a sale, or an old permission</Trans>
            </small>
          </Fact>
        )}
        {r.kind === 'opened' && <Fact name={t`What it did`}>{t`Opened this wallet`}</Fact>}
        {r.kind === 'protected' && (
          <Fact name={t`What it did`}>{t`Only your passkey can move this money`}</Fact>
        )}
        {r.memo && (r.memo.kind !== 'hash' || !came) && <Fact name={t`Memo`}>{memoSaid(r.memo)}</Fact>}
        {far?.fee && <Fact name={t`Fee`}>{ltr(`${exact(toUnits(far.fee))}\u00a0${code}`)}</Fact>}
        {far?.who && (
          <Fact name={came ? t`From` : t`To`} whole={written(far.who)} copies={!strange}>
            {t`On ${placeName(far.id)}`}
          </Fact>
        )}
        {r.who && (
          <Fact name={r.kind === 'app' ? t`App` : came ? t`From` : t`To`} whole={r.who} copies={!strange}>
            {called(r.who)}
          </Fact>
        )}
        {/* Their support searches by the sender it saw, and that address is gone by the time anyone asks. */}
        {r.through && (
          <>
            <Fact name={t`They see it from`} whole={r.through}>
              {t`A one-time address`}
            </Fact>
            <Fact name={t`Refund address`} whole={owner} copies>
              {t`This wallet`}
            </Fact>
          </>
        )}
      </Facts>
      <div className="sc-pairs">
        {them && !known && !strange && (
          <TextButton // Many people can share an exchange's address. Only this payment's own memo says whose it was.
            onClick={() => open(`/people/${them}`, { memo: (!came && r.memo) || null })}
          >{t`Save person`}</TextButton>
        )}
        <OnRecord network={network} hash={r.hash} />
        {far?.id && there.data && <RecordThere at={far.id} hash={there.data} />}
      </div>
      {s && !elsewhere && (
        <div className="sc-foot">
          <Wrong>{online ? problem : offline()}</Wrong>
          <Button busy={busy} disabled={!online} onClick={() => bring(s).then((ok) => ok && back())}>
            {t`Bring it back`}
          </Button>
        </div>
      )}
      {/* Proof of money, or of something they gave. Until it's settled, sending it again would pay twice, and what never
          came can't be sent back. */}
      {amount && !stays && !strange && (
        <div className="sc-foot">
          {(them || (far?.id && !came)) && !r.item ? (
            <div className="sc-two">
              <Button quiet onClick={again}>
                {came ? t`Send back` : t`Send again`}
              </Button>
              {shares}
            </div>
          ) : (
            shares
          )}
        </div>
      )}
    </Scene>
  )
}
const HOUR = 3_600_000

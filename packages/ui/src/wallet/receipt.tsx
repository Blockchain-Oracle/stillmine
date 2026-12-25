/** One thing that happened: the amount, who, when, and proof anyone can check. */

import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { cameIn } from '@stillmine/core/read/arrivals'
import { worthOn } from '@stillmine/core/read/query'
import type { Row } from '@stillmine/core/read/rows'
import { ltr } from '@stillmine/core/say'
import { short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { AlertCircle, LinkExternal, Plus, Repeat, Share } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useCalled, useMoney, useSaved, useWallet } from './bindings.tsx'
import { useBringBack } from './bringback.ts'
import { withMemo, writeWho } from './draft.ts'
import { SheetTitle } from './drawer.tsx'
import {
  exact,
  Fact,
  Facts,
  fullDate,
  itemName,
  Logo,
  memoSaid,
  offline,
  Round,
  Rounds,
  recordOf,
  Thumb,
  unasked,
  useCopy,
  Wrong,
} from './pieces.tsx'
import { Rest } from './rest.tsx'
import { markOf, named, SAYS } from './rows.tsx'
import type { In } from './sheets.tsx'

export function Receipt({ row: r, close }: { row: Row } & In) {
  const { server } = useAroundWallet()
  const { id, owner, network, place } = useSaved()
  const { people } = useWallet()
  const { money } = useMoney()
  const called = useCalled()
  const [, go] = useLocation()
  const { copy, is } = useCopy()
  const came = cameIn(r)
  const units = r.amount && Number(r.amount) > 0 ? toUnits(r.amount) : undefined
  const amount = r.item
    ? itemName(r.item)
    : units !== undefined
      ? ltr(`${exact(units)} ${r.coin?.code}`)
      : undefined
  const coin = r.coin?.id
  const { data: then } = useQuery({
    queryKey: ['worth', network, coin, new Date(r.at).toDateString()],
    queryFn: async () => (await worthOn(server, network, coin ?? '', r.at)) ?? null,
    enabled: !!coin && units !== undefined && !r.item,
    ...{ staleTime: Number.POSITIVE_INFINITY, refetchInterval: false },
  })
  const title = amount
    ? r.halfway
      ? t`${amount} hasn’t arrived`
      : r.unsure
        ? t`${amount} isn’t confirmed`
        : r.kind === 'back' || r.kind === 'left'
          ? r.kind === 'back'
            ? t`${amount} came back`
            : t`${amount} left this wallet`
          : r.kind === 'sent'
            ? t`Sent ${amount}`
            : r.kind === 'received' || r.kind === 'opened'
              ? t`Received ${amount}`
              : `${SAYS[r.kind]} · ${amount}`
    : named(r)
  const record = recordOf(network, r.hash)
  const known = people.some((p) => p.network === network && p.address === r.who)

  const share = () => {
    const them = r.who && short(r.who)
    const said =
      them && r.halfway
        ? t`${amount ?? ''} to ${them} hasn’t arrived`
        : !them
          ? title
          : came || r.kind === 'back'
            ? t`${title} from ${them}`
            : t`${title} to ${them}`
    const text = `${said}, ${fullDate(r.at)}`
    // Closing the share menu isn't a mistake, so it says nothing.
    if ('share' in navigator) return void navigator.share({ text, url: record }).catch(() => undefined)
    void copy(`${text}\n${record}`)
  }
  const again = () => {
    if (!r.who) return
    // The receiver is looked up again, so what was true last time isn't taken for granted. An address that only looks
    // like a friend's is stopped there too: a thief sends a little, and hopes for more to come back.
    writeWho(id, r.who, {
      ...(came || r.item ? { amount: '' } : { amount: fromUnits(units ?? 0n) }),
      ...{ coin: r.coin?.id ?? 'native', item: undefined },
      ...(!came && withMemo(r.memo)),
    })
    close()
    go('/send', { state: 'on' })
  }
  return (
    <>
      {r.item ? (
        <Thumb item={{ ...r.item, ...(r.item.strange && { picture: false }) }} big />
      ) : r.coin && r.halfway ? (
        <span className="wl-stuck">
          <Logo {...r.coin} big />
          <span className="wl-sign">
            <AlertCircle size={16} />
          </span>
        </span>
      ) : r.coin ? (
        <Logo {...r.coin} big />
      ) : r.kind === 'protected' ? (
        <Rest ring={true} />
      ) : (
        <span className="wl-badge">{markOf(r, 26)}</span>
      )}
      <SheetTitle>{title}</SheetTitle>
      <p className="wl-say">
        {[fullDate(r.at), place.friendbot && t`Test money`].filter(Boolean).join(' · ')}
      </p>
      {r.halfway && r.coin && <Halfway row={r} close={close} />}
      <Rounds>
        {/* Until it's settled, sending again would pay twice, and what never came can't be sent back. */}
        {r.who && r.kind !== 'app' && !r.item && !r.halfway && !r.unsure && (
          <Round mark={<Repeat size={20} />} onPress={again}>
            {came ? t`Send back` : t`Send again`}
          </Round>
        )}
        {r.who && r.kind !== 'app' && !known && !r.item?.strange && (
          <Round
            mark={<Plus size={20} />}
            onPress={() => {
              close()
              go(`/people/${r.who}`)
            }}
          >
            {t`Save person`}
          </Round>
        )}
        {!r.unsure && (
          <Round mark={<Share size={20} />} onPress={share}>
            {is === 'copied' ? t`Copied` : is === 'refused' ? t`Couldn’t` : t`Share`}
          </Round>
        )}
        <Round mark={<LinkExternal size={20} />} href={record}>
          {t`Record`}
        </Round>
      </Rounds>
      {r.item?.strange && came && <p className="wl-note">{unasked()}</p>}
      <Facts>
        {r.who && (
          <Fact name={r.kind === 'app' ? t`App` : came ? t`From` : t`To`} whole={r.who} copies>
            {called(r.who)}
          </Fact>
        )}
        {r.memo && (r.memo.kind !== 'hash' || !came) && <Fact name={t`Memo`}>{memoSaid(r.memo)}</Fact>}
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
        {!!then && units !== undefined && !r.unsure && (
          <Fact name={t`Worth that day`}>{money(Number(fromUnits(units)) * then)}</Fact>
        )}
        {r.fee && !came && (
          <Fact name={t`Fee`}>{r.fee.by === owner ? t`${exact(toUnits(r.fee.xlm))} XLM` : t`None`}</Fact>
        )}
        {!r.halfway && (
          <Fact name={t`Status`}>
            {r.unsure
              ? t`Stellar hasn’t confirmed it`
              : r.kind === 'back'
                ? t`Back in your wallet`
                : t`Final on Stellar`}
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
    </>
  )
}

const HOUR = 3_600_000
/** This device didn't start it, or forgot. The public record still says where the money is. */
function Halfway({ row: r, close }: { row: Row; close: () => void }) {
  const { online, now } = useAround()
  const { busy, problem, elsewhere, bring } = useBringBack()
  if (!r.halfway || !r.coin) return null
  const s = { helper: r.halfway.address, number: r.halfway.number, coin: r.coin.id }
  /** It should have come back by itself by now. */
  const late = now - r.at > HOUR
  return (
    <div className="mt-4 grid gap-3">
      <p className="wl-say !mt-0">
        {elsewhere
          ? late
            ? t`Another device sent this. Bring it back from there.`
            : t`Another device sent this. It should come back within the hour, or bring it back from there.`
          : late
            ? t`It’s still at a one-time address of yours.`
            : t`It’s at a one-time address of yours. It should come back within the hour.`}
      </p>
      <Wrong>{online ? problem : offline()}</Wrong>
      {!elsewhere && (
        <Button busy={busy} disabled={!online} onClick={() => bring(s).then((ok) => ok && close())}>
          {t`Bring it back`}
        </Button>
      )}
    </div>
  )
}

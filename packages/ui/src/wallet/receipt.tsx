/** One thing that happened: the amount, who, when, and proof anyone can check. */
import { PasskeyError } from '@stillmine/core/keys/passkey'
import { fromUnits, toUnits } from '@stillmine/core/money'
import { cameIn } from '@stillmine/core/read/arrivals'
import { worthOn } from '@stillmine/core/read/query'
import type { Row } from '@stillmine/core/read/rows'
import { passkeyProblem, short } from '@stillmine/core/words'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { useAround } from '../data.tsx'
import { LinkExternal, Plus, Repeat, Share } from '../icons.tsx'
import { Button } from '../parts.tsx'
import { useAroundWallet, useCalled, useMoney, useSaved, useWallet } from './bindings.tsx'
import { writeWho } from './draft.ts'
import { SheetTitle } from './frame.tsx'
import { Badge, fullDate, recordOf } from './pay.tsx'
import {
  exact,
  Fact,
  Facts,
  itemName,
  Logo,
  OFFLINE,
  Round,
  Rounds,
  Thumb,
  UNASKED,
  useCopy,
  Wrong,
} from './pieces.tsx'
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
      ? `${exact(units)} ${r.coin?.code}`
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
      ? `${amount} hasn’t arrived`
      : r.unsure
        ? `${amount} isn’t confirmed`
        : r.kind === 'back' || r.kind === 'left'
          ? `${amount} ${r.kind === 'back' ? 'came back' : 'left this wallet'}`
          : `${r.kind === 'opened' ? 'Received' : SAYS[r.kind]} ${amount}`
    : named(r)
  const record = recordOf(network, r.hash)
  const known = people.some((p) => p.network === network && p.address === r.who)

  const share = () => {
    const them = r.who && short(r.who)
    const said =
      them && r.halfway
        ? `${amount} to ${them} hasn’t arrived`
        : `${title}${them ? ` ${came || r.kind === 'back' ? 'from' : 'to'} ${them}` : ''}`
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
      ...(!came && r.memo && { memo: r.memo }),
    })
    close()
    go('/send', { state: 'on' })
  }
  return (
    <>
      {r.item ? (
        <Thumb item={{ ...r.item, ...(r.item.strange && { picture: false }) }} big />
      ) : r.coin && amount ? (
        <Logo {...r.coin} big />
      ) : (
        <Badge>{markOf(r, 26)}</Badge>
      )}
      <SheetTitle>{title}</SheetTitle>
      <p className="wl-say">
        {fullDate(r.at)}
        {place.friendbot && ' · Test money'}
      </p>
      <Rounds>
        {/* Until it's settled, sending again would pay twice, and what never came can't be sent back. */}
        {r.who && !r.item && !r.halfway && !r.unsure && (
          <Round mark={<Repeat size={20} />} onPress={again}>
            {came ? 'Send back' : 'Send again'}
          </Round>
        )}
        {r.who && !known && !r.item?.strange && (
          <Round
            mark={<Plus size={20} />}
            onPress={() => {
              close()
              go(`/people/${r.who}`)
            }}
          >
            Save
          </Round>
        )}
        {!r.unsure && (
          <Round mark={<Share size={20} />} onPress={share}>
            {is === 'copied' ? 'Copied' : is === 'refused' ? 'Couldn’t' : 'Share'}
          </Round>
        )}
        <Round mark={<LinkExternal size={20} />} href={record}>
          Public record
        </Round>
      </Rounds>
      {r.halfway && r.coin && <Halfway row={r} close={close} />}
      {r.item?.strange && came && <p className="wl-note">{UNASKED}</p>}
      <Facts>
        {r.who && (
          <Fact name={came ? 'From' : 'To'} whole={r.who} copies>
            {called(r.who)}
          </Fact>
        )}
        {r.memo && <Fact name="Memo">{r.memo}</Fact>}
        {r.kind === 'back' && <Fact name="Why">They didn’t take it</Fact>}
        {r.kind === 'left' && (
          <Fact name="Moved by">
            Not this wallet
            <small>Often a sale, or an old permission</small>
          </Fact>
        )}
        {r.kind === 'opened' && <Fact name="What it did">Opened this wallet</Fact>}
        {r.kind === 'protected' && <Fact name="What it did">Only your passkey can move this money</Fact>}
        {!!then && units !== undefined && !r.unsure && (
          <Fact name="Worth that day">{money(Number(fromUnits(units)) * then)}</Fact>
        )}
        {r.fee && !came && (
          <Fact name="Fee">{r.fee.by === owner ? `${exact(toUnits(r.fee.xlm))} XLM` : 'None'}</Fact>
        )}
        {!r.halfway && (
          <Fact name="Status">
            {r.unsure
              ? 'Stellar hasn’t confirmed it'
              : r.kind === 'back'
                ? 'Back in your wallet'
                : 'Final on Stellar'}
          </Fact>
        )}
        {/* Their support searches by the sender it saw, and that address is gone by the time anyone asks. */}
        {r.through && (
          <>
            <Fact name="They see it from" whole={r.through}>
              A one-time address
            </Fact>
            <Fact name="Refund address" whole={owner} copies>
              This wallet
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
            ? 'Another device sent this. Bring it back from there.'
            : 'Another device sent this. It should come back within the hour, or bring it back from there.'
          : late
            ? 'It’s still at a one-time address of yours.'
            : 'It’s at a one-time address of yours. It should come back within the hour.'}
      </p>
      <Wrong>{online ? problem : OFFLINE}</Wrong>
      {!elsewhere && (
        <Button busy={busy} disabled={!online} onClick={() => bring(s).then((ok) => ok && close())}>
          Bring it back
        </Button>
      )}
    </div>
  )
}

/** Fetches money home from a one-time address, with the passkey. */
export function useBringBack() {
  const { wallet } = useAroundWallet()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  /** Only the key that made that address can move what's in it. */
  const [elsewhere, setElsewhere] = useState(false)
  const bring = async (s: Parameters<typeof wallet.fetchBack>[0]) => {
    setBusy(true)
    setProblem(undefined)
    try {
      const ok = await wallet.fetchBack(s)
      if (!ok) setElsewhere(true)
      return ok
    } catch (e) {
      setProblem(
        e instanceof PasskeyError
          ? passkeyProblem(e.problem, 'change')
          : 'Couldn’t reach Stellar. Try again.',
      )
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, problem, elsewhere, bring }
}

/**
 * Making room for one more coin, in the drawer over whatever they were doing: which one, what it takes, and how far it
 * is. The phone's app has a page of its own for it.
 */
import { t } from '@lingui/core/macro'
import { MOST_COINS, RESERVE, TIME } from '@stillmine/core/config'
import { ltr } from '@stillmine/core/say'
import type { ChangeNow } from '@stillmine/core/wallet'
import { CHANGING, changeStopped, short } from '@stillmine/core/words'
import { useEffect, useRef } from 'react'
import { useLocation } from 'wouter'
import { useHistoryState } from 'wouter/use-browser-location'
import { useAround } from '../../data.tsx'
import { FaceId } from '../../icons.tsx'
import { Button } from '../../parts.tsx'
import { useAroundWallet, useHome, useMaker, useNow, useSaved, useWallet } from '../bindings.tsx'
import { useFound, useReported } from '../coin-asks.ts'
import { Face } from '../face.tsx'
import { useWhileHere } from '../frame.tsx'
import { openAsk, useAsked } from '../link.ts'
import { usePasskey } from '../outside.tsx'
import type { Asked } from '../paid/asked.ts'
import { codeOf, exact, offline, Soon, TextButton } from '../pieces.tsx'
import { onlyCoin } from '../protection/says.ts'
import type { Shown } from '../sheet.tsx'
import { useCoinName } from '../swap/coins-there.ts'
import type { Ends } from '../swap/crossing.tsx'
import { Foot, Line, Lines, Way } from '../swap/deal.tsx'
import { useTap, View } from '../swap/going.tsx'
import { Coin } from '../swap/note.tsx'
import { Find } from './find.tsx'

export const ADDING = '/protection/coin'
/** What the page before it asked for. */
interface Wanted {
  /** Exactly this one, "CODE:MAKER". Without it they look for one. */
  meant?: string
  /** They came to it from the list. */
  found?: boolean
  /** They're asking for money, and want it in this coin. */
  ask?: Asked
  from?: string
}
/** How far along the line the coin is. */
const FAR: Record<ChangeNow['step'], number> = {
  reading: 0.14,
  storing: 0.3,
  opening: 0.52,
  changing: 0.78,
  done: 1,
}

export function useAdding(at: string, onClose: () => void): Shown | undefined {
  const { wallet } = useAroundWallet()
  const { change } = useWallet()
  const { data: home } = useHome()
  const [, go] = useLocation()
  const wanted = useHistoryState<Wanted | null>() ?? {}
  const here = at === ADDING
  const coins = change?.want.kind === 'coin' ? change : undefined
  // What left the wallet halfway, or can't be done from here at all, is about the wallet and not about a coin.
  const deep = here && !!change && !onlyCoin(change)
  useEffect(() => {
    if (deep) go('/protection', { replace: true })
  }, [deep, go])
  // However they leave it, they've seen how it ended.
  const over = !!coins && (coins.step === 'done' || !!coins.stopped)
  const was = useRef(here)
  useEffect(() => {
    if (was.current && !here && over && !deep) void wallet.seen()
    was.current = here
  }, [here, over, deep, wallet])

  const coin = coins?.want.kind === 'coin' ? coins.want.coin : wanted.meant
  const has = !!coin && !!home?.coins.some((c) => c.id === coin)
  const { ask, from } = wanted
  const asks = (id?: string) =>
    go('/receive/ask', {
      replace: true,
      state: { ...ask, ...(id && id !== ask?.coin && { coin: id, amount: '' }), ...(from && { from }) },
    })
  /** They have it already, so there's nothing to add. */
  const needless = here && has && !change
  useEffect(() => {
    if (!needless) return
    if (ask) asks(coin)
    else onClose()
  })
  if (!here || deep) return undefined

  const to = (more: Partial<Wanted>) => go(ADDING, { replace: true, state: { ...wanted, ...more } })
  const full = !change && !has && (home?.coins.length ?? 0) >= MOST_COINS
  const name = t`Add a coin`
  if (!full && !coin)
    return {
      ...{ name, view: 'find', ...(ask && { onBack: () => asks() }) },
      children: (
        <Find
          onPick={(id) =>
            ask && home?.coins.some((c) => c.id === id) ? asks(id) : to({ meant: id, found: true })
          }
        />
      ),
    }
  return {
    ...{ name, view: full ? 'full' : 'add' },
    ...(wanted.found && !change && { onBack: () => to({ meant: undefined, found: undefined }) }),
    children: full ? (
      <div className="ck">
        <p className="go-says">
          <b>{t`No room for another coin`}</b>
          <span>{t`This wallet holds ${MOST_COINS} at most.`}</span>
        </p>
        <Foot>
          <Button onClick={onClose}>{t`Close`}</Button>
        </Foot>
      </div>
    ) : coins ? (
      <Going change={coins} coin={coin ?? ''} has={has} onClose={onClose} onAsk={ask && (() => asks(coin))} />
    ) : (
      <Before key={coin} coin={coin ?? ''} />
    ),
  }
}

/** The coin, on its way to their own face. */
const useEnds = (coin: string): Ends => {
  const { owner, name } = useSaved()
  const at = { coin, at: 'stellar' } as const
  return {
    from: <Coin of={at} size={52} />,
    to: <Face of={owner} name={name} size={52} />,
    goes: () => <Coin of={at} size={30} />,
  }
}

/** What it takes, and one yes. Names can be copied, so who made it always stands there. */
function Before({ coin }: { coin: string }) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const here = useWhileHere()
  const maker = useMaker()
  const named = useCoinName()
  const code = codeOf(coin)
  const issuer = coin.split(':')[1] ?? ''
  const q = useFound(coin)
  const its = q.data?.find((a) => a.id === coin)
  const who = useReported(issuer)
  const fraud = who.data?.stop === 'fraud'
  const none = !!q.data && !its
  const add = () => void ask('change', () => wallet.change({ kind: 'coin', coin }, here()))
  const by = maker({ id: coin, issuer })
  return (
    <View
      sides={useEnds(coin)}
      state="ready"
      done={0}
      big={named(coin) ?? code}
      says={
        fraud
          ? undefined
          : none
            ? t`Nobody holds a coin with that name.`
            : who.isLoading
              ? t`Checking who made it`
              : who.isError
                ? t`Couldn’t check if its maker was reported. Names can be copied.`
                : named(coin)
                  ? t`Your address can hold ${code} once it’s added.`
                  : t`Names can be copied. Check who made it.`
      }
    >
      <Lines>
        <Line name={t`Made by`}>
          <span title={issuer}>{by === short(issuer) ? by : `${by} · ${short(issuer)}`}</span>
        </Line>
        <Line name={t`Set aside`}>{t`${ltr(`${exact(RESERVE.each)} XLM`)}, still yours`}</Line>
        {q.isLoading && (
          <Line name={t`Its maker can`}>
            <Soon label={t`Looking for coins`} />
          </Line>
        )}
        {its?.freezes && <Line name={t`Its maker can`}>{t`Freeze it or take it back`}</Line>}
        {its?.asks && <Line name={t`Before you get any`}>{t`Its maker has to say yes`}</Line>}
      </Lines>
      <Foot
        wrong={
          !online
            ? offline()
            : (problem ??
              (fraud
                ? t`People have reported whoever made this coin for fraud.`
                : q.isError && !its && t`Couldn’t reach Stellar.`))
        }
      >
        {q.isError && !its && online ? (
          <Button busy={q.isFetching} onClick={() => void q.refetch()}>{t`Try again`}</Button>
        ) : fraud ? (
          <TextButton busy={!!busy} disabled={!online} onClick={add}>{t`Add it anyway`}</TextButton>
        ) : (
          <Button busy={!!busy} disabled={!online || !its || who.isLoading} onClick={add}>
            {t`Add ${code}`} {!busy && <FaceId size={20} />}
          </Button>
        )}
      </Foot>
    </View>
  )
}

/** The same steps as everything else that waits for Stellar. */
function Going({
  change: c,
  coin,
  has,
  onClose,
  onAsk,
}: {
  change: ChangeNow
  coin: string
  /** The wallet was read again since, and it's there. */
  has: boolean
  onClose: () => void
  /** Back to asking for money, now in this coin. */
  onAsk?: (() => void) | undefined
}) {
  const { wallet } = useAroundWallet()
  const { online } = useAround()
  const { busy, problem, ask } = usePasskey()
  const [, go] = useLocation()
  const here = useWhileHere()
  const now = useNow()
  const sides = useEnds(coin)
  const says = CHANGING.coin(c.want)
  const done = c.step === 'done'
  /** Money by a link that couldn't come in before, and that this was for. */
  const link = useAsked()
  const waits = link?.link.kind === 'take' && link.held?.coin.id === coin
  useTap(done)
  if (c.stopped) {
    const { title, text } = changeStopped(c.stopped)
    const low = c.stopped.code === 'too-little'
    return (
      <View {...{ sides }} state="stopped" done={0} big={title} says={text}>
        <Foot wrong={online ? problem : offline()}>
          {low ? (
            <Button onClick={() => go('/receive', { replace: true, state: window.history.state })}>
              {t`Get paid`}
            </Button>
          ) : (
            <Button
              busy={!!busy}
              disabled={!online}
              onClick={() => void ask('change', () => wallet.change(c.want, here()))}
            >
              {t`Try again`} {!busy && <FaceId size={20} />}
            </Button>
          )}
          <TextButton disabled={!!busy} onClick={onClose}>{t`Not now`}</TextButton>
        </Foot>
      </View>
    )
  }
  if (done)
    return (
      <View {...{ sides }} state="done" done={1} good big={says.done} says={says.note}>
        <Foot>
          {onAsk ? (
            <Button busy={!has} onClick={onAsk}>{t`Continue`}</Button>
          ) : waits ? (
            <Button onClick={() => void wallet.seen().then(() => openAsk(link.link))}>{t`Take it`}</Button>
          ) : (
            <Button onClick={onClose}>{t`Done`}</Button>
          )}
        </Foot>
      </View>
    )
  const at = c.step === 'reading' || c.step === 'storing' ? 0 : 1
  return (
    <View
      {...{ sides }}
      state="moving"
      done={FAR[c.step]}
      big={says.doing}
      says={
        !online
          ? t`You’re offline. It carries on when you’re back.`
          : now - c.at > TIME.bringing
            ? t`Taking longer than usual. Your money is fine.`
            : c.alone
              ? t`Keep this open. Our server is away, so this device does it.`
              : at
                ? t`You can leave this. It finishes by itself.`
                : t`Keep this open for a moment.`
      }
    >
      <Way
        steps={[t`Approved`, t`Get your wallet ready`, t`Make the change and lock it`]}
        done={at + 1}
        waits={!online}
      />
      <Foot>
        <Button quiet disabled={!at || c.alone} onClick={onClose}>{t`Close`}</Button>
      </Foot>
    </View>
  )
}

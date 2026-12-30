/** Everything else that can be done with a coin. */
import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import { COIN_LINK, inLink, type Thing } from '@stillmine/core/market'
import { inNetwork } from '@stillmine/core/prefs'
import type { Held } from '@stillmine/core/read/holdings'
import { Bridge, Grown } from '../../icons/bold.tsx'
import { Share } from '../../icons/bold-coin.tsx'
import { Bin, File } from '../../icons/bold-find.tsx'
import type { Icon } from '../../icons/few.tsx'
import { LinkExternal } from '../../icons.tsx'
import { useAroundWallet, useMarket, usePool, useSaved, useWallet } from '../bindings.tsx'
import { useHistory } from '../history.ts'
import { site } from '../link.ts'
import { note } from '../note.tsx'
import type { Subject } from './subject.ts'

/** Hands on a link. A finger shares it, and at a keyboard it's copied. `text`: what it's about, in one sentence. */
export function handOn(url: string, text?: string) {
  const copy = () =>
    navigator.clipboard.writeText(text ? `${text} ${url}` : url).then(
      () => note(t`Link copied`),
      () => note(t`Couldn’t copy the link`),
    )
  if (!('share' in navigator) || !matchMedia('(pointer: coarse)').matches) return void copy()
  void navigator.share({ url, ...(text && { text }) }).catch((e: Error) => {
    if (e.name !== 'AbortError') void copy()
  })
}
export function useShare(it: Thing) {
  const { data } = useMarket()
  return () => handOn(`${site}${COIN_LINK}${encodeURIComponent(inLink(data?.things ?? [], it))}`)
}

const Row = ({
  Mark,
  name,
  under,
  onPress,
}: {
  Mark: Icon
  name: string
  under?: string
  /** Missing: it can't be done now, and `under` says why. */
  onPress: (() => void) | undefined
}) => (
  <button type="button" className="cp-more" disabled={!onPress} onClick={onPress}>
    <Mark size={22} />
    <span>
      <b>{name}</b>
      {under && <small>{under}</small>}
    </span>
  </button>
)

/** Only once nothing of it can come home anymore. Until then the row says what's in the way. */
function Remove({ of: { id, units, leaving }, onPress }: { of: Held; onPress: () => void }) {
  const { pages } = useHistory()
  const pool = usePool().data?.mine
  const lent = [pool?.lent, pool?.down, pool?.owed].some((all) => (all?.[id] ?? 0n) > 0n)
  const waits = pages?.rows.some((r) => r.coin?.id === id && (r.link?.state === 'open' || r.halfway))
  const first =
    units > 0n || leaving > 0n
      ? t`Sell or send all of it first`
      : lent
        ? t`Some of it is still in Earn`
        : waits
          ? t`Some of it can still come back to you`
          : undefined
  return (
    <Row
      Mark={Bin}
      name={t`Remove it`}
      under={first ?? t`Your address stops taking it`}
      onPress={first ? undefined : onPress}
    />
  )
}

export function More({
  of: { it, here, mine },
  onShare,
  onBridge,
  onEarn,
  onRemove,
}: {
  of: Subject
  onShare: () => void
  onBridge?: (() => void) | undefined
  onEarn?: (() => void) | undefined
  /** Only for a coin that has a place on their address. */
  onRemove?: (() => void) | undefined
}) {
  const { network } = useSaved()
  const { wallet } = useAroundWallet()
  const { prefs } = useWallet()
  const mark = here && inNetwork(network, here)
  const hidden = !!mark && prefs.hiddenCoins.includes(mark)
  const [code, issuer] = (it.on ?? '').split(':')
  const record = `${NETWORKS[it.id === here ? network : 'mainnet'].explorer}/asset/${issuer ? `${code}-${issuer}` : 'XLM'}`
  return (
    <div className="cp-mores">
      <span className="cp-small">
        <Row Mark={Share} name={t`Share`} onPress={onShare} />
      </span>
      {onBridge && (
        <Row Mark={Bridge} name={t`Bridge`} under={t`To or from another network`} onPress={onBridge} />
      )}
      {onEarn && (
        <Row
          Mark={Grown}
          name={t`Earn with it`}
          under={t`Lend it out, take it back any time`}
          onPress={onEarn}
        />
      )}
      {it.on && (
        <a className="cp-more" href={record} target="_blank" rel="noreferrer">
          <File size={22} />
          <span>
            <b>{t`Its public record`}</b>
            <small>{t`On ${new URL(record).hostname}`}</small>
          </span>
          <LinkExternal size={18} />
        </a>
      )}
      {mine && mark && here !== 'native' && (
        <button
          type="button"
          role="switch"
          aria-checked={!hidden}
          className="cp-more"
          onClick={() =>
            void wallet.prefer((p) => ({
              hiddenCoins: hidden ? p.hiddenCoins.filter((c) => c !== mark) : [...p.hiddenCoins, mark],
            }))
          }
        >
          <span>
            <b>{t`Show on Home`}</b>
          </span>
          <i className="sc-toggle" />
        </button>
      )}
      {onRemove && mine && <Remove of={mine} onPress={onRemove} />}
    </div>
  )
}

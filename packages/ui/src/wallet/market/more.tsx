/** Everything else that can be done with a coin. */
import { t } from '@lingui/core/macro'
import { NETWORKS } from '@stillmine/core/config'
import type { Thing } from '@stillmine/core/market'
import { inNetwork } from '@stillmine/core/prefs'
import { Bridge, Grown } from '../../icons/bold.tsx'
import { Share } from '../../icons/bold-coin.tsx'
import { File } from '../../icons/bold-find.tsx'
import type { Icon } from '../../icons/few.tsx'
import { LinkExternal } from '../../icons.tsx'
import { useAroundWallet, useSaved, useWallet } from '../bindings.tsx'
import { site } from '../link.ts'
import { note } from '../note.tsx'
import type { Subject } from './subject.ts'

/** Hands on the link to its page. A finger shares it, and at a keyboard it's copied. */
export function useShare({ id }: Thing) {
  const url = `${site}/app/coin/${encodeURIComponent(id)}`
  return () => {
    const copy = () =>
      navigator.clipboard.writeText(url).then(
        () => note(t`Link copied`),
        () => note(t`Couldn’t copy the link`),
      )
    if (!('share' in navigator) || !matchMedia('(pointer: coarse)').matches) return void copy()
    void navigator.share({ url }).catch((e: Error) => {
      if (e.name !== 'AbortError') void copy()
    })
  }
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
  onPress: () => void
}) => (
  <button type="button" className="cp-more" onClick={onPress}>
    <Mark size={22} />
    <span>
      <b>{name}</b>
      {under && <small>{under}</small>}
    </span>
  </button>
)

export function More({
  of: { it, here, mine },
  onShare,
  onBridge,
  onEarn,
}: {
  of: Subject
  onShare: () => void
  onBridge?: (() => void) | undefined
  onEarn?: (() => void) | undefined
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
    </div>
  )
}

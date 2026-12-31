/** Where a message leads. Our server put marks in it that only this device can read, so whoever brings it learns nothing. */
import { roundIn } from '@stillmine/core/rounds/check'
import { isTradeCoin } from '@stillmine/core/trade/check'
import { type Saved, walletId } from '@stillmine/core/wallet'
import type { Around } from '../bindings.tsx'
import { perpAt } from '../perps/at.ts'
import { roundAt } from '../rounds/at.ts'

export interface Inside {
  /** Whose it is. Missing: it's about a price, and that's nobody's. */
  of?: Pick<Saved, 'network' | 'owner'>
  to: string
  /** What that page is opened with. */
  state?: object
  hash?: string
}
/** Looked at before any of it is used. Nothing: it isn't one of ours, or what it was about isn't here anymore. */
export async function inside(wallet: Around['wallet'], data: unknown): Promise<Inside | undefined> {
  const { mark, opens, hash, coin, round } = (data ?? {}) as Record<string, unknown>
  if (opens === 'coin')
    return typeof coin === 'string' && COIN.test(coin) ? { to: `/coin/${coin}` } : undefined
  const it = typeof mark === 'string' ? await wallet.heard(mark).catch(() => undefined) : undefined
  if (!it) return undefined
  const { site, ...of } = it
  const which = opens === 'round' && typeof round === 'string' ? roundIn(round) : undefined
  const on = opens === 'trade' && typeof coin === 'string' && isTradeCoin(coin) ? coin : undefined
  const to =
    opens === 'site' && site
      ? `/sites/${site}`
      : opens === 'activity' || opens === 'earn'
        ? `/${opens}`
        : which
          ? roundAt(which)
          : on
            ? perpAt(on)
            : ''
  // It's about how one went, so its receipt opens with it. A trade's has its own way there.
  if (on) return { of, to, ...(typeof hash === 'string' && { state: { slip: hash } }) }
  const state = which && { state: { told: true } }
  return to ? { of, to, ...state, ...(typeof hash === 'string' && { hash }) } : undefined
}
const COIN = /^[\w:.-]{1,80}$/

/** An open wallet shows by itself what happens to it, and says a price that was reached. Another one on this device doesn't. */
export async function isInSight(wallet: Around['wallet'], { of }: Inside): Promise<boolean> {
  if (!of) return (await import('../alerts.ts')).askAlerts()
  const { phase, wallet: shown } = wallet.get()
  return phase === 'open' && !!shown && walletId(shown) === walletId(of)
}
